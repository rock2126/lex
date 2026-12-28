package org.springblade.system.parity.support;

import jakarta.servlet.http.HttpServletRequest;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.system.parity.entity.FirewallRuleEntity;

import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

public final class FirewallRuleValidator {

	public static final String DEFAULT_BLOCK_MESSAGE = "您的 IP 地址已被系统防火墙限制访问，请联系管理员处理。";
	public static final int REMARK_MAX_LENGTH = 256;
	public static final int BLOCK_MESSAGE_MAX_LENGTH = 500;

	public static final Set<String> VALID_ACTIONS = Set.of("ALLOW", "DENY", "ALWAYS_ALLOW");
	public static final Set<String> VALID_SCOPES = Set.of("CLIENT", "ADMIN", "ALL");
	public static final Set<String> VALID_RULE_STATUSES = Set.of("ACTIVE", "PENDING_ADD", "PENDING_UPDATE", "PENDING_DELETE");

	private static final Pattern STRICT_OCTET_PATTERN = Pattern.compile("^(?:0|[1-9]\\d{0,2})$");
	private static final Pattern STRICT_PREFIX_PATTERN = Pattern.compile("^(?:0|[1-9]\\d?)$");
	private static final String[] IP_HEADERS = {
		"X-Forwarded-For",
		"X-Real-IP",
		"Proxy-Client-IP",
		"WL-Proxy-Client-IP",
		"HTTP_CLIENT_IP",
		"HTTP_X_FORWARDED_FOR"
	};

	private FirewallRuleValidator() {
	}

	public record ValidationResult(boolean valid, String code, String message, String normalized, long rangeStart, long rangeEnd) {
		public static ValidationResult ok(String normalized, long rangeStart, long rangeEnd) {
			return new ValidationResult(true, null, null, normalized, rangeStart, rangeEnd);
		}

		public static ValidationResult fail(String code, String message) {
			return new ValidationResult(false, code, message, null, -1L, -1L);
		}
	}

	public record SelfLockoutResult(boolean lockedOut, String reason, Long matchedRuleId, String matchedAction) {
		public static SelfLockoutResult safe() {
			return new SelfLockoutResult(false, null, null, null);
		}

		public static SelfLockoutResult safe(Long ruleId, String action) {
			return new SelfLockoutResult(false, null, ruleId, action);
		}

		public static SelfLockoutResult blocked(String reason, Long ruleId, String action) {
			return new SelfLockoutResult(true, reason, ruleId, action);
		}
	}

	public static Long parseIpv4ToUnsignedLong(String ip) {
		if (ip == null) {
			return null;
		}
		String trimmed = ip.trim();
		String[] parts = trimmed.split("\\.", -1);
		if (parts.length != 4) {
			return null;
		}
		long result = 0L;
		for (String part : parts) {
			if (!STRICT_OCTET_PATTERN.matcher(part).matches()) {
				return null;
			}
			int val = Integer.parseInt(part);
			if (val < 0 || val > 255) {
				return null;
			}
			result = (result << 8) | val;
		}
		return result & 0xFFFFFFFFL;
	}

	public static ValidationResult validateIpExpression(String rawInput) {
		if (rawInput == null || rawInput.trim().isEmpty()) {
			return ValidationResult.fail("EMPTY", "请输入 IPv4 地址、CIDR 网段或末段范围");
		}
		String trimmed = rawInput.trim();

		// 1. CIDR format: a.b.c.d/prefix (0..32)
		if (trimmed.contains("/")) {
			String[] segments = trimmed.split("/", -1);
			if (segments.length != 2) {
				return ValidationResult.fail("INVALID_CIDR", "CIDR 格式无效，应为例如 192.168.1.0/24");
			}
			String ipPart = segments[0].trim();
			String prefixPart = segments[1].trim();
			Long baseVal = parseIpv4ToUnsignedLong(ipPart);
			if (baseVal == null) {
				return ValidationResult.fail("INVALID_OCTET", "CIDR 中的 IPv4 地址不合法");
			}
			if (!STRICT_PREFIX_PATTERN.matcher(prefixPart).matches()) {
				return ValidationResult.fail("INVALID_CIDR", "CIDR 前缀长度必须为 0-32 的整数");
			}
			int prefix = Integer.parseInt(prefixPart);
			if (prefix < 0 || prefix > 32) {
				return ValidationResult.fail("INVALID_CIDR", "CIDR 前缀长度必须在 0 到 32 之间");
			}
			long mask = prefix == 0 ? 0L : (0xFFFFFFFFL << (32 - prefix)) & 0xFFFFFFFFL;
			long rangeStart = baseVal & mask;
			long rangeEnd = prefix == 0 ? 0xFFFFFFFFL : (rangeStart | (~mask & 0xFFFFFFFFL));
			return ValidationResult.ok(ipPart + "/" + prefix, rangeStart, rangeEnd);
		}

		// 2. Last-octet range format: a.b.c.x-y (0 <= x < y <= 255)
		if (trimmed.contains("-")) {
			String[] octets = trimmed.split("\\.", -1);
			if (octets.length != 4) {
				return ValidationResult.fail("INVALID_RANGE", "IP 范围仅支持 IPv4 末段区间，例如 192.168.1.10-50");
			}
			for (int i = 0; i < 3; i++) {
				if (!STRICT_OCTET_PATTERN.matcher(octets[i]).matches() || Integer.parseInt(octets[i]) > 255) {
					return ValidationResult.fail("INVALID_OCTET", "IP 范围前三段必须为 0-255 的合法数字");
				}
			}
			String[] rangeParts = octets[3].split("-", -1);
			if (rangeParts.length != 2
				|| !STRICT_OCTET_PATTERN.matcher(rangeParts[0]).matches()
				|| !STRICT_OCTET_PATTERN.matcher(rangeParts[1]).matches()) {
				return ValidationResult.fail("INVALID_RANGE", "末段范围格式无效，示例：192.168.1.10-50");
			}
			int startOctet = Integer.parseInt(rangeParts[0]);
			int endOctet = Integer.parseInt(rangeParts[1]);
			if (startOctet < 0 || startOctet > 255 || endOctet < 0 || endOctet > 255) {
				return ValidationResult.fail("INVALID_OCTET", "末段起始与结束值必须在 0-255 之间");
			}
			if (startOctet >= endOctet) {
				return ValidationResult.fail("INVALID_RANGE", "末段范围起始值必须小于结束值");
			}
			String prefixIp = octets[0] + "." + octets[1] + "." + octets[2];
			Long rangeStart = parseIpv4ToUnsignedLong(prefixIp + "." + startOctet);
			Long rangeEnd = parseIpv4ToUnsignedLong(prefixIp + "." + endOctet);
			if (rangeStart == null || rangeEnd == null) {
				return ValidationResult.fail("INVALID_RANGE", "末段范围格式无效");
			}
			return ValidationResult.ok(prefixIp + "." + startOctet + "-" + endOctet, rangeStart, rangeEnd);
		}

		// 3. Single IPv4
		Long singleVal = parseIpv4ToUnsignedLong(trimmed);
		if (singleVal == null) {
			return ValidationResult.fail("INVALID_FORMAT",
				"IP 格式不正确，支持单个 IPv4（如 192.168.1.1）、CIDR（如 192.168.1.0/24）或末段范围（如 192.168.1.10-50）");
		}
		return ValidationResult.ok(trimmed, singleVal, singleVal);
	}

