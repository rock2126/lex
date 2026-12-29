package org.trade.core.serviceUtils.impl;

import com.alibaba.fastjson.JSON;
import org.junit.jupiter.api.Test;
import org.trade.core.entity.*;
import org.trade.core.enums.*;
import org.trade.core.serviceUtils.IRedisService;
import org.trade.core.serviceUtils.IExchangeSettlementService;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageActiveSchedule;
import org.trade.core.parity.dto.LeverageRuleDTOs.ActiveTimeWindow;
import java.time.LocalDateTime;
import org.trade.core.mapper.OrdersMapper;
import org.trade.core.parity.mapper.LeverageRuleSetMapper;
import org.trade.core.parity.mapper.LeverageRuleSetMapper.Assignment;
import org.trade.core.service.ISymbolsService;
import org.trade.core.service.WeeklyScheduleService;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

class FloatingLeverageMarginTest {
	private final MarginServiceImpl margin = new MarginServiceImpl();
	private final IRedisService redis = mock(IRedisService.class);

	private final LeverageRuleSetMapper mapper = mock(LeverageRuleSetMapper.class);
	private final OrdersMapper pending = mock(OrdersMapper.class);

	private void inject(String name, Object value) throws Exception {
		var field = MarginServiceImpl.class.getDeclaredField(name);
		field.setAccessible(true);
		field.set(margin, value);
	}

	private void configure(String rules) throws Exception {
		inject("redisService", redis);
		inject("leverageRules", mapper);
		inject("weeklySchedules", mock(WeeklyScheduleService.class));
		inject("symbolsService", mock(ISymbolsService.class));
		inject("ordersMapper", pending);
		when(mapper.forAccount(12L)).thenReturn(List.of(new Assignment("tenant", "Real/STD", 2, "Real/*,!Real/VIP*", rules)));
	}

	private TradeRecordsEntity request(String symbol, String lots, String perLot) {
		var conf = new SymbolConfEntity();
		conf.setPrepaymentConf("{\"mode\":\"fixed_margin\",\"fixed_margin\":{\"initial_margin\":" + perLot + ",\"locked_position_margin\":0,\"is_unilateral\":true}}");
		conf.setContractSize(100000);
		conf.setBaseCurrency("USD");
		conf.setCalculationType(SymbolCalculationType.FOREIGN_CURRENCY);
		var record = new TradeRecordsEntity();
		record.setSymbol(symbol);
		record.setInOut(TradeType.IN);
		record.setBuySell(TradeDirection.BUY);
		record.setTradingVolume(new BigDecimal(lots));
		record.setStartPrice(BigDecimal.ONE);
		record.setRemark(JSON.toJSONString(conf));
		record.setMode(OrderMode.LOCKED_POSITION);
		return record;
	}

	@Test
	void fin09RoundsEachTierAfterPoolingOpenRequests() throws Exception {
		configure("""
			[{"scope":"volume","symbolExpression":"Forex/*","tiers":[
			  {"to":"2","initialMarginRate":"3","maintenanceMarginRate":"2"},
			  {"to":"5","initialMarginRate":"6","maintenanceMarginRate":"4"},
			  {"to":"10","initialMarginRate":"10","maintenanceMarginRate":"6"},
			  {"to":"INFINITY","initialMarginRate":"14","maintenanceMarginRate":"8"}]}]
			""");
		var position = new BagOrderEntity();
		position.setSymbol("EURUSD");
		position.setBuySell(TradeDirection.BUY);
		position.setOrderBaseMargin(new BigDecimal("625"));
		position.setOrderVolume(new BigDecimal("5"));
		position.setConf(request("EURUSD", "5", "125").getRemark());
		when(redis.getBagOrderCross(12L)).thenReturn(List.of(position));
		var order = new OrdersEntity();
		order.setId(21L);
		order.setSymbol("EURUSD");
		order.setBuySell(TradeDirection.BUY);
		order.setOrderVolume(new BigDecimal("15"));
		order.setTradingVolume(new BigDecimal("2"));
		order.setLimitPrice(BigDecimal.ONE);
		order.setConf(request("EURUSD", "5", "250").getRemark());
		when(pending.selectList(any())).thenReturn(List.of(order));
		var request = request("EURUSD", "8", "375");
		request.setOrderId(21L);
		var result = margin.accountCrossMargin(12L, List.of(request));
		assertEquals(new BigDecimal("54961.53"), result);
	}

