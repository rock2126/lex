package org.springblade.system.parity.support;

import org.springblade.core.tool.utils.StringUtil;
import org.springblade.system.parity.dto.ManagerApiKeyRequest;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

public final class ManagerApiKeyValidator {

	public static final int NAME_MAX_LENGTH = 256;
	public static final int REMARK_MAX_LENGTH = 256;
	public static final int WILDCARD_MAX_LENGTH = 512;
	public static final String SECRET_PREFIX = "vts_mk_";

	public static final Set<String> VALID_TYPES = Set.of("MANAGER", "TRADING");
	public static final Set<String> VALID_STATUSES = Set.of("ENABLED", "DISABLED");

	public static final List<String> READ_WRITE_MODULES = List.of(
		"customer", "account", "accountGroup", "symbol", "symbolGroup",
		"openAccountSetting", "order", "realtimeQuote", "historyQuote", "corporateAction"
	);

	public static final List<String> READ_ONLY_MODULES = List.of(
		"funding", "timeSetting", "holiday", "leverage",
		"gateway", "routing", "automation", "security"
	);

	private static final SecureRandom SECURE_RANDOM = new SecureRandom();
	private static final Pattern STRICT_PREFIX_PATTERN = Pattern.compile("^(?:0|[1-9]\\d?)$");
	private static final Pattern LOOPBACK_IP_PATTERN = Pattern.compile("^127\\.\\d+\\.\\d+\\.\\d+$");
	private static final Pattern LINK_LOCAL_IP_PATTERN = Pattern.compile("^169\\.254\\.\\d+\\.\\d+$");

	private ManagerApiKeyValidator() {
	}

	public static String generatePlaintextSecret() {
		byte[] bytes = new byte[32];
		SECURE_RANDOM.nextBytes(bytes);
		return SECRET_PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	public static String sha256Hex(String secret) {
		try {
			MessageDigest digest = MessageDigest.getInstance("SHA-256");
			byte[] hashed = digest.digest(secret.getBytes(StandardCharsets.UTF_8));
			StringBuilder hex = new StringBuilder(hashed.length * 2);
			for (byte b : hashed) {
				hex.append(String.format("%02x", b));
			}
			return hex.toString();
		} catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
		}
	}

	public static String maskSecret(String secret) {
		if (secret == null || secret.length() <= 12) {
			return "vts_mk_****";
		}
		int prefixLen = Math.min(11, secret.length() - 4);
		return secret.substring(0, prefixLen) + "****" + secret.substring(secret.length() - 4);
	}

	public static Map<String, List<String>> normalizeActionPermissions(Map<String, List<String>> input) {
		Map<String, List<String>> normalized = new LinkedHashMap<>();
		for (String key : READ_WRITE_MODULES) {
			List<String> raw = input != null && input.get(key) != null ? input.get(key) : List.of();
			boolean hasEdit = raw.contains("EDIT");
			boolean hasView = raw.contains("VIEW") || hasEdit;
			List<String> verbs = new ArrayList<>(2);
			if (hasView) {
				verbs.add("VIEW");
			}
			if (hasEdit) {
				verbs.add("EDIT");
			}
			normalized.put(key, verbs);
		}
		for (String key : READ_ONLY_MODULES) {
			List<String> raw = input != null && input.get(key) != null ? input.get(key) : List.of();
			List<String> verbs = new ArrayList<>(1);
			if (raw.contains("VIEW")) {
				verbs.add("VIEW");
			}
			normalized.put(key, verbs);
		}
		return normalized;
	}

	public static List<String> sanitizeIpWhitelist(List<String> rawList) {
		if (rawList == null || rawList.isEmpty()) {
			return List.of();
		}
		Set<String> dedup = new LinkedHashSet<>();
		for (String item : rawList) {
			if (item == null) {
				continue;
			}
			for (String part : item.split("[\\n,;]+")) {
				String trimmed = part.trim();
				if (!trimmed.isEmpty()) {
					dedup.add(trimmed);
				}
			}
		}
		return new ArrayList<>(dedup);
	}

	public static boolean isValidCidrOrIpv4(String entry) {
		if (entry == null || entry.trim().isEmpty()) {
			return false;
		}
		String trimmed = entry.trim();
		if (trimmed.contains("/")) {
			String[] parts = trimmed.split("/", -1);
			if (parts.length != 2) {
				return false;
			}
			if (FirewallRuleValidator.parseIpv4ToUnsignedLong(parts[0]) == null) {
				return false;
			}
			if (!STRICT_PREFIX_PATTERN.matcher(parts[1]).matches()) {
				return false;
			}
			int prefix = Integer.parseInt(parts[1]);
			return prefix >= 0 && prefix <= 32;
		}
		return FirewallRuleValidator.parseIpv4ToUnsignedLong(trimmed) != null;
	}

