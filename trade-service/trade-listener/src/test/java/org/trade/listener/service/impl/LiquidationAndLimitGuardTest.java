package org.trade.listener.service.impl;

import com.alibaba.fastjson.JSONObject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springblade.common.constant.RabbitMqConstant;
import org.springblade.common.constant.RedisKey;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.User;
import org.springblade.system.feign.IUserClient;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.ZSetOperations;
import org.trade.core.entity.AccountEntity;
import org.trade.core.entity.AccountGroupEntity;
import org.trade.core.entity.BagOrderEntity;
import org.trade.core.enums.MarginType;
import org.trade.core.enums.TradeDirection;
import org.trade.core.feign.IAccountClient;
import org.trade.listener.conf.ListenerLeaderElector;
import org.trade.listener.conf.StaticCache;
import org.trade.listener.job.MarginJobHandler;
import org.trade.listener.param.MarginListenerParams;
import org.trade.listener.service.IOrderService;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class LiquidationAndLimitGuardTest {

	@BeforeEach
	@AfterEach
	void resetStaticCache() {
		StaticCache.bagOrderMap.clear();
		StaticCache.accountCrossProfitMap.clear();
		StaticCache.accountIsolatedProfitMap.clear();
		StaticCache.accountCrossHighMap.clear();
		StaticCache.accountIsolatedHighMap.clear();
		StaticCache.accountMap.clear();
		StaticCache.accountGroupMap.clear();
	}

	@Test
	void crossMarginTriggersStopOutWhenNetValueHitsZeroAndRetainsCacheWithCooldown() throws Exception {
		OrderServiceImpl service = new OrderServiceImpl();
		RabbitTemplate rabbit = mock(RabbitTemplate.class);
		ISendMessageServiceMockHolder holder = new ISendMessageServiceMockHolder();
		inject(service, "rabbitTemplate", rabbit);
		inject(service, "sendMessageService", holder.sendMessageService);

		AccountEntity account = new AccountEntity();
		account.setId(100L);
		account.setClientId(200L);
		account.setAccountGroupId(13L);
		account.setMoney(new BigDecimal("100"));
		account.setMargin(new BigDecimal("50"));
		account.setIsolatedMargin(BigDecimal.ZERO);
		StaticCache.accountMap.put(100L, account);

		AccountGroupEntity group = new AccountGroupEntity();
		group.setId(13L);
		group.setCompelCloseRatio(50);
		group.setAddAdvanceCharge(100);
		StaticCache.accountGroupMap.put(13L, group);

		BagOrderEntity bag = new BagOrderEntity();
		bag.setId(9001L);
		bag.setTradeAccountId(100L);
		bag.setAccountGroupId(13L);
		bag.setSymbol("EURUSD");
		bag.setBuySell(TradeDirection.BUY);
		bag.setMarginType(MarginType.CROSS_MARGIN);
		bag.setOrderVolume(new BigDecimal("0.10"));

		ConcurrentHashMap<Object, Object> bagMap = new ConcurrentHashMap<>();
		bagMap.put("9001", bag);
		StaticCache.bagOrderMap.put(RedisKey.BAG_ORDER_ORDERS + ":EURUSD:13", bagMap);

		// Floating PnL = -100 => netValue = 0 => marginRatio = 0% (< 50% stop-out!)
		ConcurrentHashMap<Object, Object> crossProfit = new ConcurrentHashMap<>();
		crossProfit.put("EURUSD:13:9001", new BigDecimal("-100"));
		StaticCache.accountCrossProfitMap.put(RedisKey.BAG_ORDER_CROSS + ":100", crossProfit);

		service.marginRatioCross(100L);
		verify(rabbit, times(1)).convertAndSend(eq(RabbitMqConstant.CORE_CREATE_ORDER_QUEUE), anyString());
		// Position must remain in StaticCache so transient MQ failure doesn't permanently blind liquidation.
		assertNotNull(StaticCache.getBagOrder(RedisKey.BAG_ORDER_ORDERS + ":EURUSD:13", "9001"));

		// Second immediate tick within cooldown must not send duplicate stop-out
		service.marginRatioCross(100L);
		verify(rabbit, times(1)).convertAndSend(eq(RabbitMqConstant.CORE_CREATE_ORDER_QUEUE), anyString());
	}

	@Test
	void isolatedZeroMarginHealthyPositionIsNotLiquidated() throws Exception {
		OrderServiceImpl service = new OrderServiceImpl();
		RabbitTemplate rabbit = mock(RabbitTemplate.class);
		ISendMessageServiceMockHolder holder = new ISendMessageServiceMockHolder();
		inject(service, "rabbitTemplate", rabbit);
		inject(service, "sendMessageService", holder.sendMessageService);

		AccountGroupEntity group = new AccountGroupEntity();
		group.setId(13L);
		group.setCompelCloseRatio(50);
		group.setAddAdvanceCharge(100);
		StaticCache.accountGroupMap.put(13L, group);

		BagOrderEntity bag = new BagOrderEntity();
		bag.setId(9002L);
		bag.setTradeAccountId(100L);
		bag.setAccountGroupId(13L);
		bag.setSymbol("EURUSD");
		bag.setBuySell(TradeDirection.BUY);
		bag.setMarginType(MarginType.ISOLATED_MARGIN);
		bag.setOrderMargin(new BigDecimal("100"));
		bag.setOrderBaseMargin(BigDecimal.ZERO);

		ConcurrentHashMap<Object, Object> bagMap = new ConcurrentHashMap<>();
		bagMap.put("9002", bag);
		StaticCache.bagOrderMap.put(RedisKey.BAG_ORDER_ORDERS + ":EURUSD:13", bagMap);

		service.marginRatioIsolated(100L, "EURUSD:13:9002", new BigDecimal("10"));
		verifyNoInteractions(rabbit, holder.sendMessageService);
	}

	@Test
	void marginJobHandlerSkipsWhenStandby() throws Exception {
		MarginJobHandler handler = new MarginJobHandler();
		ListenerLeaderElector elector = mock(ListenerLeaderElector.class);
		IOrderService orderService = mock(IOrderService.class);
		when(elector.isLeader()).thenReturn(false);
		inject(handler, "leaderElector", elector);
		inject(handler, "orderService", orderService);

		StaticCache.accountCrossProfitMap.put(RedisKey.BAG_ORDER_CROSS + ":100", new ConcurrentHashMap<>());
		handler.accountMargin("");
		verifyNoInteractions(orderService);
	}

	@Test
	@SuppressWarnings("unchecked")
	void sendMessageLooksUpClientIdByAccountIdNotNullClientId() throws Exception {
		SendMessageServiceImpl sender = new SendMessageServiceImpl();
		IAccountClient accountClient = mock(IAccountClient.class);
		IUserClient userClient = mock(IUserClient.class);
		RabbitTemplate rabbit = mock(RabbitTemplate.class);
		RedisTemplate<Object, Object> redis = mock(RedisTemplate.class);
		ValueOperations<Object, Object> valueOps = mock(ValueOperations.class);
		when(redis.opsForValue()).thenReturn(valueOps);
		when(valueOps.setIfAbsent(anyString(), eq("sent"), eq(1L), eq(TimeUnit.DAYS))).thenReturn(true);

		AccountEntity account = new AccountEntity();
		account.setId(555L);
		account.setClientId(777L);
		when(accountClient.getAccount(555L)).thenReturn(R.data(account));
		User user = new User();
		user.setId(777L);
		when(userClient.userInfoById(777L)).thenReturn(R.data(user));

		inject(sender, "accountClient", accountClient);
		inject(sender, "userClient", userClient);
		inject(sender, "rabbitTemplate", rabbit);
		inject(sender, "redisTemplate", redis);
		inject(sender, "smsOpen", false);

		MarginListenerParams params = new MarginListenerParams();
		params.setAccountId(555L);
		params.setTradeAccountId(555L);
		params.setClientId(null);
		params.setOrderId(9003L);
		sender.msgMarginListenerPush(params);

		verify(accountClient).getAccount(555L);
		verify(rabbit).convertAndSend(eq(RabbitMqConstant.MESSAGE_SEND_TEMPLATE_QUEUE), anyString());
	}

	@Test
	@SuppressWarnings("unchecked")
	void orderTradingRemovesFromZSetBeforePublishingToPreventDuplicateFills() throws Exception {
		OrderLimitListenerImpl listener = new OrderLimitListenerImpl();
		BladeRedis bladeRedis = mock(BladeRedis.class);
		ZSetOperations<String, Object> zSetOps = mock(ZSetOperations.class);
		RabbitTemplate rabbit = mock(RabbitTemplate.class);
		when(bladeRedis.getZSetOps()).thenReturn(zSetOps);
		inject(listener, "bladeRedis", bladeRedis);
		inject(listener, "rabbitTemplate", rabbit);

		Method orderTrading = OrderLimitListenerImpl.class.getDeclaredMethod(
			"orderTrading", String.class, String.class, JSONObject.class);
		orderTrading.setAccessible(true);

		// Already claimed/removed by another thread -> must NOT publish to MQ
		when(zSetOps.remove("k", "ord-1")).thenReturn(0L);
		assertEquals(false, orderTrading.invoke(listener, "ord-1", "k", null));
		verifyNoInteractions(rabbit);

		// Claimed atomically -> publish once
		when(zSetOps.remove("k", "ord-1")).thenReturn(1L);
		assertEquals(true, orderTrading.invoke(listener, "ord-1", "k", null));
		verify(rabbit, times(1)).convertAndSend(eq(RabbitMqConstant.CORE_TRADE_ORDER_QUEUE), anyString());
	}

	private static final class ISendMessageServiceMockHolder {
		final org.trade.listener.service.ISendMessageService sendMessageService =
			mock(org.trade.listener.service.ISendMessageService.class);
	}

	private static void inject(Object target, String name, Object value) throws Exception {
		Field f = target.getClass().getDeclaredField(name);
		f.setAccessible(true);
		f.set(target, value);
	}
}