	@Test
	void assignedRulesUseInitialThenMaintenanceAndRefreshWithoutActivation() throws Exception {
		String rules = """
			[{"symbolExpression":"*","tiers":[{"to":"INFINITY","initialMarginRate":"5"}]},
			 {"symbolExpression":"Forex/*,!Forex/GBP*","tiers":[{"to":"INFINITY","initialMarginRate":"3","maintenanceMarginRate":"2"}]}]
			""";
		configure(rules);
		var trade = request("EURUSD", "1", "100");
		assertEquals(new BigDecimal("300.00"), margin.accountCrossMargin(12L, List.of(trade)));
		assertEquals(new BigDecimal("200.00"), margin.accountCrossMargin(12L, List.of(trade), null));
		assertEquals(new BigDecimal("500.00"), margin.accountCrossMargin(12L, List.of(request("GBPUSD", "1", "100"))));
		when(mapper.forAccount(12L)).thenReturn(List.of(new Assignment("tenant", "Real/VIP1", 2, "Real/*,!Real/VIP*", rules)));
		assertEquals(0, new BigDecimal("100").compareTo(margin.accountCrossMargin(12L, List.of(trade))));
	}

	@Test
	void notionalUsesRuleCurrencyAndPoolsOnlyWhenConfigured() throws Exception {
		String rules = """
			[{"scope":"notional","currency":"EUR","symbolExpression":"*","tiers":[
			 {"to":"100000","initialMarginRate":"2"},{"to":"INFINITY","initialMarginRate":"4"}]}]
			""";
		configure(rules);
		var fx = mock(IExchangeSettlementService.class);
		inject("exchangeSettlementService", fx);
		when(fx.exchangeSettlementUsd("USD", new BigDecimal("100000"), "EUR", null)).thenReturn(new BigDecimal("80000"));
		var trades = List.of(request("EURUSD", "1", "100"), request("GBPUSD", "1", "100"));
		assertEquals(new BigDecimal("550.00"), margin.accountCrossMargin(12L, trades));
		configure(rules.replace("notional", "symbol_notional"));
		assertEquals(new BigDecimal("400.00"), margin.accountCrossMargin(12L, trades));
	}

	@Test
	void largerBaseSideWinsBeforeTieringAndBuyWinsTies() throws Exception {
		configure("""
			[{"scope":"symbol_volume","symbolExpression":"*","tiers":[
			 {"to":"1","initialMarginRate":"1"},{"to":"INFINITY","initialMarginRate":"10"}]}]
			""");
		var sell = request("EURUSD", "2", "100");
		sell.setBuySell(TradeDirection.SELL);
		assertEquals(new BigDecimal("200.00"), margin.accountCrossMargin(12L, List.of(sell, request("EURUSD", "1", "200"))));
		assertEquals(new BigDecimal("1100.00"), margin.accountCrossMargin(12L, List.of(sell, request("EURUSD", "1", "199"))));
	}

	@Test
	void scheduleIncludesLastSecondAndRespectsDisabledWindows() {
		var schedule = new LeverageActiveSchedule();
		schedule.setEnabled(true);
		schedule.setWeekdays(List.of(0));
		schedule.setMonths(List.of(5));
		schedule.setDateFrom("2026-05-03");
		schedule.setDateTo("2026-05-03");
		var window = new ActiveTimeWindow();
		window.setStart("09:00:00");
		window.setEnd("12:00:00");
		schedule.setTimeWindows(List.of(window));
		var time = LocalDateTime.parse("2026-05-03T12:00:00.999");
		assertTrue(FloatingLeverage.active(List.of(schedule), time));
		assertFalse(FloatingLeverage.active(List.of(schedule), time.plusSeconds(1)));
		assertFalse(FloatingLeverage.active(List.of(schedule), time.plusDays(7)));
		schedule.setEnabled(false);
		assertTrue(FloatingLeverage.active(List.of(schedule), time.plusDays(7)));
	}
}