	public static String validateWildcardExpression(String expression, String label) {
		if (expression == null || expression.trim().isEmpty()) {
			return label + "不能为空（可使用 * 匹配全部）";
		}
		String trimmed = expression.trim();
		if (trimmed.length() > WILDCARD_MAX_LENGTH) {
			return label + "表达式无效：最多可输入 " + WILDCARD_MAX_LENGTH + " 个字符";
		}
		String[] lines = trimmed.split("\\r?\\n");
		for (String line : lines) {
			if (line.trim().isEmpty()) {
				continue;
			}
			for (String part : line.split(",")) {
				String token = part.trim();
				if (token.isEmpty()) {
					continue;
				}
				if (token.startsWith("!!")) {
					return label + "表达式无效：不支持连续的 !! 排除符: " + token;
				}
				if (token.startsWith("!")) {
					String body = token.substring(1).trim();
					if (body.isEmpty()) {
						return label + "表达式无效：排除符 ! 后不能为空";
					}
				}
			}
		}
		return null;
	}

	public static String validateWebhookUrl(String url) {
		if (StringUtil.isBlank(url)) {
			return null;
		}
		String trimmed = url.trim();
		if (trimmed.length() > 1024) {
			return "Webhook URL 长度不能超过 1024 个字符";
		}
		URI uri;
		try {
			uri = URI.create(trimmed);
		} catch (IllegalArgumentException ex) {
			return "Webhook URL 格式无效，请输入完整的 https:// 或 http:// 地址";
		}
		String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
		if (!"https".equals(scheme) && !"http".equals(scheme)) {
			return "Webhook URL 仅支持 https:// 或 http:// 协议";
		}
		String host = uri.getHost();
		if (StringUtil.isBlank(host)) {
			return "Webhook URL 必须包含有效域名或主机地址";
		}
		String normalizedHost = host.toLowerCase(Locale.ROOT);
		if ("localhost".equals(normalizedHost)
			|| "0.0.0.0".equals(normalizedHost)
			|| "::1".equals(normalizedHost)
			|| "[::1]".equals(normalizedHost)
			|| LOOPBACK_IP_PATTERN.matcher(normalizedHost).matches()
			|| LINK_LOCAL_IP_PATTERN.matcher(normalizedHost).matches()) {
			return "Webhook URL 禁止指向 localhost、本机回环或元数据地址";
		}
		return null;
	}

	public static String validatePayload(ManagerApiKeyRequest request) {
		if (request == null) {
			return "请求参数不能为空";
		}
		String name = request.getName() == null ? "" : request.getName().trim();
		if (name.isEmpty()) {
			return "API Key 名称不能为空";
		}
		if (name.length() > NAME_MAX_LENGTH) {
			return "API Key 名称不能超过 " + NAME_MAX_LENGTH + " 个字符";
		}
		if (request.getRemark() != null && request.getRemark().length() > REMARK_MAX_LENGTH) {
			return "备注不能超过 " + REMARK_MAX_LENGTH + " 个字符";
		}
		if (StringUtil.isNotBlank(request.getType()) && !VALID_TYPES.contains(request.getType())) {
			return "无效的 API Key 类型：" + request.getType();
		}
		if (StringUtil.isNotBlank(request.getStatus()) && !VALID_STATUSES.contains(request.getStatus())) {
			return "无效的 API Key 状态：" + request.getStatus();
		}
		String accountScopeErr = validateWildcardExpression(request.getAccountGroupScope(), "交易账户（组）数据权限");
		if (accountScopeErr != null) {
			return accountScopeErr;
		}
		String symbolScopeErr = validateWildcardExpression(request.getSymbolGroupScope(), "品种组数据权限");
		if (symbolScopeErr != null) {
			return symbolScopeErr;
		}
		List<String> ipEntries = sanitizeIpWhitelist(request.getIpWhitelist());
		List<String> invalidIps = ipEntries.stream().filter(entry -> !isValidCidrOrIpv4(entry)).toList();
		if (!invalidIps.isEmpty()) {
			return "以下 IP / CIDR 白名单格式无效：" + String.join("、", invalidIps) + "（示例：192.168.0.1/24 或 203.0.113.10）";
		}
		return validateWebhookUrl(request.getWebhookUrl());
	}
}
