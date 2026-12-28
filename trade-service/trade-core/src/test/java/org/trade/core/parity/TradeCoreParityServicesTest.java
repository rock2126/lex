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
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeChargeEntry;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeRefundPreview;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeSymbolItem;
import org.trade.core.parity.dto.HotSymbolDTOs.GuestQuoteConfig;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageRuleSet;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageSymbolRule;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageTier;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.CompanyUrlsConfig;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.OpenAccountEntryResolution;
import org.trade.core.parity.dto.RoutingDTOs.RoutingRule;
import org.trade.core.parity.entity.LeverageRuleSetEntity;
import org.trade.core.parity.entity.OpenAccountSettingEntity;
import org.trade.core.parity.entity.RoutingRuleEntity;
import org.trade.core.parity.mapper.AutomationExecutionLogMapper;
import org.trade.core.parity.mapper.AutomationRuleMapper;
import org.trade.core.parity.mapper.GuestQuoteConfigMapper;
import org.trade.core.parity.mapper.HoldingFeeChargeMapper;
import org.trade.core.parity.mapper.HoldingFeeRuleMapper;
import org.trade.core.parity.mapper.HotSymbolMapper;
import org.trade.core.parity.mapper.LeverageRuleSetMapper;
import org.trade.core.parity.mapper.OpenAccountSettingMapper;
import org.trade.core.parity.mapper.OpenAccountTypeMapper;
import org.trade.core.parity.mapper.RoutingLogMapper;
import org.trade.core.parity.mapper.RoutingRuleMapper;
import org.trade.core.parity.service.AutomationRuleParityService;
import org.trade.core.parity.service.HoldingFeeRuleParityService;
import org.trade.core.parity.service.HotSymbolParityService;
import org.trade.core.parity.service.LeverageRuleParityService;
import org.trade.core.parity.service.OpenAccountSettingParityService;
import org.trade.core.parity.service.ParityJsonSupport;
import org.trade.core.parity.service.RoutingRuleParityService;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.when;

class TradeCoreParityServicesTest {

	private MockedStatic<AuthUtil> auth;

	@BeforeEach
	void setUp() {
		auth = mockStatic(AuthUtil.class);
		auth.when(AuthUtil::getTenantId).thenReturn("000000");
		auth.when(AuthUtil::getUserId).thenReturn(1001L);
		auth.when(AuthUtil::getUserName).thenReturn("risk_admin");
	}

	@AfterEach
	void tearDown() {
		auth.close();
	}

	// ---- WS-14: Floating Leverage 30-rule cap & BigDecimal tier validation ----

	@Test
	void leverageRuleRejectsThirtyFirstRuleSet() {
		LeverageRuleSetMapper mapper = mock(LeverageRuleSetMapper.class);
		LeverageRuleParityService service = new LeverageRuleParityService(mapper);
		when(mapper.selectCount(any())).thenReturn(30L);

		LeverageRuleSet ruleSet = buildValidLeverageRuleSet("Rule #31", 2);
		assertThrows(ServiceException.class, () -> service.save(ruleSet));
	}

	@Test
	void leverageRuleAllowsUpdateWhenAtThirtyCap() {
		LeverageRuleSetMapper mapper = mock(LeverageRuleSetMapper.class);
		LeverageRuleParityService service = new LeverageRuleParityService(mapper);
		LeverageRuleSetEntity existing = new LeverageRuleSetEntity();
		existing.setId(5001L);
		existing.setTenantId("000000");
		existing.setIsDeleted(0);
		when(mapper.selectOne(any())).thenReturn(existing);
		when(mapper.updateById(any(LeverageRuleSetEntity.class))).thenReturn(1);

		LeverageRuleSet ruleSet = buildValidLeverageRuleSet("Rule Updated", 3);
		ruleSet.setId("5001");
		LeverageRuleSet saved = service.save(ruleSet);
		assertEquals("5001", saved.getId());
		assertEquals("Rule Updated", saved.getName());
	}