	public static boolean isIpMatchingExpression(String ip, String expression) {
		Long ipVal = parseIpv4ToUnsignedLong(ip);
		if (ipVal == null) {
			return false;
		}
		ValidationResult parsed = validateIpExpression(expression);
		if (!parsed.valid()) {
			return false;
		}
		return ipVal >= parsed.rangeStart() && ipVal <= parsed.rangeEnd();
	}

	public static boolean ruleAppliesToAdmin(String scope) {
		return "ADMIN".equals(scope) || "ALL".equals(scope);
	}

	/**
	 * Evaluates whether the effective admin-scope rules would lock out the caller's current IP.
	 * Precedence:
	 * 1. ALWAYS_ALLOW matching currentIp -> safe
	 * 2. DENY matching currentIp -> locked out
	 * 3. If at least one ALLOW rule exists for ADMIN/ALL, currentIp must match one -> else locked out
	 */
	public static SelfLockoutResult checkSelfIpLockout(String currentIp, List<FirewallRuleEntity> effectiveRules) {
		if (currentIp == null || parseIpv4ToUnsignedLong(currentIp) == null || effectiveRules == null) {
			return SelfLockoutResult.safe();
		}

		List<FirewallRuleEntity> adminRules = effectiveRules.stream()
			.filter(rule -> rule != null
				&& !Boolean.FALSE.equals(rule.getEnabled())
				&& !Integer.valueOf(1).equals(rule.getIsDeleted())
				&& !"PENDING_DELETE".equals(rule.getRuleStatus())
				&& ruleAppliesToAdmin(rule.getScope()))
			.toList();

		for (FirewallRuleEntity rule : adminRules) {
			if ("ALWAYS_ALLOW".equals(rule.getAction()) && isIpMatchingExpression(currentIp, rule.getIpExpression())) {
				return SelfLockoutResult.safe(rule.getId(), "ALWAYS_ALLOW");
			}
		}

		for (FirewallRuleEntity rule : adminRules) {
			if ("DENY".equals(rule.getAction()) && isIpMatchingExpression(currentIp, rule.getIpExpression())) {
				String reason = String.format("当前管理端 IP（%s）命中拒绝规则 %s，应用后将导致自己无法访问后台",
					currentIp, rule.getIpExpression());
				return SelfLockoutResult.blocked(reason, rule.getId(), "DENY");
			}
		}

		List<FirewallRuleEntity> allowRules = adminRules.stream()
			.filter(rule -> "ALLOW".equals(rule.getAction()))
			.toList();

		if (!allowRules.isEmpty()) {
			for (FirewallRuleEntity rule : allowRules) {
				if (isIpMatchingExpression(currentIp, rule.getIpExpression())) {
					return SelfLockoutResult.safe(rule.getId(), "ALLOW");
				}
			}
			String reason = String.format("已启用管理端“允许”白名单规则，但当前 IP（%s）不在允许列表中，应用后将被锁定。请先添加当前 IP 为“始终允许”或“允许”。",
				currentIp);
			return SelfLockoutResult.blocked(reason, null, null);
		}

		return SelfLockoutResult.safe();
	}

	public static String extractClientIp(HttpServletRequest request) {
		if (request == null) {
			return null;
		}
		String ip = null;
		for (String header : IP_HEADERS) {
			String candidate = request.getHeader(header);
			if (StringUtil.isNotBlank(candidate) && !"unknown".equalsIgnoreCase(candidate.trim())) {
				ip = candidate.split(",")[0].trim();
				break;
			}
		}
		if (StringUtil.isBlank(ip)) {
			ip = request.getRemoteAddr();
		}
		if (ip == null) {
			return null;
		}
		ip = ip.trim();
		if ("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip)) {
			return "127.0.0.1";
		}
		if (ip.startsWith("::ffff:")) {
			return ip.substring(7);
		}
		return ip;
	}
}
