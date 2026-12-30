package org.trade.core.api;

import com.alibaba.fastjson.JSONObject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.tool.api.R;
import org.trade.core.entity.AccountEntity;
import org.trade.core.entity.AccountGroupEntity;
import org.trade.core.enums.AccountFundTransfer;
import org.trade.core.enums.MoneyRecordsType;
import org.trade.core.service.*;
import org.trade.core.service.impl.AccountServiceImpl;
import org.trade.core.service.impl.BagOrderServiceImpl;
import org.trade.core.serviceUtils.ICommonService;
import org.trade.core.serviceUtils.IProfitService;
import org.trade.core.vo.page.AccountPageVO;
import org.trade.core.vo.save.AccountMoneyTransferVO;
import org.trade.core.vo.save.HandRechargeVO;
import org.trade.core.vo.save.OrderCreateVO;
import org.trade.core.vo.search.AccountTradeSymbolListSearchVO;
import org.trade.listener.feign.IOrderListenerClient;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class Round2SecurityAndFinancialGuardTest {

	private MockedStatic<I18nUtil> i18n;

	@BeforeEach
	void setUp() {
		i18n = mockStatic(I18nUtil.class, inv -> "msg");
	}

	@AfterEach
	void tearDown() {
		i18n.close();
	}

	@Test
	void publicApiControllerExposesNoTestEndpoints() {
		long testMethods = Arrays.stream(PublicApiController.class.getDeclaredMethods())
			.filter(m -> m.getName().equals("timeConvert") || m.getName().equals("i18n")
				|| m.getName().equals("orderBy") || m.getName().equals("getIp"))
			.count();
		assertEquals(0L, testMethods, "Debug /test/* endpoints must be removed from PublicApiController");
	}

	@Test
	void bagOrderRejectsZeroAndNegativeMarginAmounts() {
		BagOrderServiceImpl service = spy(new BagOrderServiceImpl());
		assertThrows(IllegalArgumentException.class, () -> service.addMarginLock(1L, 10L, new BigDecimal("-999999")));
		assertThrows(IllegalArgumentException.class, () -> service.addMarginLock(1L, 10L, BigDecimal.ZERO));
		assertThrows(IllegalArgumentException.class, () -> service.extractMarginLock(1L, 10L, new BigDecimal("-10")));
		assertThrows(IllegalArgumentException.class, () -> service.extractMarginLock(1L, 10L, BigDecimal.ZERO));
	}

	@Test
	void ordersApiChecksAccountOwnershipOnNewOrderMarginAndBgaOrderPriceProfit() {
		IOrdersService orders = mock(IOrdersService.class);
		ICommonService common = mock(ICommonService.class);
		IProfitService profit = mock(IProfitService.class);
		OrdersApiController api = new OrdersApiController(null, orders, null, common, null, null, profit);

		OrderCreateVO req = new OrderCreateVO();
		req.setTradeAccountId(99L);
		when(common.operateAccountAuth(99L)).thenReturn(false);
		assertThrows(IllegalArgumentException.class, () -> api.newOrderMargin(req));
		verifyNoInteractions(orders);

		assertThrows(IllegalArgumentException.class, () -> api.bgaOrderPriceProfit("99-EURUSD-13-1001"));
		verifyNoInteractions(profit);

		when(common.operateAccountAuth(99L)).thenReturn(true);
		when(profit.bgaOrderPriceProfit("99-EURUSD-13-1001")).thenReturn(new JSONObject());
		assertTrue(api.bgaOrderPriceProfit("99-EURUSD-13-1001").isSuccess());
	}

	@Test
	void accountApiRejectsCrossCurrencyTransferAndNegativeSimulateDepositAndForeignTradeSymbolList() {
		IAccountService accounts = mock(IAccountService.class);
		IAccountGroupService groups = mock(IAccountGroupService.class);
		IMoneyRecordsService moneyRecords = mock(IMoneyRecordsService.class);
		ICommonService common = mock(ICommonService.class);
		AccountApiController api = new AccountApiController(null, null, accounts, groups, moneyRecords, common, null, null);

		// Cross-currency transfer must fail even for same client
		AccountPageVO from = new AccountPageVO();
		from.setClientId(7L);
		from.setFundTransfer(AccountFundTransfer.ALLOWABLE);
		from.setIsSimulate(false);
		from.setCurrencyUnit("JPY");

		AccountPageVO to = new AccountPageVO();
		to.setClientId(7L);
		to.setFundTransfer(AccountFundTransfer.ALLOWABLE);
		to.setIsSimulate(false);
		to.setCurrencyUnit("USD");

		when(accounts.getAccountDetail(1L)).thenReturn(from);
		when(accounts.getAccountDetail(2L)).thenReturn(to);
		when(common.operateClientAuth(7L)).thenReturn(true);

		AccountMoneyTransferVO transferVO = new AccountMoneyTransferVO();
		transferVO.setFromAccountId(1L);
		transferVO.setToAccountId(2L);
		transferVO.setMoney(new BigDecimal("10000"));
		assertThrows(IllegalArgumentException.class, () -> api.transfer(transferVO));
		verify(accounts, never()).moneyTransfer(any());

		// Negative simulate deposit must fail
		HandRechargeVO sim = new HandRechargeVO();
		sim.setAccountId(1L);
		sim.setType(MoneyRecordsType.DEPOSIT_SIMULATE);
		sim.setMoney(new BigDecimal("-500"));
		assertThrows(IllegalArgumentException.class, () -> api.rechargeSimulate(sim));
		verify(accounts, never()).rechargeSimulateLock(any(), any(), any(), any());

		// Foreign tradeSymbolList must be denied
		AccountTradeSymbolListSearchVO search = new AccountTradeSymbolListSearchVO();
		search.setAccountId(88L);
		when(common.operateAccountAuth(88L)).thenReturn(false);
		assertThrows(IllegalArgumentException.class, () -> api.tradeSymbolList(search));
		verify(accounts, never()).accountTradeSymbolList(any(), any(), any(), any());
	}

	@Test
	void positiveActivityRewardSkipsWithdrawalBalanceCheckAndTransferFailsClosedOnListenerError() throws Exception {
		AccountServiceImpl service = spy(new AccountServiceImpl());
		IOrderListenerClient listener = mock(IOrderListenerClient.class);
		IMoneyRecordsService moneyRecords = mock(IMoneyRecordsService.class);
		org.trade.core.parity.service.AccountAutomation automation = mock(org.trade.core.parity.service.AccountAutomation.class);
		org.trade.core.serviceUtils.ICacheService cacheService = mock(org.trade.core.serviceUtils.ICacheService.class);
		setField(service, "orderListenerClient", listener);
		setField(service, "moneyRecordsService", moneyRecords);
		setField(service, "accountAutomation", automation);
		setField(service, "cacheService", cacheService);
		doReturn(true).when(service).saveOrUpdate(any(AccountEntity.class));
		when(moneyRecords.save(any())).thenReturn(true);

		Method moneyChange = AccountServiceImpl.class.getDeclaredMethod(
			"moneyChange", AccountEntity.class, MoneyRecordsType.class, BigDecimal.class, String.class, String.class, String.class);
		moneyChange.setAccessible(true);

		// Positive ACTIVITY reward must succeed without querying accountProfit or failing balance check
		AccountEntity underwater = new AccountEntity();
		underwater.setId(5L);
		underwater.setClientId(50L);
		underwater.setMoney(new BigDecimal("10"));
		underwater.setMargin(new BigDecimal("100"));
		underwater.setIsolatedMargin(BigDecimal.ZERO);

		AccountEntity rewarded;
		try (MockedStatic<org.springblade.core.tool.utils.SpringUtil> spring = mockStatic(org.springblade.core.tool.utils.SpringUtil.class)) {
			IAccountService wsSelf = mock(IAccountService.class);
			spring.when(() -> org.springblade.core.tool.utils.SpringUtil.getBean(IAccountService.class)).thenReturn(wsSelf);
			rewarded = (AccountEntity) moneyChange.invoke(
				service, underwater, MoneyRecordsType.ACTIVITY, new BigDecimal("25"), "bonus", "sys", "act-1");
		}
		assertEquals(0, new BigDecimal("35").compareTo(rewarded.getMoney()));
		verifyNoInteractions(listener);

		// Negative TRANSFER must fail-closed when trade-listener accountProfit fails
		when(listener.accountProfit(5L)).thenReturn(R.fail("listener down"));
		var ex = assertThrows(java.lang.reflect.InvocationTargetException.class, () -> moneyChange.invoke(
			service, underwater, MoneyRecordsType.TRANSFER, new BigDecimal("-5"), "xfer", "user", null));
		assertInstanceOf(IllegalArgumentException.class, ex.getCause());
	}

	private static void setField(Object target, String name, Object value) throws Exception {
		Class<?> c = target.getClass();
		while (c != null) {
			try {
				Field f = c.getDeclaredField(name);
				f.setAccessible(true);
				f.set(target, value);
				return;
			} catch (NoSuchFieldException ignored) {
				c = c.getSuperclass();
			}
		}
		throw new NoSuchFieldException(name);
	}
}
