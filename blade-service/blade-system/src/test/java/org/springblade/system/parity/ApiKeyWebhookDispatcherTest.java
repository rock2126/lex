package org.springblade.system.parity;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.system.parity.entity.ManagerApiKeyEntity;
import org.springblade.system.parity.service.ApiKeyWebhookDispatcher;
import org.springblade.system.parity.vo.ManagerApiKeyWebhookTestResultVO;

import java.io.IOException;
import java.net.InetAddress;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ApiKeyWebhookDispatcherTest {

	@Test
	void rejectsSsrfUrlsAndDnsResolvedPrivateAddresses() {
		HttpClient client = mock(HttpClient.class);
		ApiKeyWebhookDispatcher dispatcher = new ApiKeyWebhookDispatcher(
			client,
			host -> new InetAddress[]{InetAddress.getByName("10.0.0.15")}
		);

		ManagerApiKeyEntity entity = sampleEntity();
		assertThrows(ServiceException.class, () -> dispatcher.sendTestEvent(entity, "http://127.0.0.1:8080/hook"));
		assertThrows(ServiceException.class, () -> dispatcher.sendTestEvent(entity, "https://localhost/hook"));
		assertThrows(ServiceException.class, () -> dispatcher.sendTestEvent(entity, "https://rebind.example.com/hook"));
		verifyNoInteractions(client);
	}

	@Test
	@SuppressWarnings("unchecked")
	void sendsSignedTestEventAndReportsStatusAndLatency() throws Exception {
		HttpClient client = mock(HttpClient.class);
		HttpResponse<Void> response = mock(HttpResponse.class);
		when(response.statusCode()).thenReturn(200);
		when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);

		ApiKeyWebhookDispatcher dispatcher = new ApiKeyWebhookDispatcher(
			client,
			host -> new InetAddress[]{InetAddress.getByName("93.184.216.34")}
		);

		ManagerApiKeyEntity entity = sampleEntity();
		ManagerApiKeyWebhookTestResultVO result = dispatcher.sendTestEvent(entity, "https://hooks.example.com/lex");

		assertTrue(result.isSuccess());
		assertEquals(200, result.getHttpStatus());
		assertEquals(ApiKeyWebhookDispatcher.TEST_EVENT_NAME, result.getEvent());
		assertTrue(result.getLatencyMs() >= 0);

		ArgumentCaptor<HttpRequest> reqCaptor = ArgumentCaptor.forClass(HttpRequest.class);
		verify(client).send(reqCaptor.capture(), any());
		HttpRequest sent = reqCaptor.getValue();
		assertEquals("POST", sent.method());
		assertEquals("apikey.webhook.test", sent.headers().firstValue(ApiKeyWebhookDispatcher.HEADER_EVENT).orElse(null));
		String ts = sent.headers().firstValue(ApiKeyWebhookDispatcher.HEADER_TIMESTAMP).orElse("");
		String sig = sent.headers().firstValue(ApiKeyWebhookDispatcher.HEADER_SIGNATURE).orElse("");
		assertFalse(ts.isBlank());
		assertTrue(sig.startsWith("sha256="));
		assertEquals(71, sig.length());
	}

	@Test
	@SuppressWarnings("unchecked")
	void handlesNon2xxAndNetworkErrorsWithoutLeakingInternalDetails() throws Exception {
		HttpClient client = mock(HttpClient.class);
		HttpResponse<Void> failedResp = mock(HttpResponse.class);
		when(failedResp.statusCode()).thenReturn(502);
		when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(failedResp);

		ApiKeyWebhookDispatcher dispatcher = new ApiKeyWebhookDispatcher(
			client,
			host -> new InetAddress[]{InetAddress.getByName("93.184.216.34")}
		);

		ManagerApiKeyWebhookTestResultVO badStatus = dispatcher.sendTestEvent(sampleEntity(), "https://hooks.example.com/lex");
		assertFalse(badStatus.isSuccess());
		assertEquals(502, badStatus.getHttpStatus());

		when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
			.thenThrow(new IOException("internal-socket-10.99.1.2-refused"));
		ManagerApiKeyWebhookTestResultVO netErr = dispatcher.sendTestEvent(sampleEntity(), "https://hooks.example.com/lex");
		assertFalse(netErr.isSuccess());
		assertNull(netErr.getHttpStatus());
		assertFalse(netErr.getMessage().contains("10.99.1.2"));
		assertFalse(netErr.getMessage().contains("internal-socket"));
	}

	@Test
	void computeSignatureIsDeterministicHmacSha256() {
		String sig1 = ApiKeyWebhookDispatcher.computeSignature("a".repeat(64), "1700000000", "{\"event\":\"test\"}");
		String sig2 = ApiKeyWebhookDispatcher.computeSignature("a".repeat(64), "1700000000", "{\"event\":\"test\"}");
		String sig3 = ApiKeyWebhookDispatcher.computeSignature("b".repeat(64), "1700000000", "{\"event\":\"test\"}");
		assertEquals(sig1, sig2);
		assertNotEquals(sig1, sig3);
		assertTrue(sig1.startsWith("sha256="));
	}

	private static ManagerApiKeyEntity sampleEntity() {
		ManagerApiKeyEntity entity = new ManagerApiKeyEntity();
		entity.setId(9001L);
		entity.setTenantId("000000");
		entity.setName("WebhookKey");
		entity.setKeyType("MANAGER");
		entity.setSecretHash("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
		entity.setWebhookUrl("https://hooks.example.com/lex");
		return entity;
	}
}
