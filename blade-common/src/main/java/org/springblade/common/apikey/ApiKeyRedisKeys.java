package org.springblade.common.apikey;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.List;

/**
 * Shared Redis key conventions, trusted internal headers, and token helpers for API Key auth.
 */
public final class ApiKeyRedisKeys {

	public static final String KEY_PREFIX = "blade:apikey:hash:";
	public static final String MANAGER_TOKEN_PREFIX = "lex_mk_";
	public static final String TRADING_TOKEN_PREFIX = "lex_tk_";

	public static final String HEADER_API_KEY = "X-API-Key";
	public static final String INTERNAL_HEADER_PREFIX = "X-Api-Key-";

	public static final String HEADER_KEY_ID = "X-Api-Key-Id";
	public static final String HEADER_KEY_TYPE = "X-Api-Key-Type";
	public static final String HEADER_KEY_TENANT = "X-Api-Key-Tenant";
	public static final String HEADER_KEY_NAME = "X-Api-Key-Name";
	public static final String HEADER_KEY_ALLOW_TRADE = "X-Api-Key-Allow-Trade";
	public static final String HEADER_KEY_SCOPE_GROUPS = "X-Api-Key-Scope-Groups";
	public static final String HEADER_KEY_ALLOWED_ACCOUNTS = "X-Api-Key-Allowed-Accounts";
	public static final String HEADER_KEY_EXCLUDED_ACCOUNTS = "X-Api-Key-Excluded-Accounts";

	public static final List<String> INTERNAL_HEADERS = List.of(
		HEADER_KEY_ID,
		HEADER_KEY_TYPE,
		HEADER_KEY_TENANT,
		HEADER_KEY_NAME,
		HEADER_KEY_ALLOW_TRADE,
		HEADER_KEY_SCOPE_GROUPS,
		HEADER_KEY_ALLOWED_ACCOUNTS,
		HEADER_KEY_EXCLUDED_ACCOUNTS
	);

	private ApiKeyRedisKeys() {
	}

	public static String redisKey(String secretHash) {
		if (secretHash == null || secretHash.isBlank()) {
			throw new IllegalArgumentException("secretHash must not be blank");
		}
		return KEY_PREFIX + secretHash.trim();
	}

	public static String sha256Hex(String rawSecret) {
		if (rawSecret == null) {
			throw new IllegalArgumentException("rawSecret must not be null");
		}
		try {
			MessageDigest digest = MessageDigest.getInstance("SHA-256");
			byte[] hashed = digest.digest(rawSecret.getBytes(StandardCharsets.UTF_8));
			StringBuilder hex = new StringBuilder(hashed.length * 2);
			for (byte b : hashed) {
				hex.append(String.format("%02x", b));
			}
			return hex.toString();
		} catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
		}
	}

	public static boolean isApiKeyToken(String token) {
		if (token == null) {
			return false;
		}
		String trimmed = token.trim();
		return (trimmed.startsWith(MANAGER_TOKEN_PREFIX) && trimmed.length() > MANAGER_TOKEN_PREFIX.length())
			|| (trimmed.startsWith(TRADING_TOKEN_PREFIX) && trimmed.length() > TRADING_TOKEN_PREFIX.length());
	}

	public static String maskToken(String token) {
		if (token == null || token.isBlank()) {
			return "[REDACTED]";
		}
		String trimmed = token.trim();
		if (trimmed.length() <= 12) {
			if (trimmed.startsWith(TRADING_TOKEN_PREFIX)) {
				return TRADING_TOKEN_PREFIX + "****";
			}
			if (trimmed.startsWith(MANAGER_TOKEN_PREFIX)) {
				return MANAGER_TOKEN_PREFIX + "****";
			}
			return "[REDACTED]";
		}
		int prefixLen = Math.min(11, trimmed.length() - 4);
		return trimmed.substring(0, prefixLen) + "****" + trimmed.substring(trimmed.length() - 4);
	}
}
