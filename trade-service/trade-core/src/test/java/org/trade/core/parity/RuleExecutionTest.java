package org.trade.core.parity;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.alibaba.fastjson.JSON;

import org.junit.jupiter.api.Test;
import org.springblade.core.log.exception.ServiceException;
import org.trade.core.entity.*;
import org.trade.core.enums.*;
import org.trade.core.parity.entity.*;
import org.trade.core.parity.mapper.*;
import org.trade.core.parity.service.AccountAutomation;
import org.trade.core.parity.service.OrderRouting;

import java.math.BigDecimal;
import java.util.List;

class RuleExecutionTest {
    @Test
    void enabledRoutingMatchesOpeningOrdersOnlyAndRejectsUnavailableDestinations() {
        var rules = mock(RoutingRuleMapper.class);
        var logs = mock(RoutingLogMapper.class);
        var routing = new OrderRouting(rules, logs);
        var group = new AccountGroupEntity();
        group.setIsSimulate(false);
        group.setGroupCode("VIP");
        var order = new OrdersEntity();
        order.setTradeAccountId(2L);
        order.setUserId(3L);
        order.setType(OrderType.MARKET_ORDER);
        order.setBuySell(TradeDirection.BUY);
        order.setOrderVolume(BigDecimal.ONE);
        order.setConf("{\"contractSize\":100}");
        order.setSymbol("EURUSD");
        order.setExecuteOrderId(42L);
        routing.apply(order, group, null, 5);
        verifyNoInteractions(rules, logs);
        order.setExecuteOrderId(null);
        var r = new RoutingRuleEntity();
        r.setId(10L);
        r.setEnabled(1);
        r.setTenantId("t1");
        r.setActionType("INTERNAL_B_BOOK");
        r.setPriceMode("MARKET_PRICE");
        r.setConditionsJson(
                """
                [{"field":"accountGroup","operator":"MATCH","value":"Real/*,!Real/Basic"},
                 {"field":"volume","operator":"BETWEEN","value":"1.00","valueMax":"1.25"}]
                """);
        when(rules.forClient(3L)).thenReturn(List.of(r));
        when(logs.insert(any(RoutingLogEntity.class))).thenReturn(1);
        group.setGroupCode("Basic");
        routing.apply(order, group, null, 5);
        verifyNoInteractions(logs);
        group.setGroupCode("VIP");
        routing.apply(order, group, null, 5);
        assertEquals("B", JSON.parseObject(order.getConf()).getString("executionBook"));
        assertEquals(100, JSON.parseObject(order.getConf()).getIntValue("contractSize"));
        r.setActionType("REJECT");
        assertThrows(ServiceException.class, () -> routing.apply(order, group, null, 5));
        r.setActionType("GATEWAY");
        r.setTargetGatewayId("12");
        assertThrows(ServiceException.class, () -> routing.apply(order, group, null, 5));
        when(rules.gateway("t1", "12"))
                .thenReturn(new RoutingRuleMapper.Gateway("FIX", "Real/VIP", "XAU*"));
        assertThrows(ServiceException.class, () -> routing.apply(order, group, null, 5));
        when(rules.gateway("t1", "12"))
                .thenReturn(new RoutingRuleMapper.Gateway("FIX", "Real/VIP", "EUR*"));
        routing.apply(order, group, null, 5);
        assertEquals("FIX", JSON.parseObject(order.getConf()).getString("executionSource"));
        group.setIsSimulate(true);
        r.setConditionsJson("[{\"field\":\"symbol\",\"operator\":\"MATCH\",\"value\":\"EUR*\"}]");
        assertThrows(ServiceException.class, () -> routing.apply(order, group, null, 5));
    }

    @Test
    void depositExecutesScopedRulesAndHonorsAccountLimit() {
        var rules = mock(AutomationRuleMapper.class);
        var logs = mock(AutomationExecutionLogMapper.class);
        var engine = new AccountAutomation(rules, logs);
        var a = new AccountEntity();
        a.setId(12L);
        a.setClientId(11L);
        a.setMoney(new BigDecimal("10.00"));
        a.setStatus(AccountStatus.ENABLE);
        a.setIsTrade(true);
        var g = new AccountGroupEntity();
        g.setGroupCode("VIP");
        g.setIsSimulate(false);
        var rule = new AutomationRuleEntity();
        rule.setEnabled(1);
        rule.setId(13L);
        rule.setName("Limit");
        rule.setTenantId("t");
        rule.setAccountGroupWildcard("Real/*");
        rule.setTriggerEvent("ACCOUNT_DEPOSIT");
        rule.setMaxExecutionsPerAccount(1);
        rule.setConditionTreeJson(
                """
{"kind":"GROUP","combinator":"AND","children":[{"kind":"LEAF","field":"balance","operator":"GTE","value":"10"}]}
""");
        rule.setActionsJson(
                "[{\"type\":\"CONFIG\",\"targetField\":\"TRADE_LICENSE\",\"targetValue\":\"DISABLED\"}]");
        when(rules.active(11L, "ACCOUNT_BALANCE_CHANGED", "ACCOUNT_DEPOSIT"))
                .thenReturn(List.of(rule));
        when(rules.successes(eq(rule), eq("12"), any())).thenReturn(0L, 1L);
        when(rules.permissions(12L, 11L, "1", false)).thenReturn(1);
        when(logs.insert(any(AutomationExecutionLogEntity.class))).thenReturn(1);
        engine.apply(a, () -> g, MoneyRecordsType.WITHDRAWAL);
        assertTrue(a.getIsTrade());
        engine.apply(a, () -> g, MoneyRecordsType.DEPOSIT);
        assertFalse(a.getIsTrade());
        engine.apply(a, () -> g, MoneyRecordsType.DEPOSIT);
        verify(rules).permissions(12L, 11L, "1", false);
        verify(logs)
                .insert(
                        org.mockito.ArgumentMatchers.<AutomationExecutionLogEntity>argThat(
                                l -> "SUCCESS".equals(l.getStatus())));
        verify(logs)
                .insert(
                        org.mockito.ArgumentMatchers.<AutomationExecutionLogEntity>argThat(
                                l -> "SKIPPED".equals(l.getStatus())));
    }
}
