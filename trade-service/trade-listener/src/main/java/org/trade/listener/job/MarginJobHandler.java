package org.trade.listener.job;

import com.xxl.job.core.biz.model.ReturnT;
import com.xxl.job.core.handler.annotation.XxlJob;
import lombok.extern.slf4j.Slf4j;
import org.springblade.core.redis.cache.BladeRedis;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.util.StopWatch;
import org.trade.core.feign.IAccountGroupClient;
import org.trade.listener.conf.ListenerLeaderElector;
import org.trade.listener.conf.StaticCache;
import org.trade.listener.service.IOrderService;
import org.trade.listener.service.IRedisService;

import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 保证金比例定时任务监听
 */
@Slf4j
@Component
public class MarginJobHandler {

	@Autowired
	private BladeRedis bladeRedis;
	@Autowired
	private IRedisService redisService;
	@Autowired
	private IOrderService orderService;
	@Autowired
	private IAccountGroupClient accountGroupClient;
	@Autowired(required = false)
	private ListenerLeaderElector leaderElector;

	/**
	 * 定时监听用户订单爆仓
	 */
	@XxlJob("accountMargin")
	public ReturnT<String> accountMargin(String param) throws Exception {
		if (leaderElector != null && !leaderElector.isLeader()) {
			return ReturnT.SUCCESS;
		}
		try {
			StopWatch stopWatch = new StopWatch();
			stopWatch.start();

			// 全仓
			int crossOrderNum = 0;
			Set<Map.Entry<String, ConcurrentHashMap<Object, Object>>> accountCrossProfitEntries = StaticCache.accountCrossProfitMap.entrySet();
			for (Map.Entry<String, ConcurrentHashMap<Object, Object>> accountCrossProfitMap : accountCrossProfitEntries) {
				// orderKey.indexOf 第二个参数是开始查找的下标, 获取账户ID
				String accountIdStr = accountCrossProfitMap.getKey().substring(accountCrossProfitMap.getKey().lastIndexOf(":") + 1);
				Long accountId = Long.valueOf(accountIdStr);
				orderService.marginRatioCross(accountId);
				if (accountCrossProfitMap.getValue() != null) crossOrderNum = crossOrderNum + accountCrossProfitMap.getValue().size();
			}
			// 逐仓
			int isolatedOrderNum = 0;
			Set<Map.Entry<String, ConcurrentHashMap<Object, Object>>> accountIsolatedProfitEntries = StaticCache.accountIsolatedProfitMap.entrySet();
			for (Map.Entry<String, ConcurrentHashMap<Object, Object>> accountIsolatedProfitMap : accountIsolatedProfitEntries) {
				// orderKey.indexOf 第二个参数是开始查找的下标
				String accountIdStr = accountIsolatedProfitMap.getKey().substring(accountIsolatedProfitMap.getKey().lastIndexOf(":") + 1);
				Long accountId = Long.valueOf(accountIdStr);
				Map<Object, Object> isolatedProfitMap = accountIsolatedProfitMap.getValue();
				if (isolatedProfitMap == null) continue;
				for (Map.Entry<Object, Object> entry : isolatedProfitMap.entrySet()) {
					Object hashKeyObj = entry.getKey();
					Object profitObj = entry.getValue();
					if (hashKeyObj == null || profitObj == null) continue;
					try {
						BigDecimal profit = profitObj instanceof BigDecimal bd ? bd : new BigDecimal(String.valueOf(profitObj));
						orderService.marginRatioIsolated(accountId, String.valueOf(hashKeyObj), profit);
						isolatedOrderNum++;
					} catch (Exception entryEx) {
						log.error("逐仓爆仓监控条目异常 accountId={}, hashKey={}: ", accountId, hashKeyObj, entryEx);
					}
				}
			}

			stopWatch.stop();
			log.info("全仓：{} - {}, 逐仓：{} - {}, 用户爆仓监听耗时：{} 秒", accountCrossProfitEntries.size(), crossOrderNum, accountIsolatedProfitEntries.size(), isolatedOrderNum, stopWatch.getTotalTimeSeconds());
		} catch (Exception e) {
			log.error("定时监听用户订单爆仓异常：", e);
		}
		return ReturnT.SUCCESS;
	}

}
