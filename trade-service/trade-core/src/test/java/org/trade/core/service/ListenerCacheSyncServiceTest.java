package org.trade.core.service;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springblade.common.constant.AppNameConstant;
import org.springblade.core.tool.api.R;
import org.springframework.cloud.client.ServiceInstance;
import org.springframework.cloud.client.discovery.DiscoveryClient;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.support.TransactionTemplate;
import org.trade.listener.feign.IStaticCacheClient;
import org.trade.listener.vo.StaticUpdateBagOrderVO;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ListenerCacheSyncServiceTest {
    JdbcTemplate jdbc;
    IStaticCacheClient listener;
    TaskScheduler scheduler;
    ListenerCacheSyncService service;
    TransactionTemplate tx;

    @BeforeEach void setup() {
        JdbcDataSource ds = new JdbcDataSource();
        ds.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE");
        jdbc = new JdbcTemplate(ds);
        jdbc.execute("CREATE TABLE trade_listener_cache_sync (bag_order_id bigint PRIMARY KEY, payload text NOT NULL, version bigint DEFAULT 1, attempts int DEFAULT 0, available_at timestamp(3) DEFAULT CURRENT_TIMESTAMP(3), lease_until timestamp(3), claim_token varchar(36))");
        listener = mock(IStaticCacheClient.class);
        when(listener.refreshBagOrder(any())).thenReturn(R.data(true));
        scheduler = mock(TaskScheduler.class);
        service = new ListenerCacheSyncService(jdbc, listener, scheduler);
        tx = new TransactionTemplate(new DataSourceTransactionManager(ds));
    }
    StaticUpdateBagOrderVO request(String marker) { return new StaticUpdateBagOrderVO("synthetic:key", "1", marker); }
    int pending() { return jdbc.queryForObject("SELECT COUNT(*) FROM trade_listener_cache_sync", Integer.class); }

    @Test void rollbackDiscardsIntentAndDoesNotWakeWorker() {
        tx.executeWithoutResult(status -> { service.enqueue(1, request("rollback")); status.setRollbackOnly(); });
        assertEquals(0, pending());
        verifyNoInteractions(listener, scheduler);
    }

    @Test void commitPersistsIntentBeforeSchedulingWithoutCallingListener() {
        tx.executeWithoutResult(status -> {
            service.enqueue(1, request("committed"));
            verifyNoInteractions(scheduler, listener);
        });
        assertEquals(1, pending());
        verify(scheduler).schedule(any(Runnable.class), any(java.time.Instant.class));
        verifyNoInteractions(listener);
        service.drain();
        assertEquals(0, pending());
        verify(listener).refreshBagOrder(any());
    }

    @Test void failedOrRejectedDeliverySurvivesWorkerRestart() {
        service.enqueue(1, request("retry"));
        when(listener.refreshBagOrder(any())).thenReturn(R.data(false));
        service.drain();
        assertEquals(1, pending());
        assertEquals(1, jdbc.queryForObject("SELECT attempts FROM trade_listener_cache_sync", Integer.class));
        when(listener.refreshBagOrder(any())).thenReturn(R.data(true));
        jdbc.update("UPDATE trade_listener_cache_sync SET available_at=CURRENT_TIMESTAMP(3)");
        new ListenerCacheSyncService(jdbc, listener, scheduler).drain();
        assertEquals(0, pending());
    }

    @Test void expiredClaimIsRecoveredAfterWorkerCrash() {
        service.enqueue(1, request("recover"));
        jdbc.update("UPDATE trade_listener_cache_sync SET claim_token='dead-worker', lease_until=TIMESTAMPADD(SECOND, -1, CURRENT_TIMESTAMP(3))");
        new ListenerCacheSyncService(jdbc, listener, scheduler).drain();
        assertEquals(0, pending());
        verify(listener).refreshBagOrder(any());
    }

    @Test void changesArrivingDuringDeliveryAreNotDeletedByOlderAcknowledgement() {
        service.enqueue(1, request("old"));
        AtomicInteger deliveries = new AtomicInteger();
        when(listener.refreshBagOrder(any())).thenAnswer(call -> {
            if (deliveries.getAndIncrement() == 0) service.enqueue(1, request("new"));
            else assertEquals("new", ((StaticUpdateBagOrderVO) call.getArgument(0)).getBagOrder());
            return R.data(true);
        });
        service.drain();
        assertEquals(2, deliveries.get());
        assertEquals(0, pending());
    }

    @Test void slowListenerDoesNotHoldTradingRowLocksOrAllowAnotherWorkerToOvertake() throws Exception {
        service.enqueue(1, request("first"));
        CountDownLatch entered = new CountDownLatch(1), finish = new CountDownLatch(1);
        AtomicInteger calls = new AtomicInteger();
        when(listener.refreshBagOrder(any())).thenAnswer(call -> {
            if (calls.getAndIncrement() == 0) {
                entered.countDown();
                assertTrue(finish.await(5, TimeUnit.SECONDS));
            }
            return R.data(true);
        });
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> delivery = pool.submit(service::drain);
            assertTrue(entered.await(2, TimeUnit.SECONDS));
            pool.submit(() -> tx.executeWithoutResult(status -> service.enqueue(1, request("second")))).get(1, TimeUnit.SECONDS);
            new ListenerCacheSyncService(jdbc, listener, scheduler).drain();
            assertEquals(1, calls.get());
            finish.countDown();
            delivery.get(2, TimeUnit.SECONDS);
            assertEquals(2, calls.get());
            assertEquals(0, pending());
        } finally { finish.countDown(); pool.shutdownNow(); }
    }

    @Test void scheduledDrainConfiguresStartupInitialDelay() throws Exception {
        Scheduled scheduled = ListenerCacheSyncService.class.getMethod("drain").getAnnotation(Scheduled.class);
        assertNotNull(scheduled);
        assertEquals(500L, scheduled.fixedDelay());
        assertEquals(15000L, scheduled.initialDelay());
    }

    @Test void drainShortCircuitsWhenTradeListenerIsNotDiscoveredWithoutConsumingRetries() {
        DiscoveryClient discoveryClient = mock(DiscoveryClient.class);
        when(discoveryClient.getInstances(AppNameConstant.TRADE_LISTENER)).thenReturn(List.of());
        ListenerCacheSyncService guarded = new ListenerCacheSyncService(jdbc, listener, scheduler, discoveryClient);

        guarded.enqueue(7, request("cold-start"));
        guarded.drain();

        verifyNoInteractions(listener);
        assertEquals(1, pending());
        assertEquals(0, jdbc.queryForObject("SELECT attempts FROM trade_listener_cache_sync WHERE bag_order_id=7", Integer.class));

        doThrow(new IllegalStateException("nacos warming"))
            .when(discoveryClient).getInstances(AppNameConstant.TRADE_LISTENER);
        guarded.drain();
        verifyNoInteractions(listener);
        assertEquals(0, jdbc.queryForObject("SELECT attempts FROM trade_listener_cache_sync WHERE bag_order_id=7", Integer.class));

        doReturn(List.of(mock(ServiceInstance.class)))
            .when(discoveryClient).getInstances(AppNameConstant.TRADE_LISTENER);
        guarded.drain();
        verify(listener, times(1)).refreshBagOrder(any());
        assertEquals(0, pending());
    }
}
