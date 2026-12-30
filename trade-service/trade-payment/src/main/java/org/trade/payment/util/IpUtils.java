package org.trade.payment.util;

import jakarta.servlet.http.HttpServletRequest;
import org.springblade.common.apikey.ApiKeyCidrMatcher;

import java.net.InetAddress;
import java.util.List;

public class IpUtils {

	private static final List<String> TRUSTED_PROXY_CIDRS = List.of(
		"127.0.0.0/8",
		"10.0.0.0/8",
		"172.16.0.0/12",
		"172.36.0.0/16",
		"192.168.0.0/16",
		"100.64.0.0/10",
		"169.254.0.0/16"
	);

	/**
	 * 获取客户端真实IP地址：
	 * - 公网直连忽略客户端伪造的转发头，直接返回 remoteAddr；
	 * - 来自受信任反向代理（如 Nginx/Docker 内网）时优先读取 Nginx 覆写的 X-Real-IP，
	 *   其次取 X-Forwarded-For 最右侧代理追加跳（绝不信任客户端可控的最左侧首跳）。
	 */
	public static String getClientIp(HttpServletRequest request) {
		if (request == null) {
			return "";
		}
		String remoteAddr = normalizeIp(request.getRemoteAddr());
		if (!remoteAddr.isEmpty() && !isTrustedProxy(remoteAddr)) {
			return remoteAddr;
		}

		String realIp = normalizeIp(request.getHeader("X-Real-IP"));
		if (!realIp.isEmpty() && !"unknown".equalsIgnoreCase(realIp)) {
			return realIp;
		}

		String xff = request.getHeader("X-Forwarded-For");
		if (xff != null && !xff.isBlank()) {
			String[] hops = xff.split(",");
			for (int i = hops.length - 1; i >= 0; i--) {
				String candidate = normalizeIp(hops[i]);
				if (!candidate.isEmpty() && !"unknown".equalsIgnoreCase(candidate) && !isTrustedProxy(candidate)) {
					return candidate;
				}
			}
			for (int i = hops.length - 1; i >= 0; i--) {
				String candidate = normalizeIp(hops[i]);
				if (!candidate.isEmpty() && !"unknown".equalsIgnoreCase(candidate)) {
					return candidate;
				}
			}
		}

		return remoteAddr;
	}

	private static String normalizeIp(String raw) {
		if (raw == null) {
			return "";
		}
		String normalized = ApiKeyCidrMatcher.normalizeClientIp(raw.trim());
		if (normalized == null) {
			return "";
		}
		return ("0:0:0:0:0:0:0:1".equals(normalized) || "::1".equals(normalized)) ? "127.0.0.1" : normalized;
	}

	private static boolean isTrustedProxy(String normalizedIp) {
		if (ApiKeyCidrMatcher.isAllowed(normalizedIp, TRUSTED_PROXY_CIDRS)) {
			return true;
		}
		try {
			InetAddress addr = InetAddress.getByName(normalizedIp);
			return addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress();
		} catch (Exception ex) {
			return false;
		}
	}
}
