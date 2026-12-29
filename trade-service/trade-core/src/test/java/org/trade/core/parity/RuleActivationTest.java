package org.trade.core.parity;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.trade.core.parity.dto.AutomationDTOs.AutomationAction;
import org.trade.core.parity.dto.AutomationDTOs.AutomationRule;
import org.trade.core.parity.dto.AutomationDTOs.ConditionNode;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeRule;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageRuleSet;
import org.trade.core.parity.dto.RoutingDTOs.RoutingRule;
import org.trade.core.parity.entity.AutomationRuleEntity;
import org.trade.core.parity.entity.HoldingFeeRuleEntity;
import org.trade.core.parity.entity.LeverageRuleSetEntity;
import org.trade.core.parity.entity.RoutingRuleEntity;
import org.trade.core.parity.mapper.AutomationExecutionLogMapper;
import org.trade.core.parity.mapper.AutomationRuleMapper;
import org.trade.core.parity.mapper.HoldingFeeChargeMapper;
import org.trade.core.parity.mapper.HoldingFeeRuleMapper;
import org.trade.core.parity.mapper.LeverageRuleSetMapper;
import org.trade.core.parity.mapper.RoutingLogMapper;
import org.trade.core.parity.mapper.RoutingRuleMapper;
import org.trade.core.parity.service.AutomationRuleParityService;
import org.trade.core.parity.service.HoldingFeeRuleParityService;
import org.trade.core.parity.service.LeverageRuleParityService;
import org.trade.core.parity.service.RoutingRuleParityService;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class RuleActivationTest {

	private MockedStatic<AuthUtil> auth;

	@BeforeEach
	void setUp() {
		auth = mockStatic(AuthUtil.class);
		auth.when(AuthUtil::getTenantId).thenReturn("000000");
		auth.when(AuthUtil::getUserId).thenReturn(1001L);
	}

	@AfterEach
	void tearDown() {
		auth.close();
	}

	@Test
	void leverageGroupAssignmentsOnlyConfirmPersistedConfiguration() {
		LeverageRuleSetMapper mapper = mock(LeverageRuleSetMapper.class);
		LeverageRuleParityService service = new LeverageRuleParityService(mapper);
		LeverageRuleSet rule = new LeverageRuleSet();
		rule.setName("Tiers");
		assertThrows(ServiceException.class, () -> service.save(rule));
		LeverageRuleSetEntity existing = new LeverageRuleSetEntity();
		existing.setId(10L);
		when(mapper.selectOne(any())).thenReturn(existing);
		assertThrows(ServiceException.class, () -> service.assignGroups("10", "Demo/*"));
		when(mapper.updateById(any(LeverageRuleSetEntity.class))).thenReturn(1);
		assertEquals("Demo/*", service.assignGroups("10", "Demo/*").getAssignedGroups());
		assertEquals("", service.removeGroups("10", List.of("Demo/*")).getAssignedGroups());
	}

	@Test
	void routingValidatesActivationAndUsesEnabledFlag() {
		RoutingRuleMapper mapper = mock(RoutingRuleMapper.class);
		RoutingRuleParityService service = new RoutingRuleParityService(mapper, mock(RoutingLogMapper.class));
		RoutingRule rule = new RoutingRule();
		rule.setName("Route");
		rule.setActionType("REJECT");
		rule.setEnabled(true);
		assertThrows(ServiceException.class, () -> service.save(rule));
		assertThrows(ServiceException.class, () -> service.toggleStatus("11", true));


		RoutingRuleEntity legacy = new RoutingRuleEntity();
		legacy.setEnabled(1);
		when(mapper.selectList(any())).thenReturn(List.of(legacy));
		when(mapper.selectOne(any())).thenReturn(legacy);
		when(mapper.updateById(any(RoutingRuleEntity.class))).thenReturn(1);
		when(mapper.insert(any(RoutingRuleEntity.class))).thenReturn(1);
		assertTrue(service.list(null, true).get(0).getEnabled());
		var c = new org.trade.core.parity.dto.RoutingDTOs.RoutingConditionItem();
		c.setField("symbol");
		c.setOperator("MATCH");
		c.setValue("EUR*");
		rule.setConditions(List.of(c));
		rule.setEnabled(null);
		assertFalse(service.save(rule).getEnabled());
		rule.setId("11");
		rule.setEnabled(true);
		assertTrue(service.save(rule).getEnabled());
		assertTrue(service.toggleStatus("11", false));
		assertEquals(0, legacy.getEnabled());
		assertTrue(service.toggleStatus("11", true));
		assertEquals(1, legacy.getEnabled());
	}

	@Test
	void automationValidatesActivationAndUsesEnabledFlag() {
		AutomationRuleMapper mapper = mock(AutomationRuleMapper.class);
		AutomationRuleParityService service = new AutomationRuleParityService(mapper, mock(AutomationExecutionLogMapper.class));
		AutomationRule rule = new AutomationRule();
		rule.setName("Alert");
		rule.setTriggerEvent("ACCOUNT_CREATED");
		ConditionNode root = new ConditionNode();
		root.setKind("GROUP");
		root.setCombinator("AND");
		rule.setConditionTree(root);
		AutomationAction action = new AutomationAction();
		action.setType("CONFIG");
		rule.setActions(List.of(action));
		rule.setEnabled(true);
		assertThrows(ServiceException.class, () -> service.save(rule));
		assertThrows(ServiceException.class, () -> service.toggleStatus("12", true));


		AutomationRuleEntity legacy = new AutomationRuleEntity();
		legacy.setEnabled(1);
		when(mapper.selectList(any())).thenReturn(List.of(legacy));
		when(mapper.selectOne(any())).thenReturn(legacy);
		when(mapper.updateById(any(AutomationRuleEntity.class))).thenReturn(1);
		when(mapper.insert(any(AutomationRuleEntity.class))).thenReturn(1);
		assertTrue(service.list(null, null, true).get(0).getEnabled());
		action.setTargetField("STATUS");
		action.setTargetValue("DISABLED");
		rule.setEnabled(null);
		assertFalse(service.save(rule).getEnabled());
		rule.setId("12");
		rule.setEnabled(true);
		assertTrue(service.save(rule).getEnabled());
		assertTrue(service.toggleStatus("12", false));
		assertEquals(0, legacy.getEnabled());
		assertTrue(service.toggleStatus("12", true));
		assertEquals(1, legacy.getEnabled());
	}

	@Test
	void holdingFeeCanActivateAndUpdateExistingRules() {
		HoldingFeeRuleMapper mapper = mock(HoldingFeeRuleMapper.class);
		HoldingFeeRuleParityService service = new HoldingFeeRuleParityService(mapper, mock(HoldingFeeChargeMapper.class));
		HoldingFeeRule rule = new HoldingFeeRule();
		rule.setName("Fees");
		rule.setChargeMode("POINTS");
		rule.setChargeTime("00:00");
		rule.setStatus("ENABLED");
		rule.setAccountGroupExpression("/Real/*");
		rule.setWeekdayCoefficients(java.util.Map.of("1","1"));
		var item = new org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeSymbolItem();
		item.setSymbol("EURUSD");
		item.setBuyFee("-1");
		item.setSellFee("1");
		rule.setSymbols(List.of(item));

		HoldingFeeRuleEntity legacy = new HoldingFeeRuleEntity();
		legacy.setStatus("ENABLED");
		when(mapper.selectList(any())).thenReturn(List.of(legacy));
		when(mapper.selectOne(any())).thenReturn(legacy);
		when(mapper.updateById(any(HoldingFeeRuleEntity.class))).thenReturn(1);
		when(mapper.insert(any(HoldingFeeRuleEntity.class))).thenReturn(1);
		assertEquals("ENABLED", service.list().get(0).getStatus());
		assertEquals("ENABLED", service.save(rule).getStatus());
		rule.setStatus("DISABLED");
		rule.setChargeFrequencyDays(-1);
		assertThrows(ServiceException.class, () -> service.save(rule));
		rule.setChargeFrequencyDays(0);
		HoldingFeeRule saved = service.save(rule);
		assertEquals(0, saved.getChargeFrequencyDays());
		assertEquals("DISABLED", saved.getStatus());
		rule.setId("13");
		rule.setStatus("ENABLED");
		assertEquals("ENABLED", service.save(rule).getStatus());
		assertEquals("DISABLED", service.toggleStatus("13", "DISABLED").getStatus());
		assertEquals("DISABLED", legacy.getStatus());
		assertEquals("ENABLED", service.toggleStatus("13", " enabled ").getStatus());
		rule.setServerTimeZone("unknown");
		assertThrows(ServiceException.class, () -> service.save(rule));
	}
}
