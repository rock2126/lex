package org.trade.core.serviceUtils.impl;

import com.alibaba.fastjson.JSON;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.utils.SpringUtil;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.trade.core.entity.*;
import org.trade.core.enums.*;
import org.trade.core.mapper.OrdersMapper;
import org.trade.core.parity.mapper.LeverageRuleSetMapper;
import org.trade.core.parity.mapper.LeverageRuleSetMapper.Assignment;
import org.trade.core.service.*;
import org.trade.core.service.impl.AccountServiceImpl;
import org.trade.core.service.impl.BagOrderServiceImpl;
import org.trade.core.serviceUtils.ICacheService;
import org.trade.core.serviceUtils.IMarginService;
import org.trade.core.serviceUtils.IRedisService;
import org.trade.core.serviceUtils.ITradeService;
import org.trade.listener.feign.IOrderListenerClient;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class TradeHotPathOptimizationTest {

	private MockedStatic<I18nUtil> i18n;

	@BeforeEach
	void setUp() {
		i18n = mockStatic(I18nUtil.class, inv -> "msg");
	}

	@AfterEach
	void tearDown() {
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.clearSynchronization();
		}
		i18n.close();
	}

	private static void setField(Object target, String name, Object value) throws Exception {
		Class<?> type = target.getClass();
		while (type != null) {
			try {
				Field f = type.getDeclaredField(name);
				f.setAccessible(true);
				f.set(target, value);
				return;
			} catch (NoSuchFieldException ignored) {
				type = type.getSuperclass();
			}
		}
		throw new NoSuchFieldException(name);
	}

	private static SymbolConfEntity fixedMarginConf() {
		SymbolConfEntity conf = new SymbolConfEntity();
		conf.setPrepaymentConf("{\"mode\":\"fixed_margin\",\"fixed_margin\":{\"initial_margin\":100,\"locked_position_margin\":0,\"is_unilateral\":true}}");
		conf.setContractSize(100000);
		conf.setBaseCurrency("USD");
		conf.setPrepaymentCurrency("USD");
		conf.setProfitCurrency("USD");
		conf.setCalculationType(SymbolCalculationType.FOREIGN_CURRENCY);
		return conf;
	}

	@Test
	void newOrderAndBagOrderUseDirectSaveAndDeferCacheSyncUntilAfterCommit() throws Exception {
		TradeServiceImpl service = spy(new TradeServiceImpl());
		IAccountService accountService = mock(IAccountService.class);
		IMoneyRecordsService moneyRecordsService = mock(IMoneyRecordsService.class);
		ITradeRecordsService tradeRecordsService = mock(ITradeRecordsService.class);
		IBagOrderService bagOrderService = mock(IBagOrderService.class);
		IOrdersService ordersService = mock(IOrdersService.class);
		IAccountGroupService hedgeGroupService = mock(IAccountGroupService.class);
		ICacheService cacheService = mock(ICacheService.class);
		IRedisService redisService = mock(IRedisService.class);
		IMarginService marginService = mock(IMarginService.class);

		setField(service, "accountService", accountService);
		setField(service, "moneyRecordsService", moneyRecordsService);
		setField(service, "tradeRecordsService", tradeRecordsService);
		setField(service, "bagOrderService", bagOrderService);
		setField(service, "hedgeGroupService", hedgeGroupService);
		setField(service, "cacheService", cacheService);
		setField(service, "redisService", redisService);
		setField(service, "marginService", marginService);

		AccountEntity account = new AccountEntity();
		account.setId(662865267L);
		account.setClientId(2132417600148971521L);
		account.setAccountGroupId(13L);
		account.setMoney(new BigDecimal("10000"));
		account.setMargin(BigDecimal.ZERO);
		account.setIsolatedMargin(BigDecimal.ZERO);

		AccountGroupEntity group = new AccountGroupEntity();
		group.setId(13L);
		group.setIsSimulate(true);
		group.setCurrencyUnit("USD");

		OrdersEntity order = new OrdersEntity();
		order.setSymbol("EURUSD");
		order.setType(OrderType.MARKET_ORDER);
		order.setOrderVolume(new BigDecimal("0.01"));
		order.setConf(JSON.toJSONString(fixedMarginConf()));

		BagOrderEntity bagOrder = new BagOrderEntity();
		bagOrder.setTradeAccountId(662865267L);
		bagOrder.setAccountGroupId(13L);
		bagOrder.setSymbol("EURUSD");
		bagOrder.setStatus(BagOrderStatus.BAG);
		bagOrder.setMarginType(MarginType.CROSS_MARGIN);
		bagOrder.setOrderVolume(new BigDecimal("0.01"));
		bagOrder.setStartPrice(new BigDecimal("1.1000"));
		bagOrder.setConf(order.getConf());

		TradeRecordsEntity fill = new TradeRecordsEntity();
		fill.setInOut(TradeType.IN);
		fill.setTradingVolume(new BigDecimal("0.01"));
		fill.setHandlingFees(BigDecimal.ZERO);
		fill.setInterestFees(BigDecimal.ZERO);
		fill.setStartPrice(new BigDecimal("1.1000"));
		fill.setTradePrice(new BigDecimal("1.1000"));
		fill.setTradeAmount(new BigDecimal("1100"));
		fill.setRemark(order.getConf());

		when(marginService.accountCrossMargin(eq(662865267L), anyList(), isNull())).thenReturn(new BigDecimal("2.50"));
		when(marginService.computeOrderBaseMargin(any(), any(), anyString(), any(), any(), any())).thenReturn(new BigDecimal("2.50"));
		when(accountService.updateById(account)).thenReturn(true);
		when(tradeRecordsService.saveBatch(anyList())).thenReturn(true);
		when(ordersService.save(order)).thenReturn(true);
		when(bagOrderService.save(bagOrder)).thenReturn(true);
		when(hedgeGroupService.getAccountGroup(13L)).thenReturn(group);
		doNothing().when(service).orderFinishUpdate(any(), any());
		doNothing().when(service).bagOrderFinishUpdate(any(), any());

		TransactionSynchronizationManager.initSynchronization();
		try (MockedStatic<SpringUtil> spring = mockStatic(SpringUtil.class)) {
			spring.when(() -> SpringUtil.getBean(ITradeService.class)).thenReturn(service);
			spring.when(() -> SpringUtil.getBean(IOrdersService.class)).thenReturn(ordersService);

			service.saveTradeData(order, bagOrder, List.of(fill), null, account, group);

			// Direct save() for brand-new snowflake IDs; no saveOrUpdate() extra SELECT.
			verify(ordersService).save(order);
			verify(ordersService, never()).saveOrUpdate(any());
			verify(bagOrderService).save(bagOrder);
			verify(bagOrderService, never()).saveOrUpdate(any());

			// Cache & Redis side effects must NOT run before DB commit.
			verifyNoInteractions(cacheService, redisService);

			for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
				sync.afterCommit();
			}
			verify(cacheService).updateAccount(account);
			verify(redisService).updateBagOrder(bagOrder);
		}
	}

	@Test
	void precomputedMarginEliminatesDuplicateAccountProfitAndMarginQueries() throws Exception {
		AccountServiceImpl accountService = new AccountServiceImpl();
		IOrderListenerClient listenerClient = mock(IOrderListenerClient.class);
		IMarginService marginService = mock(IMarginService.class);
		setField(accountService, "orderListenerClient", listenerClient);
		setField(accountService, "marginService", marginService);

		TradeServiceImpl tradeService = new TradeServiceImpl();
		ITradeService persistence = mock(ITradeService.class);
		setField(tradeService, "orderListenerClient", listenerClient);
		setField(tradeService, "marginService", marginService);

		AccountEntity account = new AccountEntity();
		account.setId(55L);
		account.setClientId(77L);
		account.setMoney(new BigDecimal("1000"));
		account.setMargin(BigDecimal.ZERO);
		account.setIsolatedMargin(BigDecimal.ZERO);

		AccountGroupEntity group = new AccountGroupEntity();
		group.setUsableAdvanceCharge(UsableAdvanceCharge.PROFIT_LOSS);
		group.setCurrencyUnit("USD");

		OrdersEntity order = new OrdersEntity();
		order.setId(10L);
		order.setOrderVolume(new BigDecimal("0.01"));

		BagOrderEntity bagOrder = new BagOrderEntity();
		bagOrder.setId(20L);
		bagOrder.setTradeAccountId(55L);
		bagOrder.setStatus(BagOrderStatus.BAG);
		bagOrder.setMarginType(MarginType.CROSS_MARGIN);
		bagOrder.setOrderVolume(new BigDecimal("0.01"));
		bagOrder.setStartPrice(new BigDecimal("1.1000"));
		bagOrder.setConf(JSON.toJSONString(fixedMarginConf()));

		TradeRecordsEntity fill = new TradeRecordsEntity();
		fill.setInOut(TradeType.IN);
		fill.setTradingVolume(new BigDecimal("0.01"));
		fill.setHandlingFees(BigDecimal.ZERO);
		fill.setInterestFees(BigDecimal.ZERO);
		fill.setStartPrice(new BigDecimal("1.1000"));
		fill.setTradePrice(new BigDecimal("1.1000"));
		fill.setTradeAmount(new BigDecimal("1100"));
		fill.setRemark(bagOrder.getConf());

		when(listenerClient.accountProfit(55L)).thenReturn(R.data(new BigDecimal("-50")));
		when(marginService.accountCrossMarginPair(eq(55L), anyList(), eq("EURUSD,1.1000")))
			.thenReturn(new IMarginService.CrossMarginPair(new BigDecimal("300"), new BigDecimal("200")));

		IAccountService.MarginPrecheckResult check = accountService.checkSufficientMargin(
			account, group, MarginType.CROSS_MARGIN, List.of(fill), "EURUSD,1.1000");
		assertTrue(check.sufficient());
		assertEquals(0, new BigDecimal("-50").compareTo(check.accountProfit()));
		assertEquals(0, new BigDecimal("200").compareTo(check.settledMargin()));

		ITradeService.PrecomputedMargin precomputed = new ITradeService.PrecomputedMargin(
			check.accountProfit(), check.accountProfitLoaded(), MarginType.CROSS_MARGIN, check.settledMargin());

		try (MockedStatic<SpringUtil> spring = mockStatic(SpringUtil.class)) {
			spring.when(() -> SpringUtil.getBean(ITradeService.class)).thenReturn(persistence);
			tradeService.saveTradeData(order, bagOrder, List.of(fill), "EURUSD,1.1000", account, group, precomputed);
		}

		// Both listener Feign call and crossMargin lookup ran exactly ONCE across precheck + saveTradeData.
		verify(listenerClient, times(1)).accountProfit(55L);
		verify(marginService, times(1)).accountCrossMarginPair(eq(55L), anyList(), eq("EURUSD,1.1000"));
		verify(marginService, never()).accountCrossMargin(anyLong(), anyList(), any());
		assertEquals(0, new BigDecimal("200").compareTo(account.getMargin()));
	}

	@Test
	void accountCrossMarginPairLoadsOnceAndPreservesInitialVsMaintenanceRates() throws Exception {
		MarginServiceImpl margin = new MarginServiceImpl();
		IRedisService redis = mock(IRedisService.class);
		LeverageRuleSetMapper rulesMapper = mock(LeverageRuleSetMapper.class);
		WeeklyScheduleService schedules = mock(WeeklyScheduleService.class);
		ISymbolsService symbols = mock(ISymbolsService.class);
		OrdersMapper ordersMapper = mock(OrdersMapper.class);

		setField(margin, "redisService", redis);
		setField(margin, "leverageRules", rulesMapper);
		setField(margin, "weeklySchedules", schedules);
		setField(margin, "symbolsService", symbols);
		setField(margin, "ordersMapper", ordersMapper);

		String rules = """
			[{"symbolExpression":"Forex/*","tiers":[{"to":"INFINITY","initialMarginRate":"3","maintenanceMarginRate":"2"}]}]
			""";
		when(rulesMapper.forAccount(12L)).thenReturn(List.of(new Assignment("tenant", "Real/STD", 2, "Real/*", rules)));
		when(redis.getBagOrderCross(12L)).thenReturn(List.of());
		when(ordersMapper.selectList(any())).thenReturn(List.of());

		TradeRecordsEntity trade = new TradeRecordsEntity();
		trade.setSymbol("EURUSD");
		trade.setInOut(TradeType.IN);
		trade.setBuySell(TradeDirection.BUY);
		trade.setTradingVolume(BigDecimal.ONE);
		trade.setStartPrice(BigDecimal.ONE);
		trade.setRemark(JSON.toJSONString(fixedMarginConf()));
		trade.setMode(OrderMode.LOCKED_POSITION);

		IMarginService.CrossMarginPair pair = margin.accountCrossMarginPair(12L, List.of(trade), null);
		assertEquals(new BigDecimal("300.00"), pair.precheckMargin());
		assertEquals(new BigDecimal("200.00"), pair.settledMargin());
		verify(redis, times(1)).getBagOrderCross(12L);
		verify(rulesMapper, times(1)).forAccount(12L);
	}

	@Test
	void bagOrderAddMarginLockIsTransactionalAndDefersExternalCacheCallsUntilAfterCommit() throws Exception {
		Method addMarginLock = BagOrderServiceImpl.class.getMethod("addMarginLock", Long.class, Long.class, BigDecimal.class);
		assertNotNull(addMarginLock.getAnnotation(Transactional.class), "addMarginLock must be @Transactional");

		BagOrderServiceImpl service = spy(new BagOrderServiceImpl());
		IAccountService accountService = mock(IAccountService.class);
		ICacheService cacheService = mock(ICacheService.class);
		IRedisService redisService = mock(IRedisService.class);
		setField(service, "accountService", accountService);
		setField(service, "cacheService", cacheService);
		setField(service, "redisService", redisService);

		BagOrderEntity bagOrder = new BagOrderEntity();
		bagOrder.setId(900L);
		bagOrder.setTradeAccountId(55L);
		bagOrder.setOrderMargin(new BigDecimal("10"));

		AccountEntity account = new AccountEntity();
		account.setId(55L);
		account.setMoney(new BigDecimal("500"));
		account.setMargin(BigDecimal.ZERO);
		account.setIsolatedMargin(new BigDecimal("10"));

		doReturn(bagOrder).when(service).getById(900L);
		when(accountService.getById(55L)).thenReturn(account);
		when(accountService.updateById(account)).thenReturn(true);
		doReturn(true).when(service).updateById(bagOrder);

		TransactionSynchronizationManager.initSynchronization();
		assertTrue(service.addMarginLock(900L, 55L, new BigDecimal("25")));

		// External cache/WS/Redis calls must NOT run before transaction commit.
		verify(accountService).updateById(account);
		verify(accountService, never()).saveOrUpdate(any());
		verify(service).updateById(bagOrder);
		verify(service, never()).saveOrUpdate(any());
		verifyNoInteractions(cacheService, redisService);
		verify(accountService, never()).accountWsSync(any(AccountEntity.class));

		for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
			sync.afterCommit();
		}
		verify(cacheService).clearAccount(55L);
		verify(accountService).accountWsSync(account);
		verify(redisService).updateBagOrder(bagOrder);
	}
}
