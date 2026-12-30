package org.springblade.common.apikey;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ApiKeyRoutePolicyTest {

	private static final ObjectMapper MAPPER = new ObjectMapper();

	@Test
	void redisKeysAndSpecSerializationContract() throws Exception {
		assertEquals("blade:apikey:hash:abc", ApiKeyRedisKeys.redisKey("abc"));
		assertTrue(ApiKeyRedisKeys.isApiKeyToken("lex_mk_secret123456"));
		assertTrue(ApiKeyRedisKeys.isApiKeyToken("lex_tk_secret123456"));
		assertFalse(ApiKeyRedisKeys.isApiKeyToken("lex_mk_"));
		assertFalse(ApiKeyRedisKeys.isApiKeyToken("eyJhbGciOiJIUzI1NiJ9.payload.sig"));
		assertEquals(64, ApiKeyRedisKeys.sha256Hex("lex_mk_test_value").length());
		assertEquals(8, ApiKeyRedisKeys.INTERNAL_HEADERS.size());
		assertTrue(ApiKeyRedisKeys.maskToken("lex_mk_1234567890abcdef").contains("****"));

		ApiKeyAuthSpec spec = fullManagerSpec();
		String json = MAPPER.writeValueAsString(spec);
		assertFalse(json.contains("secretHash"));
		assertFalse(json.contains("apiKeySecret"));
		ApiKeyAuthSpec decoded = MAPPER.readValue(json, ApiKeyAuthSpec.class);
		assertEquals("1001", decoded.getKeyId());
		assertEquals("000000", decoded.getTenantId());
		assertTrue(decoded.isEnabled());
		assertTrue(decoded.isManager());
	}

	@Test
	void alwaysDeniesDisabledKeyAndSelfPrivilegeEscalationAndInternalPaths() {
		ApiKeyAuthSpec disabled = fullManagerSpec();
		disabled.setStatus("DISABLED");
		var disabledDecision = ApiKeyRoutePolicy.evaluate(disabled, "GET", "/agent/v1/whoami", Map.of());
		assertFalse(disabledDecision.allowed());
		assertEquals(403, disabledDecision.httpStatus());
		assertTrue(disabledDecision.reason().contains("权限不足"));

		ApiKeyAuthSpec active = fullManagerSpec();
		for (String forbidden : List.of(
			"/manager-api-key/list",
			"/blade-system/manager-api-key/create",
			"/api/blade-system/manager-api-key/rotate",
			"/internal/manager-api-key/resolve",
			"/blade-system/internal/manager-api-key/resolve",
			"/trade-crm/crmApi/client/../../manager-api-key/list",
			"/unknown/unmapped/endpoint"
		)) {
			var decision = ApiKeyRoutePolicy.evaluate(active, "GET", forbidden, Map.of());
			assertFalse(decision.allowed(), "Expected deny for " + forbidden);
			assertEquals(403, decision.httpStatus());
			assertTrue(decision.reason().contains("权限不足"));
		}
	}

	@Test
	void allowsWhoamiForAnyEnabledKeyAfterIpCheck() {
		ApiKeyAuthSpec minimal = ApiKeyAuthSpec.builder()
			.keyId("2001")
			.tenantId("000000")
			.name("Minimal")
			.keyType("MANAGER")
			.status("ENABLED")
			.actionPermissions(Map.of())
			.ipWhitelist(List.of("203.0.113.0/24"))
			.build();

		assertTrue(ApiKeyRoutePolicy.evaluate(minimal, "GET", "/agent/v1/whoami", Map.of(), "203.0.113.42").allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(minimal, "POST", "/agent/v1/whoami", Map.of(), "203.0.113.42").allowed());
		var badIp = ApiKeyRoutePolicy.evaluate(minimal, "GET", "/agent/v1/whoami", Map.of(), "198.51.100.1");
		assertFalse(badIp.allowed());
		assertEquals(403, badIp.httpStatus());
	}

	@Test
	void mapsAllEighteenModulesWithAndWithoutGatewayPrefixes() {
		Map<String, String> samples = new LinkedHashMap<>();
		samples.put("/trade-crm/crmApi/client/list", "customer");
		samples.put("/crmApi/kycAuth/detail", "customer");
		samples.put("/trade-core/coreApi/account/list", "account");
		samples.put("/trade-core/coreApi/accountGroup/list", "accountGroup");
		samples.put("/trade-core/coreApi/symbols/list", "symbol");
		samples.put("/trade-core/coreApi/symbolGroup/list", "symbolGroup");
		samples.put("/trade-core/coreApi/openAccountSetting/accountTypes", "openAccountSetting");
		samples.put("/trade-core/coreApi/orders/orderPage", "order");
		samples.put("/trade-market/marketApi/price/list", "realtimeQuote");
		samples.put("/trade-market/marketApi/kline/symbol/newTicker/EURUSD", "realtimeQuote");
		samples.put("/trade-market/marketApi/kline/list", "historyQuote");
		samples.put("/trade-market/marketApi/price/symbol", "historyQuote");
		samples.put("/trade-core/coreApi/corporate-action/list", "corporateAction");
		samples.put("/trade-payment/paymentApi/report/funding/summary", "funding");
		samples.put("/trade-core/coreApi/systemSet/detail", "timeSetting");
		samples.put("/trade-core/coreApi/holiday/list", "holiday");
		samples.put("/trade-core/coreApi/leverageRule/list", "leverage");
		samples.put("/trade-core/coreApi/holdingFeeRule/list", "leverage");
		samples.put("/trade-market/marketApi/gateway/list", "gateway");
		samples.put("/trade-core/coreApi/routing/list", "routing");
		samples.put("/trade-core/coreApi/automation/list", "automation");
		samples.put("/blade-system/firewall/list", "security");

		for (Map.Entry<String, String> entry : samples.entrySet()) {
			assertEquals(entry.getValue(), ApiKeyRoutePolicy.resolveModule(entry.getKey()), "Path: " + entry.getKey());
		}
		assertEquals(18, ApiKeyRoutePolicy.READ_WRITE_MODULES.size() + ApiKeyRoutePolicy.READ_ONLY_MODULES.size());
	}

	@Test
	void enforcesManagerViewEditReadOnlyAndAllowTradeRequest() {
		ApiKeyAuthSpec spec = fullManagerSpec();
		spec.setActionPermissions(Map.of(
			"customer", List.of("VIEW"),
			"order", List.of("VIEW", "EDIT"),
			"funding", List.of("VIEW", "EDIT") // tampered EDIT on read-only module must still be denied
		));
		spec.setAllowTradeRequest(false);

		// VIEW-only allows GET, blocks POST
		assertTrue(ApiKeyRoutePolicy.evaluate(spec, "GET", "/trade-crm/crmApi/client/list", Map.of()).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(spec, "POST", "/trade-crm/crmApi/client/update", Map.of()).allowed());

		// Read-only module allows GET, blocks POST even if tampered
		assertTrue(ApiKeyRoutePolicy.evaluate(spec, "GET", "/trade-payment/paymentApi/deposit/list", Map.of()).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(spec, "POST", "/trade-payment/paymentApi/deposit/approve", Map.of()).allowed());

		// Order write requires allowTradeRequest == true
		assertTrue(ApiKeyRoutePolicy.evaluate(spec, "GET", "/trade-core/coreApi/orders/orderPage", Map.of()).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(spec, "POST", "/trade-core/coreApi/orders/createOrder", Map.of()).allowed());

		spec.setAllowTradeRequest(true);
		assertTrue(ApiKeyRoutePolicy.evaluate(spec, "POST", "/trade-core/coreApi/orders/createOrder", Map.of()).allowed());
	}

	@Test
	void enforcesTradingKeyPermissionsInstructionsOrderTypesCreateAccountAndAdminDeny() {
		ApiKeyAuthSpec trading = ApiKeyAuthSpec.builder()
			.keyId("3001")
			.tenantId("000000")
			.name("AlgoBot")
			.keyType("TRADING")
			.status("ENABLED")
			.allowTradeRequest(true)
			.allowCreateAccount(false)
			.defaultAccountGroup("Demo/Quotes")
			.accountGroupScope("Real/*")
			.allowedAccountIds(List.of("10001", "10002"))
			.excludedAccountIds(List.of("99999"))
			.tradeInstructions(List.of("OPEN", "MODIFY"))
			.orderTypes(List.of("BUY", "SELL"))
			.build();

		// Allowed reads: quotes, symbols, orders, account balance
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-market/marketApi/price/latest", Map.of()).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-market/marketApi/kline/history", Map.of()).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/symbols/list", Map.of()).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/orders/orderPage", Map.of("accountId", "10001")).allowed());

		// Denied admin/config reads & writes
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-crm/crmApi/client/list", Map.of()).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/blade-system/firewall/list", Map.of()).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-payment/paymentApi/deposit/list", Map.of()).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/symbols/save", Map.of()).allowed());

		// Order writes with matching instruction & orderType
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of("accountId", "10001", "instruction", "OPEN", "orderType", "BUY")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of("accountId", "10001", "instruction", "CLOSE", "orderType", "BUY")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of("accountId", "10001", "instruction", "OPEN", "orderType", "BUYLIMIT")).allowed());
		// Inferred path check: orderCancel requires CANCEL_PENDING or CLOSE (neither granted)
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/orders/orderCancel",
			Map.of("accountId", "10001")).allowed());
		// Inferred path check: orderEdit requires MODIFY (granted)
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/orders/orderEdit",
			Map.of("accountId", "10001")).allowed());

		// Account creation gated by allowCreateAccount
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/account/save", Map.of()).allowed());
		trading.setAllowCreateAccount(true);
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/account/save", Map.of()).allowed());

		// Account ID scope enforcement (query accountId, account detail/list id/ids, and path id)
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/orders/orderPage", Map.of("accountId", "99999")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/orders/orderPage", Map.of("accountId", "20000")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/account/detail", Map.of("id", "99999")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/account/list", Map.of("id", "20000")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/account/list", Map.of("ids", "10001,20000")).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/account/detail", Map.of("id", "10001")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/account/20000", Map.of()).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "GET", "/trade-core/coreApi/account/10002", Map.of()).allowed());
	}

	@Test
	void enforcesManagerExcludedAndRestrictSpecificAccountScope() {
		ApiKeyAuthSpec manager = fullManagerSpec();
		manager.setExcludedAccountIds(List.of("777"));
		manager.setAllowedAccountIds(List.of("100", "101"));
		manager.setRestrictSpecificAccounts(false);

		// Excluded always denied
		assertFalse(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/coreApi/orders/orderPage", Map.of("accountId", "777")).allowed());
		// Non-restricted Manager allows non-excluded accountId even outside allowedAccountIds
		assertTrue(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/coreApi/orders/orderPage", Map.of("accountId", "888")).allowed());

		// When restrictSpecificAccounts is enabled, only allowedAccountIds are permitted (including ?id= on account endpoints)
		manager.setRestrictSpecificAccounts(true);
		assertFalse(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/coreApi/orders/orderPage", Map.of("accountId", "888")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/coreApi/account/detail", Map.of("id", "888")).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/coreApi/account/detail", Map.of("id", "777")).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/coreApi/account/detail", Map.of("id", "100")).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/coreApi/accountGroup/detail", Map.of("id", "888")).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/coreApi/orders/orderPage", Map.of("accountId", "100")).allowed());
	}

	@Test
	void blocksTradingKeysFromRawAdminCrudRoutes() {
		ApiKeyAuthSpec trading = ApiKeyAuthSpec.builder()
			.keyId("3002")
			.tenantId("000000")
			.name("FullTrading")
			.keyType("TRADING")
			.status("ENABLED")
			.allowTradeRequest(true)
			.allowCreateAccount(true)
			.defaultAccountGroup("Demo/Standard")
			.allowedAccountIds(List.of("10001"))
			.tradeInstructions(List.of("OPEN", "CLOSE", "CLOSE_BY", "CLOSE_PARTIAL", "PENDING", "CANCEL_PENDING", "MODIFY"))
			.orderTypes(List.of("BUY", "SELL", "BUYLIMIT", "SELLLIMIT", "BUYSTOP", "SELLSTOP"))
			.build();

		for (String adminCrudPath : List.of(
			"/trade-core/trade/orders/save",
			"/trade-core/trade/orders/update",
			"/trade-core/trade/orders/submit",
			"/trade-core/trade/orders/remove",
			"/trade-core/trade/bagOrder/save",
			"/trade-core/trade/bagOrder/update",
			"/trade-core/trade/bagOrder/submit",
			"/trade-core/trade/bagOrder/remove",
			"/trade-core/trade/account/save",
			"/trade-core/trade/account/submit",
			"/trade-core/trade/account/update",
			"/trade-core/trade/account/remove",
			"/trade-core/coreApi/orders/unknownAction"
		)) {
			var decision = ApiKeyRoutePolicy.evaluate(trading, "POST", adminCrudPath, Map.of("accountId", "10001"), null, null, null);
			assertFalse(decision.allowed(), "Trading key must be denied POST " + adminCrudPath);
			assertEquals(403, decision.httpStatus());
		}

		for (String adminReadPath : List.of(
			"/trade-core/trade/orders/list",
			"/trade-core/trade/bagOrder/list",
			"/trade-core/trade/account/list",
			"/trade-core/trade/moneyRecords/list",
			"/trade-core/trade/tradeRecords/list",
			"/trade-core/trade/symbols/list",
			"/trade-core/trade/symbolGroup/list"
		)) {
			var decision = ApiKeyRoutePolicy.evaluate(trading, "GET", adminReadPath, Map.of("accountId", "10001"), null, null, null);
			assertFalse(decision.allowed(), "Trading key must be denied GET " + adminReadPath);
			assertEquals(403, decision.httpStatus());
		}

		// Business-validated /coreApi/account/save remains allowed when allowCreateAccount=true
		assertTrue(ApiKeyRoutePolicy.evaluate(trading, "POST", "/trade-core/coreApi/account/save", Map.of(), null, Map.of("clientId", "1"), null).allowed());
	}

	@Test
	void enforcesBodyAccountScopeAndOrderTypesAndInstructions() {
		ApiKeyAuthSpec trading = ApiKeyAuthSpec.builder()
			.keyId("3003")
			.tenantId("000000")
			.name("ScopedTrading")
			.keyType("TRADING")
			.status("ENABLED")
			.allowTradeRequest(true)
			.allowCreateAccount(false)
			.defaultAccountGroup("Demo/Standard")
			.allowedAccountIds(List.of("10001"))
			.excludedAccountIds(List.of("99999"))
			.tradeInstructions(List.of("OPEN"))
			.orderTypes(List.of("BUY"))
			.build();

		assertTrue(ApiKeyRoutePolicy.requiresBodyInspection("POST", "/trade-core/coreApi/orders/createOrder"));
		assertTrue(ApiKeyRoutePolicy.requiresBodyInspection("POST", "/trade-core/coreApi/account/recharge"));
		assertFalse(ApiKeyRoutePolicy.requiresBodyInspection("GET", "/trade-core/coreApi/orders/orderPage"));

		// Allowed market BUY order in JSON body
		assertTrue(ApiKeyRoutePolicy.evaluate(
			trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "MARKET_ORDER", "buySell", "BUY"),
			null
		).allowed());

		// Disallowed accountId in JSON body (even when query param carries allowed accountId)
		assertFalse(ApiKeyRoutePolicy.evaluate(
			trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of("accountId", "10001"), Map.of(),
			Map.of("tradeAccountId", "99999", "type", "MARKET_ORDER", "buySell", "BUY"),
			null
		).allowed());

		// Missing accountId on restricted createOrder must fail closed
		assertFalse(ApiKeyRoutePolicy.evaluate(
			trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("type", "MARKET_ORDER", "buySell", "BUY"),
			null
		).allowed());

		// Disallowed direction SELL -> orderType SELL rejected
		assertFalse(ApiKeyRoutePolicy.evaluate(
			trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "MARKET_ORDER", "buySell", "SELL"),
			null
		).allowed());

		// Disallowed pending order type LIMIT_BUY_ORDER rejected (both PENDING instruction and BUYLIMIT type)
		assertFalse(ApiKeyRoutePolicy.evaluate(
			trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "LIMIT_BUY_ORDER", "buySell", "BUY"),
			null
		).allowed());

		// Close order via executeOrderId requires CLOSE/CLOSE_PARTIAL instruction
		assertFalse(ApiKeyRoutePolicy.evaluate(
			trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "executeOrderId", "55555", "type", "MARKET_ORDER", "buySell", "BUY"),
			null
		).allowed());

		// Unknown OrderType fails closed
		assertFalse(ApiKeyRoutePolicy.evaluate(
			trading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "MYSTERY_ORDER", "buySell", "BUY"),
			null
		).allowed());

		// Manager account recharge/transfer body scope enforcement
		ApiKeyAuthSpec manager = fullManagerSpec();
		manager.setRestrictSpecificAccounts(true);
		manager.setAllowedAccountIds(List.of("100"));
		manager.setExcludedAccountIds(List.of("777"));

		assertFalse(ApiKeyRoutePolicy.evaluate(
			manager, "POST", "/trade-core/coreApi/account/recharge",
			Map.of(), Map.of(), Map.of("accountId", "777"), null
		).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(
			manager, "POST", "/trade-core/coreApi/account/transfer",
			Map.of(), Map.of(), Map.of("fromAccountId", "100", "toAccountId", "888"), null
		).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(
			manager, "POST", "/trade-core/coreApi/account/recharge",
			Map.of(), Map.of(), Map.of("accountId", "100"), null
		).allowed());
	}

	@Test
	void normalizesTradeDirectionCodesAndRejectsMatrixPathBypasses() {
		// TradeDirection: BUY="10", SELL="20"; also support 0=BUY, 1=SELL
		assertEquals("BUY", ApiKeyRoutePolicy.normalizeOrderType("MARKET_ORDER", "BUY"));
		assertEquals("BUY", ApiKeyRoutePolicy.normalizeOrderType("MARKET_ORDER", "10"));
		assertEquals("BUY", ApiKeyRoutePolicy.normalizeOrderType("MARKET_ORDER", "0"));
		assertEquals("SELL", ApiKeyRoutePolicy.normalizeOrderType("MARKET_ORDER", "SELL"));
		assertEquals("SELL", ApiKeyRoutePolicy.normalizeOrderType("MARKET_ORDER", "20"));
		assertEquals("SELL", ApiKeyRoutePolicy.normalizeOrderType("MARKET_ORDER", "1"));
		assertEquals("BUY", ApiKeyRoutePolicy.normalizeOrderType("10", "10"));
		assertEquals("SELL", ApiKeyRoutePolicy.normalizeOrderType("10", "20"));
		assertNull(ApiKeyRoutePolicy.normalizeOrderType("MARKET_ORDER", "2"));
		assertNull(ApiKeyRoutePolicy.normalizeOrderType("MARKET_ORDER", "99"));

		ApiKeyAuthSpec buyOnlyTrading = ApiKeyAuthSpec.builder()
			.keyId("3004")
			.tenantId("000000")
			.name("BuyOnlyTrading")
			.keyType("TRADING")
			.status("ENABLED")
			.allowTradeRequest(true)
			.allowedAccountIds(List.of("10001"))
			.tradeInstructions(List.of("OPEN"))
			.orderTypes(List.of("BUY"))
			.build();

		// buySell=10 and buySell=0 are BUY -> allowed
		assertTrue(ApiKeyRoutePolicy.evaluate(
			buyOnlyTrading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "10", "buySell", "10"),
			null
		).allowed());
		assertTrue(ApiKeyRoutePolicy.evaluate(
			buyOnlyTrading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "MARKET_ORDER", "buySell", "0"),
			null
		).allowed());

		// buySell=1 and buySell=20 are SELL -> blocked by BUY-only Trading key
		assertFalse(ApiKeyRoutePolicy.evaluate(
			buyOnlyTrading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "MARKET_ORDER", "buySell", "1"),
			null
		).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(
			buyOnlyTrading, "POST", "/trade-core/coreApi/orders/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "10", "buySell", "20"),
			null
		).allowed());

		// Matrix parameter bypass attempts on forbidden system/internal paths and traversal segments
		ApiKeyAuthSpec manager = fullManagerSpec();
		assertFalse(ApiKeyRoutePolicy.evaluate(manager, "GET", "/blade-system/manager-api-key;a=1/list", Map.of(), null, null).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/internal;x=1/secret", Map.of(), null, null).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/..;a=1/coreApi/orders/orderPage", Map.of(), null, null).allowed());
		assertFalse(ApiKeyRoutePolicy.evaluate(manager, "GET", "/trade-core/.;a=1/coreApi/orders/orderPage", Map.of(), null, null).allowed());

		// Matrix params on createOrder must still trigger body inspection and policy enforcement
		assertTrue(ApiKeyRoutePolicy.requiresBodyInspection("POST", "/trade-core/coreApi/orders;x=1/createOrder"));
		assertFalse(ApiKeyRoutePolicy.evaluate(
			buyOnlyTrading, "POST", "/trade-core/coreApi/orders;x=1/createOrder",
			Map.of(), Map.of(),
			Map.of("tradeAccountId", "10001", "type", "MARKET_ORDER", "buySell", "20"),
			null
		).allowed());
	}

	private static ApiKeyAuthSpec fullManagerSpec() {
		Map<String, List<String>> perms = new LinkedHashMap<>();
		for (String mod : ApiKeyRoutePolicy.READ_WRITE_MODULES) {
			perms.put(mod, List.of("VIEW", "EDIT"));
		}
		for (String mod : ApiKeyRoutePolicy.READ_ONLY_MODULES) {
			perms.put(mod, List.of("VIEW"));
		}
		return ApiKeyAuthSpec.builder()
			.keyId("1001")
			.tenantId("000000")
			.name("FullManager")
			.keyType("MANAGER")
			.status("ENABLED")
			.allowTradeRequest(true)
			.accountGroupScope("*")
			.symbolGroupScope("*")
			.actionPermissions(perms)
			.ipWhitelist(List.of())
			.build();
	}
}
