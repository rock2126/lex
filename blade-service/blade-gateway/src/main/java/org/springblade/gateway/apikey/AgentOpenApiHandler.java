package org.springblade.gateway.apikey;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.server.RequestPredicates;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Serves the public read-only OpenAPI 3.1.0 schema at {@code GET /agent/v1/openapi.json}
 * tailored for ChatGPT Custom GPT Actions and AI Agent integrations.
 */
@Configuration(proxyBeanMethods = false)
public class AgentOpenApiHandler {

	public static final String OPENAPI_PATH = "/agent/v1/openapi.json";
	public static final String WHOAMI_PATH = "/agent/v1/whoami";
	private static final String OPENAPI_VERSION = "3.1.0";
	private static final Pattern SAFE_HOST_PATTERN = Pattern.compile("^[A-Za-z0-9._:\\-\\[\\]]{1,255}$");
	private static final Pattern SAFE_PREFIX_PATTERN = Pattern.compile("^/[A-Za-z0-9/_\\-]{0,120}$");

	@Bean
	public RouterFunction<ServerResponse> agentOpenApiRouterFunction() {
		return RouterFunctions.route(RequestPredicates.GET(OPENAPI_PATH), this::handleOpenApi);
	}

	public Mono<ServerResponse> handleOpenApi(ServerRequest request) {
		String serverUrl = resolveServerUrl(request);
		Map<String, Object> spec = buildOpenApiDocument(serverUrl);
		return ServerResponse.ok()
			.contentType(MediaType.APPLICATION_JSON)
			.cacheControl(CacheControl.noCache())
			.bodyValue(spec);
	}

	public String resolveServerUrl(ServerRequest request) {
		HttpHeaders headers = request.headers().asHttpHeaders();
		URI uri = request.uri();

		String proto = firstCommaToken(headers.getFirst("X-Forwarded-Proto"));
		if (StringUtils.hasText(proto)) {
			proto = proto.toLowerCase(Locale.ROOT);
			if (!"https".equals(proto) && !"http".equals(proto)) {
				proto = null;
			}
		}
		if (!StringUtils.hasText(proto)) {
			String uriScheme = uri != null ? uri.getScheme() : null;
			proto = ("http".equalsIgnoreCase(uriScheme) || "https".equalsIgnoreCase(uriScheme))
				? uriScheme.toLowerCase(Locale.ROOT)
				: "https";
		}

		String host = firstCommaToken(headers.getFirst("X-Forwarded-Host"));
		if (!isValidHost(host)) {
			host = firstCommaToken(headers.getFirst(HttpHeaders.HOST));
		}
		if (!isValidHost(host) && uri != null && StringUtils.hasText(uri.getAuthority())) {
			host = uri.getAuthority();
		}
		if (!isValidHost(host)) {
			host = "localhost:8000";
		}

		String prefix = firstCommaToken(headers.getFirst("X-Forwarded-Prefix"));
		if (!StringUtils.hasText(prefix)) {
			prefix = request.queryParam("basePath").orElse("");
		}
		String normalizedPrefix = normalizePrefix(prefix);
		return proto + "://" + host + normalizedPrefix;
	}

	private static String firstCommaToken(String raw) {
		if (!StringUtils.hasText(raw)) {
			return null;
		}
		int idx = raw.indexOf(',');
		return (idx >= 0 ? raw.substring(0, idx) : raw).trim();
	}

	private static boolean isValidHost(String host) {
		return StringUtils.hasText(host) && SAFE_HOST_PATTERN.matcher(host).matches();
	}

	private static String normalizePrefix(String prefix) {
		if (!StringUtils.hasText(prefix)) {
			return "";
		}
		String trimmed = prefix.trim();
		if (!trimmed.startsWith("/")) {
			trimmed = "/" + trimmed;
		}
		while (trimmed.endsWith("/") && trimmed.length() > 1) {
			trimmed = trimmed.substring(0, trimmed.length() - 1);
		}
		if ("/".equals(trimmed) || !SAFE_PREFIX_PATTERN.matcher(trimmed).matches()) {
			return "";
		}
		return trimmed;
	}

