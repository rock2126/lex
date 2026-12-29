package org.springblade.gateway.apikey;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class AgentOpenApiTest {

	private final AgentOpenApiHandler handler = new AgentOpenApiHandler();
	private final ObjectMapper objectMapper = new ObjectMapper();
	private final WebTestClient webTestClient = WebTestClient
		.bindToRouterFunction(handler.agentOpenApiRouterFunction())
		.build();

	@Test
	void servesValidOpenApi31SchemaTailoredForChatGptActions() throws Exception {
		byte[] body = webTestClient.get()
			.uri("/agent/v1/openapi.json")
			.header("Host", "crm.lextrade.example")
			.header("X-Forwarded-Proto", "https")
			.exchange()
			.expectStatus().isOk()
			.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
			.expectBody()
			.returnResult()
			.getResponseBody();

		assertNotNull(body);
		JsonNode root = objectMapper.readTree(body);

		assertEquals("3.1.0", root.path("openapi").asText());
		assertEquals("https://crm.lextrade.example", root.path("servers").get(0).path("url").asText());

		JsonNode schemes = root.path("components").path("securitySchemes");
		assertEquals("http", schemes.path("BearerAuth").path("type").asText());
		assertEquals("bearer", schemes.path("BearerAuth").path("scheme").asText());
		assertEquals("apiKey", schemes.path("ApiKeyHeader").path("type").asText());
		assertEquals("X-API-Key", schemes.path("ApiKeyHeader").path("name").asText());

		JsonNode paths = root.path("paths");
		assertTrue(paths.has("/agent/v1/whoami"));
		assertTrue(paths.has("/trade-crm/crmApi/client/list"));
		assertTrue(paths.has("/trade-crm/crmApi/client/detail"));
		assertTrue(paths.has("/trade-crm/crmApi/client/insights"));
		assertTrue(paths.has("/trade-core/coreApi/account/list"));
		assertTrue(paths.has("/trade-core/coreApi/account/detail"));
		assertTrue(paths.has("/trade-core/coreApi/accountGroup/list"));
		assertTrue(paths.has("/trade-core/coreApi/orders/bgaOrderPage"));
		assertTrue(paths.has("/trade-core/coreApi/orders/orderPage"));
		assertTrue(paths.has("/trade-core/coreApi/orders/tradeRecordsPage"));
		assertTrue(paths.has("/trade-core/coreApi/orders/createOrder"));
		assertTrue(paths.has("/trade-core/coreApi/orders/orderCancel"));
		assertTrue(paths.has("/trade-core/coreApi/symbols/page"));
		assertTrue(paths.has("/trade-market/marketApi/kline/symbol/newTicker/{symbol}"));
		assertTrue(paths.has("/trade-market/marketApi/kline/symbol/klineList"));
		assertTrue(paths.has("/trade-payment/paymentApi/report/funding/summary"));
		assertTrue(paths.has("/trade-payment/paymentApi/report/funding/entries"));
		assertTrue(paths.has("/blade-system/firewall/overview"));
		assertTrue(paths.has("/trade-market/marketApi/gateway/list"));
		assertTrue(paths.has("/trade-core/coreApi/routing/list"));
		assertTrue(paths.has("/trade-core/coreApi/leverageRule/list"));
		assertTrue(paths.has("/trade-core/coreApi/holdingFeeRule/list"));

		// Verify under ChatGPT Custom GPT Actions 30-operation cap & unique operationIds
		int opCount = 0;
		Set<String> operationIds = new HashSet<>();
		Iterator<Map.Entry<String, JsonNode>> pathIt = paths.fields();
		while (pathIt.hasNext()) {
			Map.Entry<String, JsonNode> pathEntry = pathIt.next();
			Iterator<Map.Entry<String, JsonNode>> methodIt = pathEntry.getValue().fields();
			while (methodIt.hasNext()) {
				Map.Entry<String, JsonNode> methodEntry = methodIt.next();
				JsonNode op = methodEntry.getValue();
				String opId = op.path("operationId").asText();
				assertFalse(opId.isBlank(), "operationId missing on " + pathEntry.getKey());
				assertTrue(operationIds.add(opId), "Duplicate operationId: " + opId);
				assertFalse(op.path("summary").asText().isBlank(), "summary missing on " + opId);
				assertTrue(op.has("responses"), "responses missing on " + opId);
				opCount++;
			}
		}
		assertTrue(opCount >= 20 && opCount <= 30, "Expected 20-30 operations for ChatGPT Actions, got " + opCount);

		// Consequential flag on trade writes
		assertTrue(paths.path("/trade-core/coreApi/orders/createOrder").path("post").path("x-openai-isConsequential").asBoolean());
		assertFalse(paths.path("/agent/v1/whoami").path("get").path("x-openai-isConsequential").asBoolean());
	}

	@Test
	void supportsForwardedPrefixAndBasePathQueryForNginxProxy() throws Exception {
		byte[] body = webTestClient.get()
			.uri("/agent/v1/openapi.json?basePath=/api")
			.header("Host", "crm.lextrade.example")
			.header("X-Forwarded-Proto", "https")
			.exchange()
			.expectStatus().isOk()
			.expectBody()
			.returnResult()
			.getResponseBody();

		JsonNode root = objectMapper.readTree(body);
		assertEquals("https://crm.lextrade.example/api", root.path("servers").get(0).path("url").asText());

		byte[] prefixed = webTestClient.get()
			.uri("/agent/v1/openapi.json")
			.header("X-Forwarded-Host", "edge.lextrade.example")
			.header("X-Forwarded-Proto", "https, http")
			.header("X-Forwarded-Prefix", "/api/")
			.exchange()
			.expectStatus().isOk()
			.expectBody()
			.returnResult()
			.getResponseBody();

		JsonNode rootPrefixed = objectMapper.readTree(prefixed);
		assertEquals("https://edge.lextrade.example/api", rootPrefixed.path("servers").get(0).path("url").asText());
	}
}
