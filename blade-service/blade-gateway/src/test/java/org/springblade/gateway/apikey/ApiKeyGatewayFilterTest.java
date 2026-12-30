package org.springblade.gateway.apikey;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springblade.common.apikey.ApiKeyAuthSpec;
import org.springblade.common.apikey.ApiKeyRedisKeys;
import org.springblade.core.jwt.JwtUtil;
import org.springblade.core.jwt.props.JwtProperties;
import org.springblade.core.launch.constant.TokenConstant;
import org.springblade.gateway.filter.AuthFilter;
import org.springblade.gateway.props.AuthProperties;
import org.springblade.gateway.provider.AuthProvider;
import org.springblade.gateway.provider.RequestProvider;
import org.springframework.cloud.gateway.support.ServerWebExchangeUtils;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.ReactiveValueOperations;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.ExchangeFunction;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class ApiKeyGatewayFilterTest {

	private static final String TEST_SIGN_KEY = "LexGatewayUnitTestJwtSignKeyMustBeAtLeast32BytesLong!";
	private static final String MANAGER_RAW_KEY = "lex_mk_unitTestSecretKeyValue_1234567890";
	private static final String TRADING_RAW_KEY = "lex_tk_unitTestTradingSecret_0987654321";

	private static JwtProperties jwtProperties;
	private final ObjectMapper objectMapper = new ObjectMapper();

	@BeforeAll
	@SuppressWarnings("unchecked")
	static void initJwtUtil() {
		jwtProperties = new JwtProperties();
		jwtProperties.setSignKey(TEST_SIGN_KEY);
		jwtProperties.setState(false);
		if (JwtUtil.getJwtParser() == null) {
			JwtUtil.init(jwtProperties, mock(RedisTemplate.class));
		} else {
			jwtProperties = JwtUtil.getJwtProperties();
		}
	}

	@Test
	void stripsSpoofedInternalHeadersEvenForNonApiKeyRequests() {
		ApiKeyGatewayFilter filter = new ApiKeyGatewayFilter(null, (WebClient) null, objectMapper, jwtProperties);
		MockServerHttpRequest req = MockServerHttpRequest.get("http://localhost/crmApi/client/list")
			.header("Blade-Auth", "bearer some.jwt.token")
			.header("X-Api-Key-Id", "999999")
			.header("X-Api-Key-Type", "MANAGER")
			.header("X-Api-Key-Allow-Trade", "true")
			.header("x-api-key-custom", "spoofed")
			.build();
		MockServerWebExchange exchange = gatewayExchange(req, "/trade-crm/crmApi/client/list");

		AtomicReference<ServerWebExchange> forwarded = new AtomicReference<>();
		filter.filter(exchange, ex -> {
			forwarded.set(ex);
			return Mono.empty();
		}).block();

		assertNotNull(forwarded.get());
		HttpHeaders outHeaders = forwarded.get().getRequest().getHeaders();
		assertNull(outHeaders.getFirst("X-Api-Key-Id"));
		assertNull(outHeaders.getFirst("X-Api-Key-Type"));
		assertNull(outHeaders.getFirst("X-Api-Key-Allow-Trade"));
		assertNull(outHeaders.getFirst("x-api-key-custom"));
		assertEquals("bearer some.jwt.token", outHeaders.getFirst("Blade-Auth"));
		assertNull(forwarded.get().getAttribute(AuthFilter.API_KEY_AUTHENTICATED_ATTR));
	}

	@Test
	void returns401ForInvalidApiKeyViaHeaderOrBearer() throws Exception {
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(), null);

		// Invalid X-API-Key
		MockServerWebExchange ex1 = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", "lex_mk_nonexistent_secret_xyz")
				.build(),
			"/trade-crm/crmApi/client/list"
		);
		AtomicBoolean called = new AtomicBoolean();
		filter.filter(ex1, e -> { called.set(true); return Mono.empty(); }).block();
		assertFalse(called.get());
		assertEquals(HttpStatus.UNAUTHORIZED, ex1.getResponse().getStatusCode());
		JsonNode body1 = responseJson(ex1);
		assertEquals(401, body1.path("code").asInt());
		assertEquals("无效的 API Key", body1.path("msg").asText());

		// Invalid Authorization: Bearer lex_tk_*
		MockServerWebExchange ex2 = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/coreApi/orders/bgaOrderPage")
				.header(HttpHeaders.AUTHORIZATION, "Bearer lex_tk_unknown_secret_xyz")
				.build(),
			"/trade-core/coreApi/orders/bgaOrderPage"
		);
		filter.filter(ex2, e -> { called.set(true); return Mono.empty(); }).block();
		assertFalse(called.get());
		assertEquals(HttpStatus.UNAUTHORIZED, ex2.getResponse().getStatusCode());

		// Missing API Key on /agent/v1/whoami -> 401
		MockServerWebExchange ex3 = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/agent/v1/whoami").build(),
			"/agent/v1/whoami"
		);
		filter.filter(ex3, e -> { called.set(true); return Mono.empty(); }).block();
		assertFalse(called.get());
		assertEquals(HttpStatus.UNAUTHORIZED, ex3.getResponse().getStatusCode());
	}

	@Test
	void fallsBackToInternalSystemResolveOnRedisCacheMissAndCachesResult() throws Exception {
		ApiKeyAuthSpec spec = managerSpec();
		String hash = ApiKeyRedisKeys.sha256Hex(MANAGER_RAW_KEY);

		@SuppressWarnings("unchecked")
		ReactiveValueOperations<String, String> valueOps = mock(ReactiveValueOperations.class);
		ReactiveStringRedisTemplate redis = mock(ReactiveStringRedisTemplate.class);
		when(redis.opsForValue()).thenReturn(valueOps);
		when(valueOps.get(ApiKeyRedisKeys.redisKey(hash))).thenReturn(Mono.empty());
		when(valueOps.set(eq(ApiKeyRedisKeys.redisKey(hash)), anyString(), any(Duration.class))).thenReturn(Mono.just(true));

		AtomicInteger resolveCalls = new AtomicInteger();
		String resolvePayload = objectMapper.writeValueAsString(Map.of("code", 200, "success", true, "data", spec));
		ExchangeFunction exchangeFn = req -> {
			resolveCalls.incrementAndGet();
			assertTrue(req.url().toString().contains("secretHash=" + hash));
			return Mono.just(ClientResponse.create(HttpStatus.OK)
				.header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
				.body(resolvePayload)
				.build());
		};
		WebClient webClient = WebClient.builder().exchangeFunction(exchangeFn).build();

		ApiKeyGatewayFilter filter = new ApiKeyGatewayFilter(redis, webClient, objectMapper, jwtProperties);
		MockServerWebExchange ex = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.build(),
			"/trade-crm/crmApi/client/list"
		);

		AtomicBoolean passed = new AtomicBoolean();
		filter.filter(ex, e -> { passed.set(true); return Mono.empty(); }).block();

		assertTrue(passed.get());
		assertEquals(1, resolveCalls.get());
		verify(valueOps, times(1)).set(eq(ApiKeyRedisKeys.redisKey(hash)), anyString(), any(Duration.class));
	}

	@Test
	void returns403WhenApiKeyIsDisabled() throws Exception {
		ApiKeyAuthSpec disabled = managerSpec();
		disabled.setStatus("DISABLED");
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, disabled), null);

		MockServerWebExchange ex = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.build(),
			"/trade-crm/crmApi/client/list"
		);
		AtomicBoolean passed = new AtomicBoolean();
		filter.filter(ex, e -> { passed.set(true); return Mono.empty(); }).block();

		assertFalse(passed.get());
		assertEquals(HttpStatus.FORBIDDEN, ex.getResponse().getStatusCode());
		JsonNode body = responseJson(ex);
		assertEquals(403, body.path("code").asInt());
		assertTrue(body.path("msg").asText().contains("权限不足"));
	}

	@Test
	void enforcesCidrWhitelistAllowAndDenyAndPreventsXffSpoofing() throws Exception {
		ApiKeyAuthSpec spec = managerSpec();
		spec.setIpWhitelist(List.of("203.0.113.0/24", "198.51.100.7"));
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, spec), null);

		// Allowed via Nginx-overwritten X-Real-IP from trusted private proxy (even if client prepended spoofed XFF)
		MockServerWebExchange allowedViaRealIp = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.header("X-Real-IP", "203.0.113.42")
				.header("X-Forwarded-For", "192.0.2.99, 203.0.113.42")
				.remoteAddress(new InetSocketAddress("172.36.0.10", 51234))
				.build(),
			"/trade-crm/crmApi/client/list"
		);
		AtomicBoolean passed = new AtomicBoolean();
		filter.filter(allowedViaRealIp, e -> { passed.set(true); return Mono.empty(); }).block();
		assertTrue(passed.get());

		// Spoofed leftmost X-Forwarded-For behind Nginx (real attacker IP 192.0.2.99) MUST be denied
		MockServerWebExchange spoofedXffBehindNginx = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.header("X-Real-IP", "192.0.2.99")
				.header("X-Forwarded-For", "203.0.113.42, 192.0.2.99")
				.remoteAddress(new InetSocketAddress("172.36.0.10", 51235))
				.build(),
			"/trade-crm/crmApi/client/list"
		);
		passed.set(false);
		filter.filter(spoofedXffBehindNginx, e -> { passed.set(true); return Mono.empty(); }).block();
		assertFalse(passed.get(), "Spoofed leftmost X-Forwarded-For must not bypass CIDR whitelist");
		assertEquals(HttpStatus.FORBIDDEN, spoofedXffBehindNginx.getResponse().getStatusCode());

		// Direct public peer spoofing BOTH X-Real-IP and X-Forwarded-For MUST be denied
		MockServerWebExchange directSpoofedHeaders = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.header("X-Real-IP", "203.0.113.42")
				.header("X-Forwarded-For", "203.0.113.42")
				.remoteAddress(new InetSocketAddress("192.0.2.99", 54320))
				.build(),
			"/trade-crm/crmApi/client/list"
		);
		passed.set(false);
		filter.filter(directSpoofedHeaders, e -> { passed.set(true); return Mono.empty(); }).block();
		assertFalse(passed.get(), "Direct public connection must ignore spoofed proxy headers");
		assertEquals(HttpStatus.FORBIDDEN, directSpoofedHeaders.getResponse().getStatusCode());

		// Denied via X-Real-IP outside CIDR
		MockServerWebExchange denied = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.header("X-Real-IP", "192.0.2.99")
				.build(),
			"/trade-crm/crmApi/client/list"
		);
		passed.set(false);
		filter.filter(denied, e -> { passed.set(true); return Mono.empty(); }).block();
		assertFalse(passed.get());
		assertEquals(HttpStatus.FORBIDDEN, denied.getResponse().getStatusCode());
		assertTrue(responseJson(denied).path("msg").asText().contains("权限不足"));

		// Allowed via remoteAddress
		MockServerWebExchange remoteAllowed = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.remoteAddress(new InetSocketAddress("198.51.100.7", 54321))
				.build(),
			"/trade-crm/crmApi/client/list"
		);
		passed.set(false);
		filter.filter(remoteAllowed, e -> { passed.set(true); return Mono.empty(); }).block();
		assertTrue(passed.get());
	}

	@Test
	void enforcesManagerViewVsEditAndAllowTradeRequestAndSelfEscalationBlock() throws Exception {
		ApiKeyAuthSpec spec = managerSpec();
		spec.setAllowTradeRequest(false);
		spec.setActionPermissions(Map.of(
			"customer", List.of("VIEW"),
			"order", List.of("VIEW", "EDIT"),
			"security", List.of("VIEW")
		));
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, spec), null);

		// customer:VIEW allows GET
		assertAllowed(filter, HttpMethod.GET, "/trade-crm/crmApi/client/list", MANAGER_RAW_KEY, null);
		// customer:VIEW blocks POST
		assertForbidden(filter, HttpMethod.POST, "/trade-crm/crmApi/client/submit", MANAGER_RAW_KEY, null);
		// order:EDIT with allowTradeRequest=false blocks trade order write
		assertForbidden(filter, HttpMethod.POST, "/trade-core/coreApi/orders/createOrder", MANAGER_RAW_KEY, null);
		// order:VIEW still allows reading positions
		assertAllowed(filter, HttpMethod.GET, "/trade-core/coreApi/orders/bgaOrderPage", MANAGER_RAW_KEY, null);
		// Self-escalation strictly blocked even for Manager key
		assertForbidden(filter, HttpMethod.GET, "/blade-system/manager-api-key/list", MANAGER_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.POST, "/blade-system/manager-api-key/create", MANAGER_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.GET, "/blade-system/internal/manager-api-key/resolve?secretHash=abc", MANAGER_RAW_KEY, null);

		// Enabling allowTradeRequest unlocks order writes
		spec.setAllowTradeRequest(true);
		ApiKeyGatewayFilter tradeEnabledFilter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, spec), null);
		assertAllowed(tradeEnabledFilter, HttpMethod.POST, "/trade-core/coreApi/orders/createOrder", MANAGER_RAW_KEY, null);
	}

	@Test
	void enforcesTradingKeyAdminBlocksInstructionsOrderTypesAndAccountScope() throws Exception {
		ApiKeyAuthSpec trading = ApiKeyAuthSpec.builder()
			.keyId("200002")
			.tenantId("000000")
			.name("Quant Bot")
			.keyType("TRADING")
			.status("ENABLED")
			.allowTradeRequest(true)
			.allowCreateAccount(false)
			.defaultAccountGroup("Demo/Standard")
			.allowedAccountIds(List.of("10001", "10002"))
			.excludedAccountIds(List.of("10002"))
			.tradeInstructions(List.of("OPEN", "CLOSE"))
			.orderTypes(List.of("BUY", "SELL"))
			.build();
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(TRADING_RAW_KEY, trading), null);

		// Trading key cannot access CRM / admin / firewall endpoints
		assertForbidden(filter, HttpMethod.GET, "/trade-crm/crmApi/client/list", TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.GET, "/blade-system/firewall/overview", TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.POST, "/trade-core/coreApi/account/save", TRADING_RAW_KEY, null);

		// Trading key can read quotes & positions for allowed account 10001
		assertAllowed(filter, HttpMethod.GET, "/trade-market/marketApi/kline/symbol/klineList?symbol=EURUSD", TRADING_RAW_KEY, null);
		assertAllowed(filter, HttpMethod.GET, "/trade-core/coreApi/orders/bgaOrderPage?tradeAccountId=10001", TRADING_RAW_KEY, null);

		// Excluded account 10002 & unlisted account 99999 are denied
		assertForbidden(filter, HttpMethod.GET, "/trade-core/coreApi/orders/bgaOrderPage?tradeAccountId=10002", TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.GET, "/trade-core/coreApi/orders/bgaOrderPage?tradeAccountId=99999", TRADING_RAW_KEY, null);

		// Allowed instruction OPEN + orderType BUY passes
		assertAllowed(filter, HttpMethod.POST,
			"/trade-core/coreApi/orders/createOrder?tradeAccountId=10001&instruction=OPEN&orderType=BUY",
			TRADING_RAW_KEY, null);
		// Disallowed instruction MODIFY fails
		assertForbidden(filter, HttpMethod.POST,
			"/trade-core/coreApi/orders/orderEdit?tradeAccountId=10001",
			TRADING_RAW_KEY, null);
		// Disallowed orderType BUYLIMIT fails
		assertForbidden(filter, HttpMethod.POST,
			"/trade-core/coreApi/orders/createOrder?tradeAccountId=10001&instruction=OPEN&orderType=BUYLIMIT",
			TRADING_RAW_KEY, null);
	}

	@Test
	void mintsEphemeralJwtParseableByJwtUtilAndBypassesSessionCheckInAuthFilter() throws Exception {
		ApiKeyAuthSpec spec = managerSpec();
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, spec), null);

		MockServerWebExchange ex = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + MANAGER_RAW_KEY)
				.header("X-Api-Key-Id", "spoofed-id")
				.build(),
			"/trade-crm/crmApi/client/list"
		);

		AtomicReference<ServerWebExchange> afterApiKey = new AtomicReference<>();
		filter.filter(ex, e -> {
			afterApiKey.set(e);
			return Mono.empty();
		}).block();

		ServerWebExchange authed = afterApiKey.get();
		assertNotNull(authed);
		assertEquals(Boolean.TRUE, authed.getAttribute(AuthFilter.API_KEY_AUTHENTICATED_ATTR));

		HttpHeaders headers = authed.getRequest().getHeaders();
		// Raw API Key headers must NOT be forwarded downstream
		assertNull(headers.getFirst("X-API-Key"));
		assertNull(headers.getFirst(HttpHeaders.AUTHORIZATION));

		// Trusted headers & Tenant-Id are injected
		assertEquals("000000", headers.getFirst("Tenant-Id"));
		assertEquals("100001", headers.getFirst(ApiKeyRedisKeys.HEADER_KEY_ID));
		assertEquals("MANAGER", headers.getFirst(ApiKeyRedisKeys.HEADER_KEY_TYPE));
		assertEquals("000000", headers.getFirst(ApiKeyRedisKeys.HEADER_KEY_TENANT));
		assertEquals("true", headers.getFirst(ApiKeyRedisKeys.HEADER_KEY_ALLOW_TRADE));

		// Ephemeral Blade-Auth JWT must parse cleanly with JwtUtil.parseJWT
		assertEquals(TokenConstant.SECURE_HEADER_VALUE, headers.getFirst(TokenConstant.SECURE_HEADER));
		String bladeAuth = headers.getFirst(AuthProvider.AUTH_KEY);
		assertNotNull(bladeAuth);
		assertTrue(bladeAuth.startsWith("bearer "));
		String rawJwt = JwtUtil.getToken(bladeAuth);
		Claims claims = JwtUtil.parseJWT(rawJwt);
		assertNotNull(claims);
		assertEquals("000000", String.valueOf(claims.get(TokenConstant.TENANT_ID)));
		assertEquals("100001", String.valueOf(claims.get(TokenConstant.USER_ID)));
		assertEquals("apikey:Ops Agent", claims.get(TokenConstant.ACCOUNT));
		assertEquals("Ops Agent", claims.get(TokenConstant.NICK_NAME));
		assertEquals("administrator", claims.get(TokenConstant.ROLE_NAME));
		assertEquals(ApiKeyGatewayFilter.DEFAULT_ADMIN_ROLE_ID, String.valueOf(claims.get(TokenConstant.ROLE_ID)));
		assertEquals("lex-agent-api", claims.get(TokenConstant.CLIENT_ID));
		assertEquals("access_token", claims.get(TokenConstant.TOKEN_TYPE));
		assertEquals(Boolean.TRUE, claims.get("api_key_auth"));

		// Verify AuthFilter recognizes API_KEY_AUTHENTICATED_ATTR and skips stateful Redis session & 2FA checks
		JwtProperties statefulProps = new JwtProperties();
		statefulProps.setSignKey(TEST_SIGN_KEY);
		statefulProps.setState(true);
		AuthFilter authFilter = new AuthFilter(new AuthProperties(), objectMapper, statefulProps, null);
		AtomicBoolean passedAuthFilter = new AtomicBoolean();
		authFilter.filter(authed, e -> {
			passedAuthFilter.set(true);
			return Mono.empty();
		}).block();
		assertTrue(passedAuthFilter.get());
	}

	@Test
	void respondsDirectlyToWhoamiWithoutLeakingSecrets() throws Exception {
		ApiKeyAuthSpec spec = managerSpec();
		spec.setIpWhitelist(List.of("203.0.113.0/24"));
		spec.setWebhookUrl("https://hooks.example.com/lex-events");
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, spec), null);

		MockServerWebExchange ex = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/v1/whoami")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.header("X-Forwarded-For", "203.0.113.8")
				.build(),
			"/agent/v1/whoami"
		);

		AtomicBoolean forwardedDownstream = new AtomicBoolean();
		filter.filter(ex, e -> {
			forwardedDownstream.set(true);
			return Mono.empty();
		}).block();

		assertFalse(forwardedDownstream.get(), "whoami must respond directly from gateway");
		assertEquals(HttpStatus.OK, ex.getResponse().getStatusCode());

		String rawBody = ex.getResponse().getBodyAsString().block();
		assertNotNull(rawBody);
		assertFalse(rawBody.contains(MANAGER_RAW_KEY), "Must never leak raw API Key");
		assertFalse(rawBody.contains(ApiKeyRedisKeys.sha256Hex(MANAGER_RAW_KEY)), "Must never leak secretHash");
		assertFalse(rawBody.contains("hooks.example.com"), "Must not expose raw webhookUrl");

		JsonNode root = objectMapper.readTree(rawBody);
		assertEquals(200, root.path("code").asInt());
		assertTrue(root.path("success").asBoolean());
		JsonNode data = root.path("data");
		assertEquals("100001", data.path("keyId").asText());
		assertEquals("000000", data.path("tenantId").asText());
		assertEquals("Ops Agent", data.path("name").asText());
		assertEquals("MANAGER", data.path("keyType").asText());
		assertEquals("ENABLED", data.path("status").asText());
		assertTrue(data.path("allowTradeRequest").asBoolean());
		assertTrue(data.path("ipWhitelistConfigured").asBoolean());
		assertTrue(data.path("webhookConfigured").asBoolean());
		assertTrue(data.path("actionPermissions").has("customer"));
	}

	@Test
	void redactsApiKeyHeadersInRequestProviderForLoggingSafety() {
		assertEquals("lex_mk_***", RequestProvider.redactHeaderValue("X-API-Key", MANAGER_RAW_KEY));
		assertEquals("lex_tk_***", RequestProvider.redactHeaderValue("x-api-key", TRADING_RAW_KEY));
		assertEquals("[REDACTED]", RequestProvider.redactHeaderValue("X-API-Key", "arbitrary-secret"));
		assertEquals("Bearer lex_mk_***", RequestProvider.redactHeaderValue("Authorization", "Bearer " + MANAGER_RAW_KEY));
		assertEquals("Bearer lex_tk_***", RequestProvider.redactHeaderValue("authorization", "bearer " + TRADING_RAW_KEY));
		assertEquals("Basic dXNlcjpwYXNz", RequestProvider.redactHeaderValue("Authorization", "Basic dXNlcjpwYXNz"));
		assertTrue(RequestProvider.privatePayload("/agent/v1/whoami"));
	}

	@Test
	void authFilterSkipsPublicOpenApiAndBlocksInternalApiKeyResolveEvenIfFlagged() {
		AuthFilter authFilter = new AuthFilter(new AuthProperties(), objectMapper, jwtProperties, null);

		MockServerWebExchange openApiEx = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/agent/v1/openapi.json").build(),
			"/agent/v1/openapi.json"
		);
		AtomicBoolean openApiPassed = new AtomicBoolean();
		authFilter.filter(openApiEx, e -> { openApiPassed.set(true); return Mono.empty(); }).block();
		assertTrue(openApiPassed.get(), "/agent/v1/openapi.json must skip auth");

		MockServerWebExchange internalEx = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/internal/manager-api-key/resolve?secretHash=abc").build(),
			"/blade-system/internal/manager-api-key/resolve"
		);
		internalEx.getAttributes().put(AuthFilter.API_KEY_AUTHENTICATED_ATTR, Boolean.TRUE);
		AtomicBoolean internalPassed = new AtomicBoolean();
		authFilter.filter(internalEx, e -> { internalPassed.set(true); return Mono.empty(); }).block();
		assertFalse(internalPassed.get(), "Internal resolve endpoint must always be blocked");
		assertEquals(HttpStatus.FORBIDDEN, internalEx.getResponse().getStatusCode());
	}

	@Test
	void encodesNonAsciiApiKeyNameSafelyInDownstreamHeader() throws Exception {
		ApiKeyAuthSpec spec = managerSpec();
		spec.setName("量化风控 Agent");
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, spec), null);

		MockServerWebExchange ex = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.build(),
			"/trade-crm/crmApi/client/list"
		);
		AtomicReference<ServerWebExchange> forwarded = new AtomicReference<>();
		filter.filter(ex, e -> { forwarded.set(e); return Mono.empty(); }).block();

		assertNotNull(forwarded.get());
		String headerName = forwarded.get().getRequest().getHeaders().getFirst(ApiKeyRedisKeys.HEADER_KEY_NAME);
		assertNotNull(headerName);
		assertTrue(headerName.chars().allMatch(c -> c >= 0x20 && c <= 0x7E), "Header value must be printable ASCII");
	}

	@Test
	void stripsBothXApiKeyAndBearerAuthorizationWhenDualHeadersAreSent() throws Exception {
		ApiKeyAuthSpec spec = managerSpec();
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, spec), null);

		MockServerWebExchange ex = gatewayExchange(
			MockServerHttpRequest.get("http://localhost/crmApi/client/list")
				.header("X-API-Key", MANAGER_RAW_KEY)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + MANAGER_RAW_KEY)
				.build(),
			"/trade-crm/crmApi/client/list"
		);

		AtomicReference<ServerWebExchange> forwarded = new AtomicReference<>();
		filter.filter(ex, e -> { forwarded.set(e); return Mono.empty(); }).block();

		assertNotNull(forwarded.get());
		HttpHeaders outHeaders = forwarded.get().getRequest().getHeaders();
		assertNull(outHeaders.getFirst("X-API-Key"), "X-API-Key must be stripped");
		assertNull(outHeaders.getFirst(HttpHeaders.AUTHORIZATION), "Dual-header Authorization: Bearer lex_* must also be stripped");
		assertNotNull(outHeaders.getFirst(AuthProvider.AUTH_KEY), "Ephemeral Blade-Auth JWT must be injected");
	}

	@Test
	void enforcesJsonBodyAccountScopeOrderTypesAndPreservesBodyStreamForDownstream() throws Exception {
		ApiKeyAuthSpec trading = ApiKeyAuthSpec.builder()
			.keyId("200003")
			.tenantId("000000")
			.name("ScopedQuant")
			.keyType("TRADING")
			.status("ENABLED")
			.allowTradeRequest(true)
			.allowCreateAccount(true)
			.defaultAccountGroup("Demo/Standard")
			.allowedAccountIds(List.of("10001"))
			.excludedAccountIds(List.of("99999"))
			.tradeInstructions(List.of("OPEN"))
			.orderTypes(List.of("BUY"))
			.build();
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(TRADING_RAW_KEY, trading), null);

		// Raw admin CRUD endpoints must be denied for Trading key even with allowTradeRequest=true & allowCreateAccount=true
		assertForbidden(filter, HttpMethod.POST, "/trade-core/trade/orders/save", TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.POST, "/trade-core/trade/orders/remove?ids=1", TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.POST, "/trade-core/trade/bagOrder/update", TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.POST, "/trade-core/trade/account/submit", TRADING_RAW_KEY, null);

		// Allowed JSON body order passes AND downstream chain reads the exact original JSON bytes intact
		String allowedPayload = "{\"tradeAccountId\":10001,\"symbol\":\"EURUSD\",\"buySell\":\"BUY\",\"type\":\"MARKET_ORDER\",\"orderVolume\":0.1}";
		MockServerWebExchange allowedEx = buildJsonPostExchange("/trade-core/coreApi/orders/createOrder", TRADING_RAW_KEY, allowedPayload);
		AtomicReference<String> downstreamBody = new AtomicReference<>();
		filter.filter(allowedEx, ex -> DataBufferUtils.join(ex.getRequest().getBody())
			.doOnNext(buf -> {
				try {
					byte[] bytes = new byte[buf.readableByteCount()];
					buf.read(bytes);
					downstreamBody.set(new String(bytes, StandardCharsets.UTF_8));
				} finally {
					DataBufferUtils.release(buf);
				}
			})
			.then()
		).block();
		assertEquals(allowedPayload, downstreamBody.get(), "Downstream service must receive exact cached JSON body");

		// Disallowed tradeAccountId in JSON body (even if query param supplies allowed accountId) -> 403
		String wrongAccountPayload = "{\"tradeAccountId\":99999,\"symbol\":\"EURUSD\",\"buySell\":\"BUY\",\"type\":\"MARKET_ORDER\"}";
		MockServerWebExchange wrongAccountEx = buildJsonPostExchange("/trade-core/coreApi/orders/createOrder?tradeAccountId=10001", TRADING_RAW_KEY, wrongAccountPayload);
		AtomicBoolean called = new AtomicBoolean();
		filter.filter(wrongAccountEx, ex -> { called.set(true); return Mono.empty(); }).block();
		assertFalse(called.get());
		assertEquals(HttpStatus.FORBIDDEN, wrongAccountEx.getResponse().getStatusCode());

		// Disallowed order type LIMIT_BUY_ORDER in JSON body -> 403
		String wrongOrderTypePayload = "{\"tradeAccountId\":10001,\"symbol\":\"EURUSD\",\"buySell\":\"BUY\",\"type\":\"LIMIT_BUY_ORDER\"}";
		MockServerWebExchange wrongTypeEx = buildJsonPostExchange("/trade-core/coreApi/orders/createOrder", TRADING_RAW_KEY, wrongOrderTypePayload);
		filter.filter(wrongTypeEx, ex -> { called.set(true); return Mono.empty(); }).block();
		assertFalse(called.get());
		assertEquals(HttpStatus.FORBIDDEN, wrongTypeEx.getResponse().getStatusCode());

		// Malformed JSON body on inspected write endpoint fails closed with 400
		MockServerWebExchange malformedEx = buildJsonPostExchange("/trade-core/coreApi/orders/createOrder", TRADING_RAW_KEY, "{not-valid-json");
		filter.filter(malformedEx, ex -> { called.set(true); return Mono.empty(); }).block();
		assertFalse(called.get());
		assertEquals(HttpStatus.BAD_REQUEST, malformedEx.getResponse().getStatusCode());

		// Manager key excluded account in JSON body of /coreApi/account/recharge -> 403
		ApiKeyAuthSpec manager = managerSpec();
		manager.setActionPermissions(Map.of("account", List.of("VIEW", "EDIT")));
		manager.setExcludedAccountIds(List.of("777"));
		ApiKeyGatewayFilter managerFilter = filterWithSpecs(Map.of(MANAGER_RAW_KEY, manager), null);
		MockServerWebExchange rechargeEx = buildJsonPostExchange("/trade-core/coreApi/account/recharge", MANAGER_RAW_KEY, "{\"accountId\":777,\"money\":100}");
		managerFilter.filter(rechargeEx, ex -> { called.set(true); return Mono.empty(); }).block();
		assertFalse(called.get());
		assertEquals(HttpStatus.FORBIDDEN, rechargeEx.getResponse().getStatusCode());
	}

	@Test
	void blocksHttpParameterPollutionInQueryParamsForAccountScope() throws Exception {
		ApiKeyAuthSpec trading = ApiKeyAuthSpec.builder()
			.keyId("200003")
			.tenantId("000000")
			.name("Scoped Query Bot")
			.keyType("TRADING")
			.status("ENABLED")
			.allowTradeRequest(true)
			.allowedAccountIds(List.of("10001"))
			.excludedAccountIds(List.of("99999"))
			.tradeInstructions(List.of("OPEN", "CLOSE"))
			.orderTypes(List.of("BUY", "SELL"))
			.build();
		ApiKeyGatewayFilter filter = filterWithSpecs(Map.of(TRADING_RAW_KEY, trading), null);

		// Duplicate parameter carrying allowed + excluded/unauthorized account ID must be rejected
		assertForbidden(filter, HttpMethod.GET,
			"/trade-core/coreApi/orders/orderPage?accountId=10001&accountId=99999",
			TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.GET,
			"/trade-core/coreApi/orders/orderPage?tradeAccountId=10001&tradeAccountId=20000",
			TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.GET,
			"/trade-core/coreApi/orders/orderPage?accountId=&accountId=99999",
			TRADING_RAW_KEY, null);
		assertForbidden(filter, HttpMethod.GET,
			"/trade-core/coreApi/orders/orderPage?accountId=10001&accountid=99999",
			TRADING_RAW_KEY, null);

		// Duplicate parameter with only allowed account ID still passes
		assertAllowed(filter, HttpMethod.GET,
			"/trade-core/coreApi/orders/orderPage?accountId=10001&accountId=10001",
			TRADING_RAW_KEY, null);
	}

	private static MockServerWebExchange buildJsonPostExchange(String originalPathWithQuery, String rawKey, String jsonBody) {
		String[] split = originalPathWithQuery.split("\\?", 2);
		String originalPath = split[0];
		String query = split.length > 1 ? "?" + split[1] : "";
		String strippedPath = originalPath.replaceFirst("^/[^/]+", "");
		if (strippedPath.isEmpty()) {
			strippedPath = "/";
		}
		MockServerHttpRequest req = MockServerHttpRequest.post("http://localhost" + strippedPath + query)
			.header("X-API-Key", rawKey)
			.contentType(MediaType.APPLICATION_JSON)
			.body(jsonBody);
		return gatewayExchange(req, originalPath);
	}

	private ApiKeyGatewayFilter filterWithSpecs(Map<String, ApiKeyAuthSpec> rawKeyToSpec, WebClient webClient) throws Exception {
		@SuppressWarnings("unchecked")
		ReactiveValueOperations<String, String> valueOps = mock(ReactiveValueOperations.class);
		ReactiveStringRedisTemplate redis = mock(ReactiveStringRedisTemplate.class);
		when(redis.opsForValue()).thenReturn(valueOps);
		when(valueOps.get(anyString())).thenReturn(Mono.empty());
		for (Map.Entry<String, ApiKeyAuthSpec> entry : rawKeyToSpec.entrySet()) {
			String key = ApiKeyRedisKeys.redisKey(ApiKeyRedisKeys.sha256Hex(entry.getKey()));
			when(valueOps.get(key)).thenReturn(Mono.just(objectMapper.writeValueAsString(entry.getValue())));
		}
		return new ApiKeyGatewayFilter(redis, webClient, objectMapper, jwtProperties);
	}

	private static ApiKeyAuthSpec managerSpec() {
		return ApiKeyAuthSpec.builder()
			.keyId("100001")
			.tenantId("000000")
			.name("Ops Agent")
			.keyType("MANAGER")
			.status("ENABLED")
			.allowTradeRequest(true)
			.allowCreateAccount(false)
			.restrictSpecificAccounts(false)
			.accountGroupScope("*")
			.allowedAccountIds(List.of())
			.excludedAccountIds(List.of())
			.symbolGroupScope("*")
			.actionPermissions(Map.of(
				"customer", List.of("VIEW", "EDIT"),
				"order", List.of("VIEW", "EDIT"),
				"security", List.of("VIEW")
			))
			.ipWhitelist(List.of())
			.build();
	}

	private void assertAllowed(ApiKeyGatewayFilter filter, HttpMethod method, String originalPathWithQuery, String rawKey, Map<String, String> extraHeaders) {
		MockServerWebExchange ex = buildExchange(method, originalPathWithQuery, rawKey, extraHeaders);
		AtomicBoolean passed = new AtomicBoolean();
		filter.filter(ex, e -> { passed.set(true); return Mono.empty(); }).block();
		assertTrue(passed.get(), "Expected ALLOW for " + method + " " + originalPathWithQuery + ", got status=" + ex.getResponse().getStatusCode());
	}

	private void assertForbidden(ApiKeyGatewayFilter filter, HttpMethod method, String originalPathWithQuery, String rawKey, Map<String, String> extraHeaders) throws Exception {
		MockServerWebExchange ex = buildExchange(method, originalPathWithQuery, rawKey, extraHeaders);
		AtomicBoolean passed = new AtomicBoolean();
		filter.filter(ex, e -> { passed.set(true); return Mono.empty(); }).block();
		assertFalse(passed.get(), "Expected FORBIDDEN for " + method + " " + originalPathWithQuery);
		assertEquals(HttpStatus.FORBIDDEN, ex.getResponse().getStatusCode());
		assertTrue(responseJson(ex).path("msg").asText().contains("权限不足"));
	}

	private static MockServerWebExchange buildExchange(HttpMethod method, String originalPathWithQuery, String rawKey, Map<String, String> extraHeaders) {
		String[] split = originalPathWithQuery.split("\\?", 2);
		String originalPath = split[0];
		String query = split.length > 1 ? "?" + split[1] : "";
		String strippedPath = originalPath.replaceFirst("^/[^/]+", "");
		if (strippedPath.isEmpty()) {
			strippedPath = "/";
		}
		MockServerHttpRequest.BodyBuilder builder = MockServerHttpRequest.method(method, "http://localhost" + strippedPath + query)
			.header("X-API-Key", rawKey);
		if (extraHeaders != null) {
			extraHeaders.forEach(builder::header);
		}
		return gatewayExchange(builder.build(), originalPath);
	}

	private static MockServerWebExchange gatewayExchange(MockServerHttpRequest request, String originalPath) {
		MockServerWebExchange exchange = MockServerWebExchange.from(request);
		exchange.getAttributes().put(
			ServerWebExchangeUtils.GATEWAY_ORIGINAL_REQUEST_URL_ATTR,
			new LinkedHashSet<>(List.of(URI.create("http://localhost" + originalPath)))
		);
		return exchange;
	}

	private JsonNode responseJson(MockServerWebExchange exchange) throws Exception {
		String body = exchange.getResponse().getBodyAsString().block();
		assertNotNull(body);
		return objectMapper.readTree(body);
	}
}
