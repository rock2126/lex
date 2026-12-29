package org.trade.core.job;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springblade.core.redis.lock.LockType;
import org.springblade.core.redis.lock.RedisLock;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.jdbc.core.JdbcTemplate;
import org.trade.core.parity.service.HoldingFeeExecutionService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.trade.core.enums.BagOrderStatus;
import org.trade.core.service.IBagOrderService;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashSet;

@Slf4j
@Component
@RequiredArgsConstructor
public class HoldingFeeJob {
	private final JdbcTemplate jdbc;
	private final IBagOrderService orders;

	@Bean(defaultCandidate = false)
	static ThreadPoolTaskScheduler holdingFeeScheduler() {
		var scheduler = new ThreadPoolTaskScheduler();
		scheduler.setThreadNamePrefix("holding-fee-");
		return scheduler;
	}

	@Scheduled(cron = "0 * * * * *", scheduler = "holdingFeeScheduler")
	@RedisLock(value = "lock:core:job:holding-fees", waitTime = 0, leaseTime = -1, type = LockType.REENTRANT)
	public void run() {
		scan(Instant.now());
	}

	void scan(Instant now) {
		var tenants = new HashSet<String>();
		jdbc.query("SELECT DISTINCT tenant_id,charge_time,server_time_zone FROM trade_holding_fee_rule WHERE status='ENABLED' AND is_deleted=0", rs -> {
			String timezone = rs.getString("server_time_zone");
			try {
				var zone = StringUtils.hasText(timezone) ? ZoneId.of(timezone) : ZoneId.of("UTC");
				var cutoff = HoldingFeeExecutionService.latestCutoff(now, zone, LocalTime.parse(rs.getString("charge_time")));
				if (now.isBefore(cutoff.plusSeconds(HoldingFeeExecutionService.RETRY_SECONDS))) tenants.add(rs.getString("tenant_id"));
			} catch (java.time.DateTimeException invalid) {
				log.error("Invalid holding fee schedule");
			}
		});
		for (String tenant : tenants) {
			long cursor = 0;
			while (true) {
				var page = jdbc.queryForList("""
					SELECT b.id,b.trade_account_id FROM trade_bag_order b
					JOIN blade_user u ON u.id=b.user_id AND u.is_deleted=0
					WHERE u.tenant_id=? AND b.status=? AND b.id>? ORDER BY b.id LIMIT 500
					""", tenant, BagOrderStatus.BAG.getCode(), cursor);
				for (var row : page) {
					cursor = ((Number) row.get("id")).longValue();
					try {
						orders.recordHoldingFeesLock(cursor, ((Number) row.get("trade_account_id")).longValue(), now);
					} catch (RuntimeException failure) {
						log.error("Holding fee accrual failed position={} reason={}", cursor, failure.getClass().getSimpleName());
					}
				}
				if (page.size() < 500) break;
			}
		}
	}
}
