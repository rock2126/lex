package org.trade.core.service;

import com.alibaba.fastjson.JSON;
import lombok.extern.slf4j.Slf4j;
import org.springblade.common.constant.AppNameConstant;
import org.springblade.core.tool.api.R;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.cloud.client.discovery.DiscoveryClient;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.trade.listener.feign.IStaticCacheClient;
import org.trade.listener.vo.StaticUpdateBagOrderVO;
import org.trade.core.entity.BagOrderEntity;
import com.alibaba.fastjson.JSONObject;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

/** Durable coalesced cache refreshes. No remote calls or worker locks on the trading thread. */
@Slf4j
@Service
public class ListenerCacheSyncService {
    private final JdbcTemplate jdbc;
    private final IStaticCacheClient listener;
    private final TaskScheduler scheduler;
    private final DiscoveryClient discoveryClient;
    private final AtomicBoolean wakePending = new AtomicBoolean();

    @Autowired
    public ListenerCacheSyncService(JdbcTemplate jdbc, IStaticCacheClient listener,
        @Qualifier("listenerCacheSyncScheduler") TaskScheduler scheduler,
        ObjectProvider<DiscoveryClient> discoveryClient) {
        this(jdbc, listener, scheduler, discoveryClient == null ? null : discoveryClient.getIfAvailable());
    }

    public ListenerCacheSyncService(JdbcTemplate jdbc, IStaticCacheClient listener, TaskScheduler scheduler) {
        this(jdbc, listener, scheduler, (DiscoveryClient) null);
    }

    ListenerCacheSyncService(JdbcTemplate jdbc, IStaticCacheClient listener, TaskScheduler scheduler,
        DiscoveryClient discoveryClient) {
        this.jdbc = jdbc;
        this.listener = listener;
        this.scheduler = scheduler;
        this.discoveryClient = discoveryClient;
    }

    public void enqueue(BagOrderEntity position, String redisKey, String hashKey) {
        // Only deletion metadata is retained; updates always read the latest value from Redis.
        JSONObject metadata = new JSONObject();
        metadata.put("tradeAccountId", position.getTradeAccountId());
        metadata.put("marginType", position.getMarginType());
        enqueue(position.getId(), new StaticUpdateBagOrderVO(redisKey, hashKey, metadata.toJSONString()));
    }

    public void enqueue(long bagOrderId, StaticUpdateBagOrderVO request) {
        // JdbcTemplate joins the caller's transaction. Rollback also discards the refresh intent.
        // Keep an existing lease on overwrite: another worker must not overtake the current refresh.
        jdbc.update("INSERT INTO trade_listener_cache_sync (bag_order_id, payload) VALUES (?, ?) " +
            "ON DUPLICATE KEY UPDATE payload=VALUES(payload), version=version+1, attempts=0, available_at=CURRENT_TIMESTAMP(3)",
            bagOrderId, JSON.toJSONString(request));
        if (TransactionSynchronizationManager.isActualTransactionActive() && TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { wake(); }
            });
        } else {
            wake();
        }
    }

    private void wake() {
        if (!wakePending.compareAndSet(false, true)) return;
        try {
            scheduler.schedule(() -> {
                wakePending.set(false);
                drain();
            }, Instant.now());
        } catch (RuntimeException failure) {
            wakePending.set(false);
            // The durable row remains available to the periodic sweep, including after restart.
            log.warn("Listener cache sync wake failed reason={}", failure.getClass().getSimpleName());
        }
    }

    @Scheduled(fixedDelay = 500, initialDelay = 15000, scheduler = "listenerCacheSyncScheduler")
    public void drain() {
        if (!isListenerAvailable()) {
            log.debug("Skipping listener cache sync drain: no {} instances discovered", AppNameConstant.TRADE_LISTENER);
            return;
        }
        for (int i = 0; i < 32; i++) {
            var ids = jdbc.queryForList("SELECT bag_order_id FROM trade_listener_cache_sync " +
                "WHERE available_at<=CURRENT_TIMESTAMP(3) AND (lease_until IS NULL OR lease_until<CURRENT_TIMESTAMP(3)) " +
                "ORDER BY available_at LIMIT 1", Long.class);
            if (ids.isEmpty()) return;
            long id = ids.get(0);
            String token = UUID.randomUUID().toString();
            int claimed = jdbc.update("UPDATE trade_listener_cache_sync SET claim_token=?, " +
                "lease_until=TIMESTAMPADD(SECOND, 30, CURRENT_TIMESTAMP(3)) WHERE bag_order_id=? " +
                "AND available_at<=CURRENT_TIMESTAMP(3) AND (lease_until IS NULL OR lease_until<CURRENT_TIMESTAMP(3))", token, id);
            if (claimed == 0) continue;
            var rows = jdbc.queryForList("SELECT payload, version, attempts FROM trade_listener_cache_sync WHERE bag_order_id=? AND claim_token=?", id, token);
            if (rows.isEmpty()) continue;
            var row = rows.get(0);
            long version = ((Number) row.get("version")).longValue();
            int attempts = ((Number) row.get("attempts")).intValue();
            long start = System.nanoTime();
            try {
                R<Boolean> result = listener.refreshBagOrder(JSON.parseObject((String) row.get("payload"), StaticUpdateBagOrderVO.class));
                if (result == null || !result.isSuccess() || !Boolean.TRUE.equals(result.getData())) {
                    throw new IllegalStateException("Listener refresh rejected");
                }
                int removed = jdbc.update("DELETE FROM trade_listener_cache_sync WHERE bag_order_id=? AND version=? AND claim_token=?", id, version, token);
                if (removed == 0) release(id, token, 0, 0); // A newer version arrived during delivery.
                log.debug("Listener cache refreshed position={} elapsedMs={}", id, (System.nanoTime()-start)/1_000_000);
            } catch (Exception failure) {
                release(id, token, attempts+1, Math.min(30, 1 << Math.min(attempts, 5)));
                log.warn("Listener cache sync retry position={} attempt={} elapsedMs={} reason={}",
                    id, attempts+1, (System.nanoTime()-start)/1_000_000, failure.getClass().getSimpleName());
            }
        }
    }

    private boolean isListenerAvailable() {
        if (discoveryClient == null) return true;
        try {
            var instances = discoveryClient.getInstances(AppNameConstant.TRADE_LISTENER);
            return instances != null && !instances.isEmpty();
        } catch (RuntimeException failure) {
            log.debug("Listener discovery check failed service={} reason={}",
                AppNameConstant.TRADE_LISTENER, failure.getClass().getSimpleName());
            return false;
        }
    }

    private void release(long id, String token, int attempts, int delaySeconds) {
        jdbc.update("UPDATE trade_listener_cache_sync SET claim_token=NULL, lease_until=NULL, attempts=?, " +
            "available_at=TIMESTAMPADD(SECOND, ?, CURRENT_TIMESTAMP(3)) WHERE bag_order_id=? AND claim_token=?",
            attempts, delaySeconds, id, token);
    }
}
