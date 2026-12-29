package org.springblade.system.parity.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.system.parity.entity.ManagerApiKeyEntity;
import org.springblade.system.parity.support.ManagerApiKeyValidator;
import org.springblade.system.parity.vo.ManagerApiKeyWebhookTestResultVO;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * SSRF-hardened Webhook test dispatcher for API Keys.
 * Signs payloads with HMAC-SHA256 using the key's secretHash (never plaintext secret).
 */
@Slf4j
@Component
public class ApiKeyWebhookDispatcher {

	public static final String TEST_EVENT_NAME = "apikey.webhook.test";
	public static final String HEADER_EVENT = "X-LEX-Event";
	public static final String HEADER_TIMESTAMP = "X-LEX-Timestamp";
	public static final String HEADER_SIGNATURE = "X-LEX-Signature";

	private static final Duration TIMEOUT = Duration.ofSeconds(5);
	private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

	@FunctionalInterface
	public interface HostAddressResolver {
		InetAddress[] resolve(String host) throws UnknownHostException;
	}

	private final HttpClient httpClient;
	private final HostAddressResolver hostAddressResolver;

	public ApiKeyWebhookDispatcher() {
		this(
			HttpClient.newBuilder()
				.connectTimeout(TIMEOUT)
				.followRedirects(HttpClient.Redirect.NEVER)
				.build(),
			InetAddress::getAllByName
		);
	}

	public ApiKeyWebhookDispatcher(HttpClient httpClient, HostAddressResolver hostAddressResolver) {
		this.httpClient = httpClient;
		this.hostAddressResolver = hostAddressResolver;
	}