	public Map<String, Object> buildOpenApiDocument(String serverUrl) {
		Map<String, Object> root = new LinkedHashMap<>();
		root.put("openapi", OPENAPI_VERSION);

		Map<String, Object> info = new LinkedHashMap<>();
		info.put("title", "LEX Trading & CRM Agent API");
		info.put("version", "1.0.0");
		info.put("description",
			"Scoped REST API for ChatGPT Custom GPT Actions and AI Agents on the LEX platform. "
				+ "Authenticate with a Manager API Key (lex_mk_*) or Trading API Key (lex_tk_*) via "
				+ "Authorization: Bearer <key> or X-API-Key: <key>. Call GET /agent/v1/whoami first "
				+ "to inspect active scopes, permissions, and trade capabilities.");
		root.put("info", info);

		List<Map<String, Object>> servers = new ArrayList<>();
		servers.add(orderedMap("url", serverUrl, "description", "LEX API Gateway"));
		root.put("servers", servers);

		root.put("security", List.of(
			Map.of("BearerAuth", List.of()),
			Map.of("ApiKeyHeader", List.of())
		));

		root.put("paths", buildPaths());
		root.put("components", buildComponents());
		return root;
	}

	private Map<String, Object> buildPaths() {
		Map<String, Object> paths = new LinkedHashMap<>();

		// 1. Agent Identity & Permissions Self-Check
		paths.put(WHOAMI_PATH, orderedMap(
			"get", operation(
				"getApiKeyWhoami",
				"Inspect current API Key identity, status, scopes, and granted permissions",
				"Returns the authenticated Manager or Trading API Key profile without exposing any secret material. Always call this first to understand allowed modules, account scopes, and trading capabilities.",
				List.of("Agent"),
				false,
				List.of(),
				null,
				ref("#/components/schemas/WhoamiEnvelope")
			)
		));

		// 2-4. Customers (Manager: customer:VIEW)
		paths.put("/trade-crm/crmApi/client/list", orderedMap(
			"get", operation(
				"listCustomers",
				"List CRM customers (paginated)",
				"Requires Manager API Key with customer:VIEW permission.",
				List.of("Customers"),
				false,
				List.of(
					queryParam("current", "integer", false, "Page number (1-based)", 1),
					queryParam("size", "integer", false, "Page size (1-100)", 20),
					queryParam("name", "string", false, "Filter by customer name", null),
					queryParam("email", "string", false, "Filter by email", null),
					queryParam("phone", "string", false, "Filter by phone", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-crm/crmApi/client/detail", orderedMap(
			"get", operation(
				"getCustomerDetail",
				"Get CRM customer detail by ID",
				"Requires Manager API Key with customer:VIEW permission.",
				List.of("Customers"),
				false,
				List.of(queryParam("id", "string", true, "Customer ID", null)),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-crm/crmApi/client/insights", orderedMap(
			"get", operation(
				"getCustomerInsights",
				"Get customer distribution and daily growth insights",
				"Requires Manager API Key with customer:VIEW permission.",
				List.of("Customers"),
				false,
				List.of(
					queryParam("start", "string", true, "Start date (YYYY-MM-DD)", null),
					queryParam("end", "string", true, "End date (YYYY-MM-DD)", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		// 5-7. Trade Accounts & Account Groups
		paths.put("/trade-core/coreApi/account/list", orderedMap(
			"get", operation(
				"listTradeAccounts",
				"List trading accounts (paginated)",
				"Requires Manager API Key with account:VIEW permission.",
				List.of("Accounts"),
				false,
				List.of(
					queryParam("current", "integer", false, "Page number (1-based)", 1),
					queryParam("size", "integer", false, "Page size (1-100)", 20),
					queryParam("id", "string", false, "Filter by trade account ID", null),
					queryParam("clientId", "string", false, "Filter by customer ID", null),
					queryParam("accountGroupId", "string", false, "Filter by account group ID", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/account/detail", orderedMap(
			"get", operation(
				"getTradeAccountDetail",
				"Get trading account detail by account ID",
				"Requires Manager API Key with account:VIEW permission and account ID within scope.",
				List.of("Accounts"),
				false,
				List.of(queryParam("id", "string", true, "Trade account ID", null)),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/accountGroup/list", orderedMap(
			"get", operation(
				"listAccountGroups",
				"List trading account groups (paginated)",
				"Requires Manager API Key with accountGroup:VIEW permission.",
				List.of("Accounts"),
				false,
				List.of(
					queryParam("current", "integer", false, "Page number (1-based)", 1),
					queryParam("size", "integer", false, "Page size (1-100)", 20),
					queryParam("groupName", "string", false, "Filter by group name", null),
					queryParam("isSimulate", "boolean", false, "Filter demo (true) vs live (false) groups", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		// 8-14. Positions, Pending Orders, History & Order Execution
		paths.put("/trade-core/coreApi/orders/bgaOrderPage", orderedMap(
			"get", operation(
				"listPositions",
				"List open trading positions (paginated)",
				"Accessible to Manager keys (order:VIEW) and Trading keys within allowed account scope.",
				List.of("Orders"),
				false,
				List.of(
					queryParam("current", "integer", false, "Page number (1-based)", 1),
					queryParam("size", "integer", false, "Page size (1-100)", 20),
					queryParam("tradeAccountId", "string", false, "Trade account ID", null),
					queryParam("symbol", "string", false, "Trading symbol (e.g. EURUSD, XAUUSD)", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/orders/orderPage", orderedMap(
			"get", operation(
				"listPendingOrders",
				"List entrust / pending orders (paginated)",
				"Accessible to Manager keys (order:VIEW) and Trading keys within allowed account scope.",
				List.of("Orders"),
				false,
				List.of(
					queryParam("current", "integer", false, "Page number (1-based)", 1),
					queryParam("size", "integer", false, "Page size (1-100)", 20),
					queryParam("tradeAccountId", "string", false, "Trade account ID", null),
					queryParam("symbol", "string", false, "Trading symbol", null),
					queryParam("status", "string", false, "Comma-separated order statuses", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/orders/tradeRecordsPage", orderedMap(
			"get", operation(
				"listHistoryOrders",
				"List historical trade executions (paginated)",
				"Accessible to Manager keys (order:VIEW) and Trading keys within allowed account scope.",
				List.of("Orders"),
				false,
				List.of(
					queryParam("current", "integer", false, "Page number (1-based)", 1),
					queryParam("size", "integer", false, "Page size (1-100)", 20),
					queryParam("tradeAccountId", "string", false, "Trade account ID", null),
					queryParam("symbol", "string", false, "Trading symbol", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/orders/createOrder", orderedMap(
			"post", operation(
				"createTradeOrder",
				"Place a new market/pending order or close an open position",
				"Executes a trade order. Pass executeOrderId to close an existing open position. Requires allowTradeRequest=true (plus order:EDIT for Manager keys or matching instruction/orderType for Trading keys).",
				List.of("Orders"),
				true,
				List.of(
					queryParam("tradeAccountId", "string", false, "Trade account ID for gateway account-scope check", null),
					queryParam("instruction", "string", false, "Trading instruction (OPEN, CLOSE, CLOSE_PARTIAL, PENDING)", null),
					queryParam("orderType", "string", false, "Trading order type (BUY, SELL, BUYLIMIT, BUYSTOP, SELLLIMIT, SELLSTOP)", null)
				),
				jsonRequestBody(ref("#/components/schemas/CreateOrderRequest"), true),
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/orders/orderCancel", orderedMap(
			"post", operation(
				"cancelPendingOrder",
				"Cancel a pending order by order ID",
				"Requires allowTradeRequest=true (plus order:EDIT for Manager keys or CANCEL_PENDING for Trading keys).",
				List.of("Orders"),
				true,
				List.of(
					queryParam("id", "string", true, "Pending order ID to cancel", null),
					queryParam("tradeAccountId", "string", false, "Trade account ID for scope validation", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/orders/orderEdit", orderedMap(
			"post", operation(
				"modifyPendingOrder",
				"Modify an active pending order",
				"Requires allowTradeRequest=true (plus order:EDIT for Manager keys or MODIFY for Trading keys).",
				List.of("Orders"),
				true,
				List.of(queryParam("tradeAccountId", "string", false, "Trade account ID for scope validation", null)),
				jsonRequestBody(ref("#/components/schemas/ModifyOrderRequest"), true),
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/orders/stopProfitLoss", orderedMap(
			"post", operation(
				"modifyPositionStopProfitLoss",
				"Modify stop-loss and take-profit on an open position",
				"Requires allowTradeRequest=true (plus order:EDIT for Manager keys or MODIFY for Trading keys).",
				List.of("Orders"),
				true,
				List.of(queryParam("tradeAccountId", "string", false, "Trade account ID for scope validation", null)),
				jsonRequestBody(ref("#/components/schemas/StopProfitLossRequest"), true),
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		// 15-19. Symbols & Real-time / Historical Quotes
		paths.put("/trade-core/coreApi/symbols/page", orderedMap(
			"get", operation(
				"listSymbols",
				"List trading symbols (paginated)",
				"Accessible to Manager keys (symbol:VIEW) and Trading keys.",
				List.of("Market"),
				false,
				List.of(
					queryParam("current", "integer", false, "Page number (1-based)", 1),
					queryParam("size", "integer", false, "Page size (1-100)", 50),
					queryParam("symbol", "string", false, "Symbol filter", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/symbols/symbol/detail", orderedMap(
			"get", operation(
				"getSymbolDetail",
				"Get trading symbol specification by symbol code",
				"Accessible to Manager keys (symbol:VIEW) and Trading keys.",
				List.of("Market"),
				false,
				List.of(queryParam("symbol", "string", true, "Symbol code (e.g. EURUSD, XAUUSD)", null)),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-market/marketApi/kline/symbol/newTicker/{symbol}", orderedMap(
			"get", operation(
				"getRealtimeTicker",
				"Get latest real-time ticker (OHLC) for a symbol",
				"Accessible to Manager keys (realtimeQuote:VIEW) and Trading keys.",
				List.of("Market"),
				false,
				List.of(pathParam("symbol", "string", "Symbol code (e.g. EURUSD, BTCUSD)")),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-market/marketApi/kline/symbol/klineList", orderedMap(
			"get", operation(
				"getHistoricalKlines",
				"Get historical OHLC kline bars for a symbol",
				"Accessible to Manager keys (historyQuote:VIEW) and Trading keys.",
				List.of("Market"),
				false,
				List.of(
					queryParam("symbol", "string", true, "Symbol code (e.g. EURUSD)", null),
					queryParam("klineType", "string", true, "Timeframe (e.g. 1min, 5min, 15min, 1hour, 1day)", null),
					queryParam("klineTime", "integer", false, "Cursor timestamp in epoch milliseconds", null),
					queryParam("size", "integer", false, "Number of bars to return", 100)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-market/marketApi/price/symbol", orderedMap(
			"get", operation(
				"getHistoricalTickPrices",
				"Get archived tick prices for a symbol in an hour bucket",
				"Accessible to Manager keys (historyQuote:VIEW) and Trading keys.",
				List.of("Market"),
				false,
				List.of(
					queryParam("symbol", "string", true, "Symbol code", null),
					queryParam("queryTime", "integer", true, "Target epoch timestamp in milliseconds", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		// 20-21. Funding Overview & Ledger (Manager: funding:VIEW)
		paths.put("/trade-payment/paymentApi/report/funding/summary", orderedMap(
			"get", operation(
				"getFundingOverview",
				"Get settled deposit and withdrawal funding overview",
				"Requires Manager API Key with funding:VIEW permission.",
				List.of("Funding"),
				false,
				List.of(
					queryParam("start", "string", true, "Start date (YYYY-MM-DD)", null),
					queryParam("end", "string", true, "End date (YYYY-MM-DD)", null),
					queryParam("period", "string", false, "Aggregation period (DAY, WEEK, MONTH, QUARTER, YEAR)", "DAY"),
					queryParam("currency", "string", false, "Optional settlement currency filter", null)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-payment/paymentApi/report/funding/entries", orderedMap(
			"get", operation(
				"listFundingLedger",
				"List funding ledger entries (paginated)",
				"Requires Manager API Key with funding:VIEW permission.",
				List.of("Funding"),
				false,
				List.of(
					queryParam("start", "string", true, "Start date (YYYY-MM-DD)", null),
					queryParam("end", "string", true, "End date (YYYY-MM-DD)", null),
					queryParam("period", "string", false, "Aggregation period (DAY, WEEK, MONTH, QUARTER, YEAR)", "DAY"),
					queryParam("current", "integer", false, "Page number (1-based)", 1),
					queryParam("size", "integer", false, "Page size (1-100)", 20)
				),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		// 22-26. Platform & Trading Engine Readouts (Manager read-only modules)
		paths.put("/blade-system/firewall/overview", orderedMap(
			"get", operation(
				"getFirewallOverview",
				"Get IP firewall configuration and active rules overview",
				"Requires Manager API Key with security:VIEW permission.",
				List.of("Operations"),
				false,
				List.of(),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-market/marketApi/gateway/list", orderedMap(
			"get", operation(
				"listQuoteGateways",
				"List quote and liquidity gateway instances",
				"Requires Manager API Key with gateway:VIEW permission.",
				List.of("Operations"),
				false,
				List.of(),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/routing/list", orderedMap(
			"get", operation(
				"listRoutingRules",
				"List order execution routing rules",
				"Requires Manager API Key with routing:VIEW permission.",
				List.of("Operations"),
				false,
				List.of(),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/leverageRule/list", orderedMap(
			"get", operation(
				"listLeverageRules",
				"List dynamic leverage rules",
				"Requires Manager API Key with leverage:VIEW permission.",
				List.of("Operations"),
				false,
				List.of(),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		paths.put("/trade-core/coreApi/holdingFeeRule/list", orderedMap(
			"get", operation(
				"listHoldingFeeRules",
				"List overnight swap / holding fee rules",
				"Requires Manager API Key with leverage:VIEW permission.",
				List.of("Operations"),
				false,
				List.of(),
				null,
				ref("#/components/schemas/ApiEnvelope")
			)
		));

		return paths;
	}

	private Map<String, Object> buildComponents() {
		Map<String, Object> securitySchemes = new LinkedHashMap<>();
		securitySchemes.put("BearerAuth", orderedMap(
			"type", "http",
			"scheme", "bearer",
			"bearerFormat", "LEX API Key (lex_mk_* or lex_tk_*)",
			"description", "Send your LEX Manager or Trading API Key in Authorization: Bearer <API_KEY>."
		));
		securitySchemes.put("ApiKeyHeader", orderedMap(
			"type", "apiKey",
			"in", "header",
			"name", "X-API-Key",
			"description", "Send your LEX Manager or Trading API Key in the X-API-Key header."
		));

		Map<String, Object> schemas = new LinkedHashMap<>();
		schemas.put("ApiEnvelope", orderedMap(
			"type", "object",
			"properties", orderedMap(
				"code", orderedMap("type", "integer", "description", "HTTP-aligned status code (200 on success)"),
				"success", orderedMap("type", "boolean"),
				"msg", orderedMap("type", "string"),
				"data", orderedMap("description", "Endpoint-specific response payload")
			)
		));

		schemas.put("ErrorResponse", orderedMap(
			"type", "object",
			"properties", orderedMap(
				"code", orderedMap("type", "integer", "description", "401 invalid API key, 403 insufficient permissions"),
				"msg", orderedMap("type", "string"),
				"data", orderedMap("type", "null")
			)
		));

		schemas.put("WhoamiData", orderedMap(
			"type", "object",
			"properties", orderedMap(
				"keyId", orderedMap("type", "string"),
				"tenantId", orderedMap("type", "string"),
				"name", orderedMap("type", "string"),
				"keyType", orderedMap("type", "string", "enum", List.of("MANAGER", "TRADING")),
				"status", orderedMap("type", "string", "enum", List.of("ENABLED", "DISABLED")),
				"allowTradeRequest", orderedMap("type", "boolean"),
				"allowCreateAccount", orderedMap("type", "boolean"),
				"accountGroupScope", orderedMap("type", "string"),
				"allowedAccountIds", orderedMap("type", "array", "items", Map.of("type", "string")),
				"excludedAccountIds", orderedMap("type", "array", "items", Map.of("type", "string")),
				"symbolGroupScope", orderedMap("type", "string"),
				"defaultAccountGroup", orderedMap("type", "string"),
				"actionPermissions", orderedMap(
					"type", "object",
					"additionalProperties", orderedMap("type", "array", "items", Map.of("type", "string"))
				),
				"tradeInstructions", orderedMap("type", "array", "items", Map.of("type", "string")),
				"orderTypes", orderedMap("type", "array", "items", Map.of("type", "string")),
				"ipWhitelistConfigured", orderedMap("type", "boolean"),
				"webhookConfigured", orderedMap("type", "boolean")
			)
		));

		schemas.put("WhoamiEnvelope", orderedMap(
			"type", "object",
			"properties", orderedMap(
				"code", orderedMap("type", "integer"),
				"success", orderedMap("type", "boolean"),
				"msg", orderedMap("type", "string"),
				"data", ref("#/components/schemas/WhoamiData")
			)
		));

		schemas.put("CreateOrderRequest", orderedMap(
			"type", "object",
			"required", List.of("tradeAccountId", "symbol", "buySell", "type", "orderVolume"),
			"properties", orderedMap(
				"executeOrderId", orderedMap("type", "string", "description", "Optional open position ID to close"),
				"tradeAccountId", orderedMap("type", "string", "description", "Target trade account ID"),
				"symbol", orderedMap("type", "string", "description", "Trading symbol code (e.g. EURUSD, XAUUSD)"),
				"buySell", orderedMap("type", "string", "enum", List.of("BUY", "SELL")),
				"type", orderedMap("type", "string", "description", "Order execution type (e.g. MARKET_ORDER, LIMIT_BUY_ORDER, LIMIT_SELL_ORDER)"),
				"marginType", orderedMap("type", "string", "description", "Margin mode (e.g. CROSS_MARGIN, ISOLATED_MARGIN)"),
				"orderVolume", orderedMap("type", "number", "description", "Order lot size / volume"),
				"limitPrice", orderedMap("type", "number", "description", "Limit or trigger price for pending orders"),
				"stopLoss", orderedMap("type", "number", "description", "Optional stop-loss price"),
				"takeProfit", orderedMap("type", "number", "description", "Optional take-profit price"),
				"leverageMultiple", orderedMap("type", "integer", "description", "Optional leverage multiplier")
			)
		));

		schemas.put("ModifyOrderRequest", orderedMap(
			"type", "object",
			"required", List.of("orderId"),
			"properties", orderedMap(
				"orderId", orderedMap("type", "string", "description", "Pending order ID"),
				"limitPrice", orderedMap("type", "number", "description", "Updated limit price"),
				"orderVolume", orderedMap("type", "number", "description", "Updated lot size"),
				"stopLoss", orderedMap("type", "number", "description", "Updated stop-loss price"),
				"takeProfit", orderedMap("type", "number", "description", "Updated take-profit price")
			)
		));

		schemas.put("StopProfitLossRequest", orderedMap(
			"type", "object",
			"required", List.of("bagOrderId"),
			"properties", orderedMap(
				"bagOrderId", orderedMap("type", "string", "description", "Open position ID"),
				"stopLoss", orderedMap("type", "number", "description", "Stop-loss price (0 to clear)"),
				"takeProfit", orderedMap("type", "number", "description", "Take-profit price (0 to clear)")
			)
		));

		Map<String, Object> components = new LinkedHashMap<>();
		components.put("securitySchemes", securitySchemes);
		components.put("schemas", schemas);
		return components;
	}

	private static Map<String, Object> operation(
		String operationId,
		String summary,
		String description,
		List<String> tags,
		boolean consequential,
		List<Map<String, Object>> parameters,
		Map<String, Object> requestBody,
		Map<String, Object> successSchema
	) {
		Map<String, Object> op = new LinkedHashMap<>();
		op.put("operationId", operationId);
		op.put("summary", summary);
		op.put("description", description);
		op.put("tags", tags);
		op.put("x-openai-isConsequential", consequential);
		if (parameters != null && !parameters.isEmpty()) {
			op.put("parameters", parameters);
		}
		if (requestBody != null) {
			op.put("requestBody", requestBody);
		}
		Map<String, Object> responses = new LinkedHashMap<>();
		responses.put("200", orderedMap(
			"description", "Successful response",
			"content", orderedMap("application/json", orderedMap("schema", successSchema))
		));
		responses.put("401", orderedMap(
			"description", "Invalid or missing API Key",
			"content", orderedMap("application/json", orderedMap("schema", ref("#/components/schemas/ErrorResponse")))
		));
		responses.put("403", orderedMap(
			"description", "Forbidden: disabled key, CIDR denied, or insufficient permissions",
			"content", orderedMap("application/json", orderedMap("schema", ref("#/components/schemas/ErrorResponse")))
		));
		op.put("responses", responses);
		return op;
	}

	private static Map<String, Object> queryParam(String name, String type, boolean required, String description, Object defaultValue) {
		Map<String, Object> schema = new LinkedHashMap<>();
		schema.put("type", type);
		if (defaultValue != null) {
			schema.put("default", defaultValue);
		}
		Map<String, Object> param = new LinkedHashMap<>();
		param.put("name", name);
		param.put("in", "query");
		param.put("required", required);
		param.put("description", description);
		param.put("schema", schema);
		return param;
	}

	private static Map<String, Object> pathParam(String name, String type, String description) {
		return orderedMap(
			"name", name,
			"in", "path",
			"required", true,
			"description", description,
			"schema", orderedMap("type", type)
		);
	}

	private static Map<String, Object> jsonRequestBody(Map<String, Object> schema, boolean required) {
		return orderedMap(
			"required", required,
			"content", orderedMap("application/json", orderedMap("schema", schema))
		);
	}

	private static Map<String, Object> ref(String target) {
		return Map.of("$ref", target);
	}

	private static Map<String, Object> orderedMap(Object... kv) {
		Map<String, Object> map = new LinkedHashMap<>();
		for (int i = 0; i + 1 < kv.length; i += 2) {
			map.put(String.valueOf(kv[i]), kv[i + 1]);
		}
		return map;
	}
}
