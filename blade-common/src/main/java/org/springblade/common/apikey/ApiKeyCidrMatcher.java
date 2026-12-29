package org.springblade.common.apikey;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Strict IPv4 single-IP and /0-/32 CIDR matcher for API Key IP whitelist enforcement.
 * Empty whitelist allows all callers; invalid client IP fails closed when whitelist is non-empty.
 */
public final class ApiKeyCidrMatcher {

	private static final Pattern STRICT_OCTET_PATTERN = Pattern.compile("^(?:0|[1-9]\\d{0,2})$");
	private static final Pattern STRICT_PREFIX_PATTERN = Pattern.compile("^(?:0|[1-9]\\d?)$");

	private ApiKeyCidrMatcher() {
	}

	public static boolean isAllowed(String clientIp, List<String> ipWhitelist) {
		if (ipWhitelist == null || ipWhitelist.isEmpty()) {
			return true;
		}
		String normalizedIp = normalizeClientIp(clientIp);
		if (parseIpv4(normalizedIp) == null) {
			return false;
		}
		for (String entry : ipWhitelist) {
			if (matches(normalizedIp, entry)) {
				return true;
			}
		}
		return false;
	}

	public static boolean matches(String clientIp, String cidrOrIp) {
		Long ipVal = parseIpv4(normalizeClientIp(clientIp));
		if (ipVal == null || cidrOrIp == null || cidrOrIp.isBlank()) {
			return false;
		}
		String trimmed = cidrOrIp.trim();
		if (trimmed.contains("/")) {
			String[] parts = trimmed.split("/", -1);
			if (parts.length != 2) {
				return false;
			}
			Long baseVal = parseIpv4(parts[0].trim());
			if (baseVal == null) {
				return false;
			}
			String prefixPart = parts[1].trim();
			if (!STRICT_PREFIX_PATTERN.matcher(prefixPart).matches()) {
				return false;
			}
			int prefix = Integer.parseInt(prefixPart);
			if (prefix < 0 || prefix > 32) {
				return false;
			}
			long mask = prefix == 0 ? 0L : (0xFFFFFFFFL << (32 - prefix)) & 0xFFFFFFFFL;
			return (ipVal & mask) == (baseVal & mask);
		}
		Long targetVal = parseIpv4(trimmed);
		return targetVal != null && ipVal.equals(targetVal);
	}

	public static boolean isValidCidrOrIpv4(String entry) {
		if (entry == null || entry.isBlank()) {
			return false;
		}
		String trimmed = entry.trim();
		if (trimmed.contains("/")) {
			String[] parts = trimmed.split("/", -1);
			if (parts.length != 2) {
				return false;
			}
			if (parseIpv4(parts[0].trim()) == null) {
				return false;
			}
			String prefixPart = parts[1].trim();
			if (!STRICT_PREFIX_PATTERN.matcher(prefixPart).matches()) {
				return false;
			}
			int prefix = Integer.parseInt(prefixPart);
			return prefix >= 0 && prefix <= 32;
		}
		return parseIpv4(trimmed) != null;
	}

	public static String normalizeClientIp(String rawIp) {
		if (rawIp == null) {
			return null;
		}
		String ip = rawIp.trim();
		if (ip.isEmpty()) {
			return null;
		}
		if ("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip)) {
			return "127.0.0.1";
		}
		if (ip.toLowerCase(Locale.ROOT).startsWith("::ffff:")) {
			return ip.substring(7);
		}
		return ip;
	}

	public static Long parseIpv4(String ip) {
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
}