	public ManagerApiKeyWebhookTestResultVO sendTestEvent(ManagerApiKeyEntity entity, String targetUrl) {
		if (entity == null || StringUtil.isBlank(entity.getSecretHash())) {
			throw new ServiceException("API Key 凭证异常，无法发送 Webhook 测试");
		}
		if (StringUtil.isBlank(targetUrl)) {
			throw new ServiceException("请先配置 Webhook URL");
		}
		String trimmedUrl = targetUrl.trim();
		String validationError = ManagerApiKeyValidator.validateWebhookUrl(trimmedUrl);
		if (validationError != null) {
			throw new ServiceException(validationError);
		}
		URI uri = URI.create(trimmedUrl);
		validateResolvedAddresses(uri.getHost());

		String timestamp = String.valueOf(Instant.now().getEpochSecond());
		String body = buildTestPayload(entity, timestamp);
		String signature = computeSignature(entity.getSecretHash(), timestamp, body);

		HttpRequest request = HttpRequest.newBuilder(uri)
			.timeout(TIMEOUT)
			.header("Content-Type", "application/json; charset=UTF-8")
			.header("User-Agent", "LEX-Webhook-Dispatcher/1.0")
			.header(HEADER_EVENT, TEST_EVENT_NAME)
			.header(HEADER_TIMESTAMP, timestamp)
			.header(HEADER_SIGNATURE, signature)
			.POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8))
			.build();

		long startNanos = System.nanoTime();
		try {
			HttpResponse<Void> response = httpClient.send(request, HttpResponse.BodyHandlers.discarding());
			long latencyMs = Math.max(0L, (System.nanoTime() - startNanos) / 1_000_000L);
			int statusCode = response.statusCode();
			boolean delivered = statusCode >= 200 && statusCode < 300;
			String message = delivered
				? "Webhook 测试推送成功"
				: "Webhook 目标返回非 2xx 状态码: HTTP " + statusCode;
			return ManagerApiKeyWebhookTestResultVO.builder()
				.success(delivered)
				.httpStatus(statusCode)
				.latencyMs(latencyMs)
				.event(TEST_EVENT_NAME)
				.message(message)
				.build();
		} catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			long latencyMs = Math.max(0L, (System.nanoTime() - startNanos) / 1_000_000L);
			return ManagerApiKeyWebhookTestResultVO.builder()
				.success(false)
				.httpStatus(null)
				.latencyMs(latencyMs)
				.event(TEST_EVENT_NAME)
				.message("Webhook 测试请求被中断")
				.build();
		} catch (Exception ex) {
			long latencyMs = Math.max(0L, (System.nanoTime() - startNanos) / 1_000_000L);
			log.warn("Webhook test delivery failed for keyId={}: {}", entity.getId(), ex.getClass().getSimpleName());
			return ManagerApiKeyWebhookTestResultVO.builder()
				.success(false)
				.httpStatus(null)
				.latencyMs(latencyMs)
				.event(TEST_EVENT_NAME)
				.message("Webhook 请求超时或目标服务不可达")
				.build();
		}
	}

	public static String computeSignature(String secretHash, String timestamp, String payload) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(secretHash.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
			byte[] raw = mac.doFinal((timestamp + "." + payload).getBytes(StandardCharsets.UTF_8));
			StringBuilder hex = new StringBuilder(raw.length * 2 + 7);
			hex.append("sha256=");
			for (byte b : raw) {
				hex.append(String.format("%02x", b));
			}
			return hex.toString();
		} catch (Exception ex) {
			throw new IllegalStateException("HMAC-SHA256 calculation failed", ex);
		}
	}

	private void validateResolvedAddresses(String host) {
		if (StringUtil.isBlank(host)) {
			throw new ServiceException("Webhook URL 必须包含有效主机名");
		}
		InetAddress[] addresses;
		try {
			addresses = hostAddressResolver.resolve(host);
		} catch (UnknownHostException ex) {
			throw new ServiceException("Webhook 目标域名无法解析");
		}
		if (addresses == null || addresses.length == 0) {
			throw new ServiceException("Webhook 目标域名无法解析");
		}
		for (InetAddress addr : addresses) {
			if (!isPublicAddress(addr)) {
				throw new ServiceException("Webhook 目标解析到内网或保留地址，已拒绝发送");
			}
		}
	}

	static boolean isPublicAddress(InetAddress address) {
		if (address == null
			|| address.isAnyLocalAddress()
			|| address.isLoopbackAddress()
			|| address.isLinkLocalAddress()
			|| address.isSiteLocalAddress()
			|| address.isMulticastAddress()) {
			return false;
		}
		byte[] bytes = address.getAddress();
		if (address instanceof Inet4Address && bytes.length == 4) {
			int b0 = bytes[0] & 0xFF;
			int b1 = bytes[1] & 0xFF;
			// 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8, 100.64.0.0/10 (CGNAT), 169.254.0.0/16,
			// 172.16.0.0/12, 192.168.0.0/16, 198.18.0.0/15, 224.0.0.0/4+
			if (b0 == 0 || b0 == 10 || b0 == 127) {
				return false;
			}
			if (b0 == 100 && (b1 >= 64 && b1 <= 127)) {
				return false;
			}
			if (b0 == 169 && b1 == 254) {
				return false;
			}
			if (b0 == 172 && (b1 >= 16 && b1 <= 31)) {
				return false;
			}
			if (b0 == 192 && b1 == 168) {
				return false;
			}
			if (b0 == 198 && (b1 == 18 || b1 == 19)) {
				return false;
			}
			if (b0 >= 224) {
				return false;
			}
			return true;
		}
		if (address instanceof Inet6Address && bytes.length == 16) {
			int first = bytes[0] & 0xFF;
			// Reject fc00::/7 (unique local) and fe80::/10 (link local)
			if ((first & 0xFE) == 0xFC) {
				return false;
			}
			return true;
		}
		return false;
	}

	private static String buildTestPayload(ManagerApiKeyEntity entity, String timestamp) {
		try {
			Map<String, Object> data = new LinkedHashMap<>();
			data.put("keyId", entity.getId() != null ? String.valueOf(entity.getId()) : null);
			data.put("tenantId", entity.getTenantId());
			data.put("name", entity.getName());
			data.put("keyType", entity.getKeyType());

			Map<String, Object> payload = new LinkedHashMap<>();
			payload.put("event", TEST_EVENT_NAME);
			payload.put("timestamp", timestamp);
			payload.put("data", data);
			return OBJECT_MAPPER.writeValueAsString(payload);
		} catch (Exception ex) {
			throw new ServiceException("序列化 Webhook 测试负载失败");
		}
	}
}