	@Test
	void leverageTierValidationEnforcesTwentyCapAndBigDecimalMonotonicity() {
		// 21 tiers -> rejected
		List<LeverageTier> tooMany = new ArrayList<>();
		for (int i = 1; i <= 21; i++) {
			LeverageTier t = new LeverageTier();
			t.setTo(String.valueOf(i * 10));
			t.setInitialMarginRate("1.00");
			t.setMaintenanceMarginRate("0.50");
			tooMany.add(t);
		}
		assertThrows(ServiceException.class, () -> LeverageRuleParityService.validateTiers(tooMany, "FX"));

		// Non-ascending upper bounds -> rejected
		LeverageTier t1 = new LeverageTier();
		t1.setTo("100.50");
		t1.setInitialMarginRate("1.00");
		LeverageTier t2 = new LeverageTier();
		t2.setTo("100.50");
		t2.setInitialMarginRate("2.00");
		assertThrows(ServiceException.class, () -> LeverageRuleParityService.validateTiers(List.of(t1, t2), "FX"));

		// INFINITY in non-final tier -> rejected
		LeverageTier infFirst = new LeverageTier();
		infFirst.setTo("INFINITY");
		infFirst.setInitialMarginRate("1.00");
		LeverageTier afterInf = new LeverageTier();
		afterInf.setTo("500");
		afterInf.setInitialMarginRate("2.00");
		assertThrows(ServiceException.class, () -> LeverageRuleParityService.validateTiers(List.of(infFirst, afterInf), "FX"));

		// Valid ascending BigDecimal tiers ending in INFINITY -> accepted
		LeverageTier ok1 = new LeverageTier();
		ok1.setTo("10.25");
		ok1.setInitialMarginRate("1.00");
		ok1.setMaintenanceMarginRate("");
		LeverageTier ok2 = new LeverageTier();
		ok2.setTo("INFINITY");
		ok2.setInitialMarginRate("2.50");
		ok2.setMaintenanceMarginRate("1.25");
		assertDoesNotThrow(() -> LeverageRuleParityService.validateTiers(List.of(ok1, ok2), "FX"));
	}

	// ---- WS-16: Routing 32-rule cap ----

	@Test
	void routingRuleEnforcesThirtyTwoRuleCap() {
		RoutingRuleMapper ruleMapper = mock(RoutingRuleMapper.class);
		RoutingLogMapper logMapper = mock(RoutingLogMapper.class);
		RoutingRuleParityService service = new RoutingRuleParityService(ruleMapper, logMapper);
		when(ruleMapper.selectCount(any())).thenReturn(32L);

		RoutingRule rule = new RoutingRule();
		rule.setName("Route #33");
		rule.setActionType("GATEWAY");
		rule.setTargetGatewayId("gw-1");
		rule.setTargetGatewayName("OneZero");
		rule.setPriceMode("MARKET_PRICE");
		assertThrows(ServiceException.class, () -> service.save(rule));

		// Updating an existing rule when 32 exist is allowed
		RoutingRuleEntity existing = new RoutingRuleEntity();
		existing.setId(6001L);
		existing.setTenantId("000000");
		existing.setIsDeleted(0);
		when(ruleMapper.selectOne(any())).thenReturn(existing);
		when(ruleMapper.updateById(any(RoutingRuleEntity.class))).thenReturn(1);
		rule.setId("6001");
		RoutingRule updated = service.save(rule);
		assertEquals("6001", updated.getId());
	}

	// ---- WS-16: Automation nested AND/OR validation & SSRF Webhook validation ----

