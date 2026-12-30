package org.springblade.common.apikey;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Pure fail-closed route & permission policy evaluator for Manager and Trading API Keys.
 * Maps gateway/service paths to the exact 18 Manager actionPermissions resource keys defined
 * in ManagerApiKeyValidator and enforces Trading key restrictions and account ID scopes.
 */
public final class ApiKeyRoutePolicy {

	public static final String MODULE_CUSTOMER = "customer";
	public static final String MODULE_ACCOUNT = "account";
	public static final String MODULE_ACCOUNT_GROUP = "accountGroup";
	public static final String MODULE_SYMBOL = "symbol";
	public static final String MODULE_SYMBOL_GROUP = "symbolGroup";
	public static final String MODULE_OPEN_ACCOUNT_SETTING = "openAccountSetting";
	public static final String MODULE_ORDER = "order";
	public static final String MODULE_REALTIME_QUOTE = "realtimeQuote";
	public static final String MODULE_HISTORY_QUOTE = "historyQuote";
	public static final String MODULE_CORPORATE_ACTION = "corporateAction";

	public static final String MODULE_FUNDING = "funding";
	public static final String MODULE_TIME_SETTING = "timeSetting";
	public static final String MODULE_HOLIDAY = "holiday";
	public static final String MODULE_LEVERAGE = "leverage";
	public static final String MODULE_GATEWAY = "gateway";
	public static final String MODULE_ROUTING = "routing";
	public static final String MODULE_AUTOMATION = "automation";
	public static final String MODULE_SECURITY = "security";

	public static final Set<String> READ_WRITE_MODULES = Set.of(
		MODULE_CUSTOMER, MODULE_ACCOUNT, MODULE_ACCOUNT_GROUP, MODULE_SYMBOL, MODULE_SYMBOL_GROUP,
		MODULE_OPEN_ACCOUNT_SETTING, MODULE_ORDER, MODULE_REALTIME_QUOTE, MODULE_HISTORY_QUOTE, MODULE_CORPORATE_ACTION
	);

	public static final Set<String> READ_ONLY_MODULES = Set.of(
		MODULE_FUNDING, MODULE_TIME_SETTING, MODULE_HOLIDAY, MODULE_LEVERAGE,
		MODULE_GATEWAY, MODULE_ROUTING, MODULE_AUTOMATION, MODULE_SECURITY
	);

	private static final List<String> GATEWAY_SERVICE_PREFIXES = List.of(
		"/blade-system",
		"/blade-resource",
		"/blade-message",
		"/blade-email",
		"/trade-crm",
		"/trade-core",
		"/trade-market",
		"/trade-payment",
		"/trade-operation",
		"/trade-social",
		"/trade-agent",
		"/trade-activity"
	);

	private static final List<String> ACCOUNT_ID_QUERY_KEYS = List.of(
		"accountId", "account_id", "tradeAccountId", "trade_account_id", "fromAccountId", "toAccountId"
	);

	private static final Pattern PATH_ACCOUNT_ID_PATTERN = Pattern.compile("^/(?:coreApi|trade)/account/([1-9][0-9]{0,18})(?:/.*)?$");

	private static final Set<String> TRADING_ORDER_WRITE_ENDPOINTS = Set.of(
		"/coreApi/orders/createOrder",
		"/coreApi/orders/orderEdit",
		"/coreApi/orders/orderCancel",
		"/coreApi/orders/addMargin",
		"/coreApi/orders/extractMargin",
		"/coreApi/orders/stopProfitLoss",
		"/coreApi/orders/newOrderMargin",
		"/coreApi/orders/close",
		"/coreApi/orders/closeBy",
		"/coreApi/orders/close-by",
		"/coreApi/orders/closePartial",
		"/coreApi/orders/close-partial"
	);

	private static final List<RouteRule> ROUTE_RULES = List.of(
		// 1. customer (RW)
		new RouteRule("/crmApi/client", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crm/client", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crmApi/clientGroup", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crm/clientGroup", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crmApi/kycAuth", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crm/kycAuth", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crmApi/bankCard", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crm/bankCard", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crmApi/feedback", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crmApi/manager", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crm/manager", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/crmApi/user", MODULE_CUSTOMER, false, false, false, false),
		new RouteRule("/operationApi/client", MODULE_CUSTOMER, false, false, false, false),

		// 2. accountGroup (RW) — declared before /account to keep prefix matching unambiguous
		new RouteRule("/coreApi/accountGroup", MODULE_ACCOUNT_GROUP, false, false, false, false),
		new RouteRule("/trade/accountGroup", MODULE_ACCOUNT_GROUP, false, false, false, false),
		new RouteRule("/trade/accountGroupSymbols", MODULE_ACCOUNT_GROUP, false, false, false, false),

		// 3. account (RW) — only business-validated /coreApi/account/save is allowed for Trading allowCreateAccount;
		// raw admin CRUD /trade/account/* is never exposed to Trading keys.
		new RouteRule("/coreApi/account/save", MODULE_ACCOUNT, false, true, false, false),
		new RouteRule("/trade/account/save", MODULE_ACCOUNT, false, false, false, false),
		new RouteRule("/trade/account/submit", MODULE_ACCOUNT, false, false, false, false),
		new RouteRule("/coreApi/account", MODULE_ACCOUNT, false, false, true, false),
		new RouteRule("/trade/account", MODULE_ACCOUNT, false, false, false, false),
		new RouteRule("/coreApi/delayUser", MODULE_ACCOUNT, false, false, false, false),
		new RouteRule("/trade/delayUser", MODULE_ACCOUNT, false, false, false, false),
		new RouteRule("/trade/moneyRecords", MODULE_ACCOUNT, false, false, false, false),

		// 4. symbolGroup (RW) — declared before /symbol
		new RouteRule("/coreApi/symbolGroup", MODULE_SYMBOL_GROUP, false, false, true, false),
		new RouteRule("/trade/symbolGroup", MODULE_SYMBOL_GROUP, false, false, false, false),

		// 5. symbol (RW)
		new RouteRule("/coreApi/symbols", MODULE_SYMBOL, false, false, true, false),
		new RouteRule("/trade/symbols", MODULE_SYMBOL, false, false, false, false),
		new RouteRule("/trade/symbolConf", MODULE_SYMBOL, false, false, false, false),
		new RouteRule("/coreApi/hotSymbol", MODULE_SYMBOL, false, false, true, false),

		// 6. openAccountSetting (RW)
		new RouteRule("/coreApi/openAccountSetting", MODULE_OPEN_ACCOUNT_SETTING, false, false, false, false),

		// 7. order (RW) — writes require allowTradeRequest == true; Trading keys may only use business-validated /coreApi/orders
		new RouteRule("/coreApi/orders", MODULE_ORDER, true, false, true, true),
		new RouteRule("/trade/orders", MODULE_ORDER, true, false, false, false),
		new RouteRule("/trade/bagOrder", MODULE_ORDER, true, false, false, false),
		new RouteRule("/trade/tradeRecords", MODULE_ORDER, false, false, false, false),
		new RouteRule("/operationApi/trading", MODULE_ORDER, false, false, false, false),
		new RouteRule("/operationApi/profit", MODULE_ORDER, false, false, false, false),
		new RouteRule("/operationApi/hedge", MODULE_ORDER, false, false, false, false),

		// 8. realtimeQuote (RW) — place specific quote paths ahead of broader /price and /kline prefixes
		new RouteRule("/marketApi/kline/symbol/newTicker", MODULE_REALTIME_QUOTE, false, false, true, false),
		new RouteRule("/marketApi/priceStats", MODULE_REALTIME_QUOTE, false, false, true, false),
		new RouteRule("/marketApi/price/symbol", MODULE_HISTORY_QUOTE, false, false, true, false),
		new RouteRule("/marketApi/price", MODULE_REALTIME_QUOTE, false, false, true, false),
		new RouteRule("/marketApi/quoteSource", MODULE_REALTIME_QUOTE, false, false, false, false),
		new RouteRule("/market/quoteSource", MODULE_REALTIME_QUOTE, false, false, false, false),
		new RouteRule("/market/quoteSourceSubAlias", MODULE_REALTIME_QUOTE, false, false, false, false),
		new RouteRule("/marketApi/public", MODULE_REALTIME_QUOTE, false, false, true, false),

		// 9. historyQuote (RW)
		new RouteRule("/marketApi/kline", MODULE_HISTORY_QUOTE, false, false, true, false),
		new RouteRule("/market/symbolKline", MODULE_HISTORY_QUOTE, false, false, false, false),
		new RouteRule("/marketApi/syncHistory", MODULE_HISTORY_QUOTE, false, false, false, false),

		// 10. corporateAction (RW)
		new RouteRule("/coreApi/corporate-action", MODULE_CORPORATE_ACTION, false, false, false, false),

		// 11. funding (RO)
		new RouteRule("/paymentApi", MODULE_FUNDING, false, false, false, false),

		// 12. timeSetting (RO)
		new RouteRule("/coreApi/systemSet", MODULE_TIME_SETTING, false, false, false, false),
		new RouteRule("/coreApi/public", MODULE_TIME_SETTING, false, false, false, false),

		// 13. holiday (RO)
		new RouteRule("/coreApi/holiday", MODULE_HOLIDAY, false, false, false, false),
		new RouteRule("/trade/holiday", MODULE_HOLIDAY, false, false, false, false),

		// 14. leverage (RO)
		new RouteRule("/coreApi/leverageRule", MODULE_LEVERAGE, false, false, false, false),
		new RouteRule("/coreApi/holdingFeeRule", MODULE_LEVERAGE, false, false, false, false),

		// 15. gateway (RO)
		new RouteRule("/marketApi/gateway", MODULE_GATEWAY, false, false, false, false),
		new RouteRule("/tradeMarket/hedge", MODULE_GATEWAY, false, false, false, false),

		// 16. routing (RO)
		new RouteRule("/coreApi/routing", MODULE_ROUTING, false, false, false, false),

		// 17. automation (RO)
		new RouteRule("/coreApi/automation", MODULE_AUTOMATION, false, false, false, false),

		// 18. security (RO)
		new RouteRule("/firewall", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/role", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/user", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/menu", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/dept", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/post", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/tenant", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/param", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/dict", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/dict-biz", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/api/version", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/attach", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/oss", MODULE_SECURITY, false, false, false, false),
		new RouteRule("/sms", MODULE_SECURITY, false, false, false, false)
	);

	private ApiKeyRoutePolicy() {
	}

	public record Decision(boolean allowed, int httpStatus, String reason) {
		public static Decision allow(String reason) {
			return new Decision(true, 200, reason);
		}

		public static Decision deny(int httpStatus, String reason) {
			return new Decision(false, httpStatus, reason);
		}

		public static Decision forbidden(String detail) {
			String msg = (detail == null || detail.isBlank()) ? "权限不足" : "权限不足: " + detail;
			return new Decision(false, 403, msg);
		}
	}

	public record RouteRule(
		String prefix,
		String module,
		boolean tradeWriteCandidate,
		boolean accountCreateCandidate,
		boolean tradingReadAllowed,
		boolean tradingWriteAllowed
	) {
	}

	public static Decision evaluate(ApiKeyAuthSpec spec, String method, String path, Map<String, String> queryParams) {
		return evaluateInternal(spec, method, path, queryParams, null, null, null, false);
	}

	public static Decision evaluate(ApiKeyAuthSpec spec, String method, String path, Map<String, String> queryParams, String clientIp) {
		return evaluateInternal(spec, method, path, queryParams, null, null, clientIp, true);
	}

	public static Decision evaluate(
		ApiKeyAuthSpec spec,
		String method,
		String path,
		Map<String, String> queryParams,
		Map<String, String> headers,
		String clientIp
	) {
		return evaluateInternal(spec, method, path, queryParams, headers, null, clientIp, true);
	}

	public static Decision evaluate(
		ApiKeyAuthSpec spec,
		String method,
		String path,
		Map<String, String> queryParams,
		Map<String, String> headers,
		Map<String, String> bodyParams,
		String clientIp
	) {
		return evaluateInternal(spec, method, path, queryParams, headers, bodyParams, clientIp, true);
	}

	public static boolean requiresBodyInspection(String method, String rawPath) {
		if (method == null || method.isBlank()) {
			return false;
		}
		String upper = method.trim().toUpperCase(Locale.ROOT);
		if (!("POST".equals(upper) || "PUT".equals(upper) || "PATCH".equals(upper) || "DELETE".equals(upper))) {
			return false;
		}
		String normalized = normalizePath(rawPath);
		if (normalized == null) {
			return false;
		}
		String stripped = stripServicePrefix(normalized);
		return matchesPrefix(stripped, "/coreApi/orders")
			|| matchesPrefix(stripped, "/trade/orders")
			|| matchesPrefix(stripped, "/trade/bagOrder")
			|| matchesPrefix(stripped, "/coreApi/account")
			|| matchesPrefix(stripped, "/trade/account");
	}

	public static String resolveModule(String rawPath) {
		String normalized = normalizePath(rawPath);
		if (normalized == null || isForbiddenSystemPath(normalized)) {
			return null;
		}
		String stripped = stripServicePrefix(normalized);
		if (isForbiddenSystemPath(stripped)) {
			return null;
		}
		RouteRule rule = matchRule(stripped);
		return rule != null ? rule.module() : null;
	}

	private static Decision evaluateInternal(
		ApiKeyAuthSpec spec,
		String method,
		String rawPath,
		Map<String, String> queryParams,
		Map<String, String> headers,
		Map<String, String> bodyParams,
		String clientIp,
		boolean checkClientIp
	) {
		if (spec == null) {
			return Decision.deny(401, "无效的 API Key");
		}
		if (!spec.isEnabled()) {
			return Decision.forbidden("API Key 已禁用");
		}
		if (checkClientIp && !ApiKeyCidrMatcher.isAllowed(clientIp, spec.getIpWhitelist())) {
			return Decision.forbidden("来源 IP 不在白名单内");
		}
		if (method == null || method.isBlank()) {
			return Decision.forbidden("缺少请求方法");
		}
		String normalizedPath = normalizePath(rawPath);
		if (normalizedPath == null) {
			return Decision.forbidden("非法请求路径");
		}

		// Always block self-privilege escalation and internal endpoints before and after prefix stripping
		String strippedPath = stripServicePrefix(normalizedPath);
		if (isForbiddenSystemPath(normalizedPath) || isForbiddenSystemPath(strippedPath)) {
			return Decision.forbidden("禁止通过 API Key 访问密钥管理或内部接口");
		}

		String upperMethod = method.trim().toUpperCase(Locale.ROOT);
		boolean isRead = "GET".equals(upperMethod) || "HEAD".equals(upperMethod);
		boolean isWrite = "POST".equals(upperMethod) || "PUT".equals(upperMethod)
			|| "DELETE".equals(upperMethod) || "PATCH".equals(upperMethod);
		if (!isRead && !isWrite) {
			return Decision.forbidden("不支持的 HTTP 方法");
		}

		// Always allow GET/HEAD /agent/v1/whoami for any valid ENABLED key
		if ("/agent/v1/whoami".equals(normalizedPath) || "/agent/v1/whoami".equals(strippedPath)) {
			return isRead ? Decision.allow("whoami") : Decision.forbidden("whoami 仅支持 GET 请求");
		}

		// Account ID scope check (applies across path, query parameters, and JSON request body)
		Decision accountDecision = evaluateAccountScope(spec, strippedPath, queryParams, bodyParams);
		if (accountDecision != null) {
			return accountDecision;
		}

		RouteRule rule = matchRule(strippedPath);
		if (rule == null) {
			return Decision.forbidden("未授权的接口路径");
		}

		if (spec.isTrading()) {
			return evaluateTrading(spec, rule, strippedPath, isRead, isWrite, queryParams, headers, bodyParams);
		}
		if (spec.isManager()) {
			return evaluateManager(spec, rule, isRead, isWrite);
		}
		return Decision.forbidden("无效的 API Key 类型");
	}

	private static Decision evaluateManager(ApiKeyAuthSpec spec, RouteRule rule, boolean isRead, boolean isWrite) {
		Map<String, List<String>> perms = spec.getActionPermissions();
		List<String> verbs = perms != null ? perms.get(rule.module()) : null;
		if (verbs == null || verbs.isEmpty()) {
			return Decision.forbidden("缺少模块权限: " + rule.module());
		}
		if (isRead) {
			if (verbs.contains("VIEW") || verbs.contains("EDIT")) {
				return Decision.allow("manager:" + rule.module() + ":VIEW");
			}
			return Decision.forbidden("缺少查看权限: " + rule.module());
		}
		if (isWrite) {
			if (READ_ONLY_MODULES.contains(rule.module())) {
				return Decision.forbidden("只读模块禁止写操作: " + rule.module());
			}
			if (!verbs.contains("EDIT")) {
				return Decision.forbidden("缺少编辑权限: " + rule.module());
			}
			if (rule.tradeWriteCandidate() && !spec.isAllowTradeRequest()) {
				return Decision.forbidden("未开启允许执行交易请求");
			}
			return Decision.allow("manager:" + rule.module() + ":EDIT");
		}
		return Decision.forbidden("权限不足");
	}

	private static Decision evaluateTrading(
		ApiKeyAuthSpec spec,
		RouteRule rule,
		String strippedPath,
		boolean isRead,
		boolean isWrite,
		Map<String, String> queryParams,
		Map<String, String> headers,
		Map<String, String> bodyParams
	) {
		if (isRead) {
			if (rule.tradingReadAllowed()) {
				return Decision.allow("trading:read:" + rule.module());
			}
			return Decision.forbidden("Trading API Key 无权访问管理接口");
		}
		if (isWrite) {
			if (rule.accountCreateCandidate()) {
				if (spec.isAllowCreateAccount()) {
					return Decision.allow("trading:createAccount");
				}
				return Decision.forbidden("未开启允许创建交易账户");
			}
			if (rule.tradingWriteAllowed()) {
				if (!isAllowedTradingOrderWritePath(strippedPath)) {
					return Decision.forbidden("Trading API Key 无权访问该订单写接口");
				}
				if (!spec.isAllowTradeRequest()) {
					return Decision.forbidden("未开启交易请求权限");
				}
				if (strippedPath.toLowerCase(Locale.ROOT).endsWith("/createorder")) {
					List<String> allowed = spec.getAllowedAccountIds();
					if (allowed != null && !allowed.isEmpty()) {
						List<String> accountIds = extractAccountIds(strippedPath, queryParams, bodyParams);
						if (accountIds.isEmpty()) {
							return Decision.forbidden("下单请求缺少允许范围内的交易账户 ID");
						}
					}
				}
				Decision instructionCheck = evaluateTradingInstructionAndOrderType(spec, strippedPath, queryParams, headers, bodyParams);
				if (instructionCheck != null) {
					return instructionCheck;
				}
				return Decision.allow("trading:orderWrite");
			}
			return Decision.forbidden("Trading API Key 无权执行该写操作");
		}
		return Decision.forbidden("权限不足");
	}

	private static boolean isAllowedTradingOrderWritePath(String strippedPath) {
		if (strippedPath == null) {
			return false;
		}
		for (String allowed : TRADING_ORDER_WRITE_ENDPOINTS) {
			if (strippedPath.equalsIgnoreCase(allowed)) {
				return true;
			}
		}
		return false;
	}

	private static Decision evaluateTradingInstructionAndOrderType(
		ApiKeyAuthSpec spec,
		String strippedPath,
		Map<String, String> queryParams,
		Map<String, String> headers,
		Map<String, String> bodyParams
	) {
		List<String> allowedInstructions = spec.getTradeInstructions();
		if (allowedInstructions == null || allowedInstructions.isEmpty()) {
			return Decision.forbidden("未配置允许的交易指令");
		}
		List<String> allowedOrderTypes = spec.getOrderTypes();
		if (allowedOrderTypes == null || allowedOrderTypes.isEmpty()) {
			return Decision.forbidden("未配置允许的订单类型");
		}

		String explicitInstruction = firstNonBlank(
			lookupCaseInsensitive(headers, "X-Trade-Instruction"),
			lookupCaseInsensitive(queryParams, "tradeInstruction"),
			lookupCaseInsensitive(queryParams, "instruction"),
			lookupCaseInsensitive(bodyParams, "tradeInstruction"),
			lookupCaseInsensitive(bodyParams, "instruction")
		);
		if (explicitInstruction != null) {
			String normalizedInstruction = explicitInstruction.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s-]+", "_");
			if (!allowedInstructions.contains(normalizedInstruction)) {
				return Decision.forbidden("交易指令未授权: " + normalizedInstruction);
			}
		}

		String lowerPath = strippedPath.toLowerCase(Locale.ROOT);
		if (lowerPath.endsWith("/closeby") || lowerPath.endsWith("/close-by")) {
			if (!allowedInstructions.contains("CLOSE_BY")) {
				return Decision.forbidden("交易指令未授权: CLOSE_BY");
			}
		} else if (lowerPath.endsWith("/closepartial") || lowerPath.endsWith("/close-partial")) {
			if (!allowedInstructions.contains("CLOSE_PARTIAL")) {
				return Decision.forbidden("交易指令未授权: CLOSE_PARTIAL");
			}
		} else if (lowerPath.endsWith("/close")) {
			if (!allowedInstructions.contains("CLOSE")) {
				return Decision.forbidden("交易指令未授权: CLOSE");
			}
		} else if (lowerPath.endsWith("/ordercancel") || lowerPath.endsWith("/cancel")) {
			if (!allowedInstructions.contains("CANCEL_PENDING") && !allowedInstructions.contains("CLOSE")) {
				return Decision.forbidden("交易指令未授权: CANCEL_PENDING/CLOSE");
			}
		} else if (lowerPath.endsWith("/orderedit") || lowerPath.endsWith("/modify")
			|| lowerPath.endsWith("/addmargin") || lowerPath.endsWith("/extractmargin")
			|| lowerPath.endsWith("/stopprofitloss")) {
			if (!allowedInstructions.contains("MODIFY")) {
				return Decision.forbidden("交易指令未授权: MODIFY");
			}
		} else if (lowerPath.endsWith("/createorder")) {
			String executeOrderId = firstNonBlank(
				lookupCaseInsensitive(bodyParams, "executeOrderId"),
				lookupCaseInsensitive(queryParams, "executeOrderId")
			);
			String bodyType = firstNonBlank(
				lookupCaseInsensitive(bodyParams, "type"),
				lookupCaseInsensitive(bodyParams, "orderType"),
				lookupCaseInsensitive(bodyParams, "order_type")
			);
			if (executeOrderId != null) {
				if (!allowedInstructions.contains("CLOSE") && !allowedInstructions.contains("CLOSE_PARTIAL")) {
					return Decision.forbidden("交易指令未授权: CLOSE/CLOSE_PARTIAL");
				}
			} else if (isPendingOrderType(bodyType)) {
				if (!allowedInstructions.contains("PENDING")) {
					return Decision.forbidden("交易指令未授权: PENDING");
				}
			} else if (bodyType != null && isMarketOrderType(bodyType)) {
				if (!allowedInstructions.contains("OPEN")) {
					return Decision.forbidden("交易指令未授权: OPEN");
				}
			} else if (explicitInstruction == null) {
				if (!allowedInstructions.contains("OPEN") && !allowedInstructions.contains("PENDING")) {
					return Decision.forbidden("交易指令未授权: OPEN/PENDING");
				}
			}
		}

		// Check both explicit header/query orderType and JSON body type/orderType (never allow query/header to mask body)
		String headerOrQueryOrderType = firstNonBlank(
			lookupCaseInsensitive(headers, "X-Order-Type"),
			lookupCaseInsensitive(queryParams, "orderType"),
			lookupCaseInsensitive(queryParams, "order_type")
		);
		String buySell = firstNonBlank(
			lookupCaseInsensitive(bodyParams, "buySell"),
			lookupCaseInsensitive(queryParams, "buySell")
		);
		if (headerOrQueryOrderType != null) {
			Decision orderTypeDecision = validateOrderTypeToken(headerOrQueryOrderType, buySell, allowedOrderTypes);
			if (orderTypeDecision != null) {
				return orderTypeDecision;
			}
		}
		String bodyOrderType = firstNonBlank(
			lookupCaseInsensitive(bodyParams, "type"),
			lookupCaseInsensitive(bodyParams, "orderType"),
			lookupCaseInsensitive(bodyParams, "order_type")
		);
		if (bodyOrderType != null) {
			Decision orderTypeDecision = validateOrderTypeToken(bodyOrderType, buySell, allowedOrderTypes);
			if (orderTypeDecision != null) {
				return orderTypeDecision;
			}
		}
		return null;
	}