	@Test
	void automationValidatesNestedConditionTreeAndBlocksSsrfWebhookUrls() {
		ConditionNode leaf = new ConditionNode();
		leaf.setKind("LEAF");
		leaf.setField("marginLevel");
		leaf.setOperator("LT");
		leaf.setValue("80.50");

		ConditionNode nested = new ConditionNode();
		nested.setKind("GROUP");
		nested.setCombinator("OR");
		nested.setChildren(List.of(leaf));

		ConditionNode root = new ConditionNode();
		root.setKind("GROUP");
		root.setCombinator("AND");
		root.setChildren(List.of(nested));

		AutomationAction webhook = new AutomationAction();
		webhook.setType("WEBHOOK");
		webhook.setMethod("POST");
		webhook.setUrl("https://hooks.example.com/alerts");
		webhook.setTimeoutMs(3000);
		webhook.setRetryCount(2);

		AutomationRule rule = new AutomationRule();
		rule.setName("Margin Watch");
		rule.setTriggerEvent("ACCOUNT_MARGIN_LEVEL");
		rule.setConditionTree(root);
		rule.setActions(List.of(webhook));
		assertDoesNotThrow(() -> AutomationRuleParityService.validateRule(rule));

		// SSRF blocked targets
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateWebhookUrl("http://127.0.0.1:8080/admin", false));
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateWebhookUrl("http://169.254.169.254/latest/meta-data/", false));
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateWebhookUrl("http://10.0.0.5/internal", false));
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateWebhookUrl("http://192.168.1.1/router", false));
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateWebhookUrl("http://localhost:6001/coreApi", false));
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateWebhookUrl("file:///etc/passwd", false));
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateWebhookUrl("http://[::1]/secret", false));

		// Excessive nesting depth (>8) rejected
		ConditionNode deep = leaf;
		for (int i = 0; i < 10; i++) {
			ConditionNode g = new ConditionNode();
			g.setKind("GROUP");
			g.setCombinator("AND");
			g.setChildren(List.of(deep));
			deep = g;
		}
		ConditionNode finalDeep = deep;
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateConditionTree(finalDeep, 0));

		// Non-numeric value with numeric operator rejected
		ConditionNode badLeaf = new ConditionNode();
		badLeaf.setKind("LEAF");
		badLeaf.setField("balance");
		badLeaf.setOperator("GT");
		badLeaf.setValue("not-a-number");
		ConditionNode badRoot = new ConditionNode();
		badRoot.setKind("GROUP");
		badRoot.setCombinator("AND");
		badRoot.setChildren(List.of(badLeaf));
		assertThrows(ServiceException.class, () -> AutomationRuleParityService.validateConditionTree(badRoot, 0));
	}

	// ---- WS-14: Holding Fee BigDecimal calculation & CSV import ----

	@Test
	void holdingFeeBigDecimalCalcRefundAndCsvParse() {
		BigDecimal fee = HoldingFeeRuleParityService.calculateHoldingFee(
			new BigDecimal("12.345"), new BigDecimal("2.5"), new BigDecimal("3"), 2);
		assertEquals(new BigDecimal("92.59"), fee);

		HoldingFeeRuleParityService service = new HoldingFeeRuleParityService(
			mock(HoldingFeeRuleMapper.class), mock(HoldingFeeChargeMapper.class));
		HoldingFeeChargeEntry c1 = new HoldingFeeChargeEntry();
		c1.setAmount("-12.35");
		c1.setCurrency("USD");
		HoldingFeeChargeEntry c2 = new HoldingFeeChargeEntry();
		c2.setAmount("-7.65");
		c2.setCurrency("USD");
		HoldingFeeRefundPreview preview = service.buildRefundPreview("ORD-100", List.of(c1, c2));
		assertEquals("-20.00", preview.getTotalCharged());
		assertEquals("20.00", preview.getRefundAmount());
		assertEquals("Balance:Charge", preview.getBalanceOrderType());

		List<HoldingFeeSymbolItem> parsed = HoldingFeeRuleParityService.parseCsvSymbols("symbol,buyFee,sellFee\nEURUSD,-1.25,0.50\nXAUUSD,-3.75,-2.00\n");
		assertEquals(2, parsed.size());
		assertEquals("EURUSD", parsed.get(0).getSymbol());
		assertEquals("-1.25", parsed.get(0).getBuyFee());
	}

	// ---- WS-12: Open Account URL > Native priority & Hot Symbol Guest Default ----

	@Test
	void openAccountUrlTakesPriorityOverNativeAndGuestDefaultsToFreeQuote() {
		OpenAccountSettingMapper settingMapper = mock(OpenAccountSettingMapper.class);
		OpenAccountTypeMapper typeMapper = mock(OpenAccountTypeMapper.class);
		OpenAccountSettingParityService openSvc = new OpenAccountSettingParityService(settingMapper, typeMapper);

		CompanyUrlsConfig urls = new CompanyUrlsConfig();
		urls.setRealOpenUrl("https://portal.example.com/open-real");
		OpenAccountSettingEntity settingEntity = new OpenAccountSettingEntity();
		settingEntity.setTenantId("000000");
		settingEntity.setCompanyUrlsJson(ParityJsonSupport.toJson(urls));
		when(settingMapper.selectOne(any())).thenReturn(settingEntity);
		when(typeMapper.selectList(any())).thenReturn(List.of());

		OpenAccountEntryResolution realRes = openSvc.resolveOpeningEntry("REAL");
		assertEquals("EXTERNAL_URL", realRes.getMode());
		assertEquals("https://portal.example.com/open-real", realRes.getExternalUrl());

		OpenAccountEntryResolution demoRes = openSvc.resolveOpeningEntry("DEMO");
		assertEquals("NATIVE", demoRes.getMode());

		HotSymbolParityService hotSvc = new HotSymbolParityService(
			mock(HotSymbolMapper.class), mock(GuestQuoteConfigMapper.class));
		GuestQuoteConfig guest = hotSvc.getGuestConfig();
		assertEquals("Real/FREE_QUOTE", guest.getAccountGroupPath());
	}

	private LeverageRuleSet buildValidLeverageRuleSet(String name, int tierCount) {
		List<LeverageTier> tiers = new ArrayList<>();
		for (int i = 1; i <= tierCount; i++) {
			LeverageTier t = new LeverageTier();
			t.setId("t-" + i);
			t.setTo(i == tierCount ? "INFINITY" : String.valueOf(i * 50));
			t.setInitialMarginRate(String.valueOf(i));
			t.setMaintenanceMarginRate("0.5");
			tiers.add(t);
		}
		LeverageSymbolRule symRule = new LeverageSymbolRule();
		symRule.setId("sr-1");
		symRule.setName("Majors");
		symRule.setSymbolExpression("EURUSD,GBPUSD");
		symRule.setScope("volume");
		symRule.setTiers(tiers);

		LeverageRuleSet rs = new LeverageRuleSet();
		rs.setName(name);
		rs.setRules(List.of(symRule));
		return rs;
	}
}