	private static Decision validateOrderTypeToken(String rawOrderType, String buySell, List<String> allowedOrderTypes) {
		String canonical = normalizeOrderType(rawOrderType, buySell);
		if (canonical == null) {
			return Decision.forbidden("订单类型未授权或无法识别: " + rawOrderType.trim());
		}
		if (!allowedOrderTypes.contains(canonical)) {
			return Decision.forbidden("订单类型未授权: " + canonical);
		}
		return null;
	}

	static String normalizeOrderType(String rawOrderType, String buySell) {
		if (rawOrderType == null || rawOrderType.isBlank()) {
			return null;
		}
		String normalized = rawOrderType.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s_-]+", "");
		return switch (normalized) {
			case "BUY", "SELL", "BUYLIMIT", "BUYSTOP", "SELLLIMIT", "SELLSTOP" -> normalized;
			case "LIMITBUYORDER", "40" -> "BUYLIMIT";
			case "LIMITSELLORDER", "50" -> "SELLLIMIT";
			case "STOPLOSSLIMITBUYORDER", "STOPLOSSMARKETBUYORDER", "60", "80" -> "BUYSTOP";
			case "STOPLOSSLIMITSELLORDER", "STOPLOSSMARKETSELLORDER", "70", "90" -> "SELLSTOP";
			case "MARKETORDER", "10" -> {
				if (buySell == null || buySell.isBlank()) {
					yield null;
				}
				String dir = buySell.trim().toUpperCase(Locale.ROOT);
				if ("BUY".equals(dir) || "10".equals(dir) || "0".equals(dir)) {
					yield "BUY";
				}
				if ("SELL".equals(dir) || "20".equals(dir) || "1".equals(dir)) {
					yield "SELL";
				}
				yield null;
			}
			default -> null;
		};
	}

	private static boolean isPendingOrderType(String rawOrderType) {
		if (rawOrderType == null || rawOrderType.isBlank()) {
			return false;
		}
		String normalized = rawOrderType.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s_-]+", "");
		return switch (normalized) {
			case "BUYLIMIT", "SELLLIMIT", "BUYSTOP", "SELLSTOP",
				"LIMITBUYORDER", "LIMITSELLORDER",
				"STOPLOSSLIMITBUYORDER", "STOPLOSSLIMITSELLORDER",
				"STOPLOSSMARKETBUYORDER", "STOPLOSSMARKETSELLORDER",
				"40", "50", "60", "70", "80", "90" -> true;
			default -> false;
		};
	}

	private static boolean isMarketOrderType(String rawOrderType) {
		if (rawOrderType == null || rawOrderType.isBlank()) {
			return false;
		}
		String normalized = rawOrderType.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s_-]+", "");
		return "MARKETORDER".equals(normalized) || "10".equals(normalized)
			|| "BUY".equals(normalized) || "SELL".equals(normalized);
	}

	private static Decision evaluateAccountScope(
		ApiKeyAuthSpec spec,
		String strippedPath,
		Map<String, String> queryParams,
		Map<String, String> bodyParams
	) {
		List<String> accountIds = extractAccountIds(strippedPath, queryParams, bodyParams);
		if (accountIds.isEmpty()) {
			return null;
		}
		List<String> excluded = spec.getExcludedAccountIds() != null ? spec.getExcludedAccountIds() : List.of();
		List<String> allowed = spec.getAllowedAccountIds() != null ? spec.getAllowedAccountIds() : List.of();
		boolean enforceAllowList = (spec.isTrading() || spec.isRestrictSpecificAccounts()) && !allowed.isEmpty();

		for (String accountId : accountIds) {
			if (excluded.contains(accountId)) {
				return Decision.forbidden("账户已被排除: " + accountId);
			}
			if (enforceAllowList && !allowed.contains(accountId)) {
				return Decision.forbidden("账户不在允许列表中: " + accountId);
			}
		}
		return null;
	}

	public static List<String> extractAccountIds(String strippedPath, Map<String, String> queryParams) {
		return extractAccountIds(strippedPath, queryParams, null);
	}

	public static List<String> extractAccountIds(
		String strippedPath,
		Map<String, String> queryParams,
		Map<String, String> bodyParams
	) {
		Set<String> found = new LinkedHashSet<>();
		extractAccountIdsFromMap(found, strippedPath, queryParams);
		extractAccountIdsFromMap(found, strippedPath, bodyParams);
		if (strippedPath != null) {
			Matcher matcher = PATH_ACCOUNT_ID_PATTERN.matcher(strippedPath);
			if (matcher.matches()) {
				found.add(matcher.group(1));
			}
		}
		return new ArrayList<>(found);
	}

	private static void extractAccountIdsFromMap(Set<String> found, String strippedPath, Map<String, String> params) {
		if (params == null || params.isEmpty()) {
			return;
		}
		for (String key : ACCOUNT_ID_QUERY_KEYS) {
			addCommaSeparatedIds(found, lookupCaseInsensitive(params, key));
		}
		if (strippedPath != null
			&& (matchesPrefix(strippedPath, "/coreApi/account") || matchesPrefix(strippedPath, "/trade/account"))) {
			addCommaSeparatedIds(found, lookupCaseInsensitive(params, "id"));
			addCommaSeparatedIds(found, lookupCaseInsensitive(params, "ids"));
		}
	}

	private static void addCommaSeparatedIds(Set<String> target, String rawValue) {
		if (rawValue == null || rawValue.isBlank()) {
			return;
		}
		for (String part : rawValue.split(",")) {
			String trimmed = part.trim();
			if (!trimmed.isEmpty()) {
				target.add(trimmed);
			}
		}
	}

	private static RouteRule matchRule(String strippedPath) {
		for (RouteRule rule : ROUTE_RULES) {
			if (matchesPrefix(strippedPath, rule.prefix())) {
				return rule;
			}
		}
		return null;
	}

	private static boolean isForbiddenSystemPath(String path) {
		return matchesPrefix(path, "/manager-api-key")
			|| matchesPrefix(path, "/blade-system/manager-api-key")
			|| matchesPrefix(path, "/internal")
			|| path.contains("/internal/");
	}

	private static String stripServicePrefix(String normalizedPath) {
		String current = normalizedPath;
		if (matchesPrefix(current, "/api") && !"/api/version".equals(current) && !current.startsWith("/api/version/")) {
			current = current.length() == 4 ? "/" : current.substring(4);
		}
		for (String prefix : GATEWAY_SERVICE_PREFIXES) {
			if (matchesPrefix(current, prefix)) {
				String remainder = current.substring(prefix.length());
				return remainder.isEmpty() ? "/" : remainder;
			}
		}
		return current;
	}

	private static String normalizePath(String rawPath) {
		if (rawPath == null || rawPath.isBlank()) {
			return null;
		}
		String path = rawPath.trim();
		int qIdx = path.indexOf('?');
		if (qIdx >= 0) {
			path = path.substring(0, qIdx);
		}
		if (path.isEmpty()) {
			return null;
		}
		for (int i = 0; i < path.length(); i++) {
			char c = path.charAt(i);
			if (c < 0x20 || c == 0x7F || c == '\\') {
				return null;
			}
		}
		if (!path.startsWith("/")) {
			path = "/" + path;
		}
		String[] rawSegments = path.split("/", -1);
		StringBuilder sb = new StringBuilder(path.length());
		for (String rawSeg : rawSegments) {
			int semi = rawSeg.indexOf(';');
			String seg = semi >= 0 ? rawSeg.substring(0, semi) : rawSeg;
			if (seg.isEmpty()) {
				continue;
			}
			if ("..".equals(seg) || ".".equals(seg)) {
				return null;
			}
			sb.append('/').append(seg);
		}
		return sb.length() == 0 ? "/" : sb.toString();
	}

	private static boolean matchesPrefix(String path, String prefix) {
		return path.equals(prefix) || path.startsWith(prefix + "/");
	}

	private static String lookupCaseInsensitive(Map<String, String> map, String targetKey) {
		if (map == null || map.isEmpty()) {
			return null;
		}
		String direct = map.get(targetKey);
		if (direct != null) {
			return direct;
		}
		for (Map.Entry<String, String> entry : map.entrySet()) {
			if (entry.getKey() != null && entry.getKey().equalsIgnoreCase(targetKey)) {
				return entry.getValue();
			}
		}
		return null;
	}

	private static String firstNonBlank(String... values) {
		if (values == null) {
			return null;
		}
		for (String value : values) {
			if (value != null && !value.isBlank()) {
				return value;
			}
		}
		return null;
	}
}
