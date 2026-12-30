package org.springblade.gateway.apikey;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springblade.common.apikey.ApiKeyAuthSpec;
import org.springblade.common.apikey.ApiKeyCidrMatcher;
import org.springblade.common.apikey.ApiKeyRedisKeys;
import org.springblade.common.apikey.ApiKeyRoutePolicy;
import org.springblade.core.jwt.JwtUtil;
import org.springblade.core.jwt.props.JwtProperties;
import org.springblade.core.launch.constant.TokenConstant;
import org.springblade.gateway.filter.AuthFilter;
import org.springblade.gateway.provider.AuthProvider;
import org.springblade.gateway.provider.RequestProvider;
import org.springblade.gateway.provider.ResponseProvider;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpRequestDecorator;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Runtime API Key authentication, CIDR whitelist, 18-module/Trading policy enforcement,
 * {@code GET /agent/v1/whoami} handler, and short-lived ephemeral BladeX JWT minter.
 *
 * Runs at order {@code -110} (after {@code RequestFilter} at {@code -1000}, before {@code AuthFilter} at {@code -100}).
 */
@Slf4j
@Component
public class ApiKeyGatewayFilter implements GlobalFilter, Ordered {

	public static final int FILTER_ORDER = -110;
	public static final String EPHEMERAL_CLIENT_ID = "lex-agent-api";
	public static final int EPHEMERAL_TOKEN_TTL_SECONDS = 60;
	public static final String DEFAULT_ADMIN_ROLE_ID = "1123598816738675201";
	public static final String DEFAULT_ADMIN_DEPT_ID = "1123598813738675201";
	public static final String INTERNAL_RESOLVE_URI = "http://blade-system/internal/manager-api-key/resolve?secretHash={secretHash}";

	private static final Duration REDIS_TIMEOUT = Duration.ofSeconds(2);
	private static final Duration RESOLVE_TIMEOUT = Duration.ofSeconds(3);
	private static final Duration CACHE_TTL = Duration.ofMinutes(10);
	private static final int MAX_INSPECTED_BODY_BYTES = 256 * 1024;
	private static final List<String> TRUSTED_PROXY_CIDRS = List.of(
		"127.0.0.0/8",
		"10.0.0.0/8",
		"172.16.0.0/12",
		"172.36.0.0/16",
		"192.168.0.0/16",
		"100.64.0.0/10",
		"169.254.0.0/16"
	);
	private static final String INVALID_API_KEY_MSG = "无效的 API Key";
	private static final String DEFAULT_TENANT_ID = "000000";

	private final ReactiveStringRedisTemplate redisTemplate;
	private final WebClient internalWebClient;
	private final ObjectMapper objectMapper;
	private final JwtProperties jwtProperties;

	@Autowired
	public ApiKeyGatewayFilter(
		ObjectProvider<ReactiveStringRedisTemplate> redisTemplateProvider,
		@Qualifier(ApiKeyGatewayConfiguration.API_KEY_WEB_CLIENT_BUILDER)
		ObjectProvider<WebClient.Builder> webClientBuilderProvider,
		ObjectMapper objectMapper,
		JwtProperties jwtProperties
	) {
		this.redisTemplate = redisTemplateProvider != null ? redisTemplateProvider.getIfAvailable() : null;
		WebClient.Builder builder = webClientBuilderProvider != null ? webClientBuilderProvider.getIfAvailable() : null;
		this.internalWebClient = builder != null ? builder.build() : WebClient.builder().build();
		this.objectMapper = objectMapper;
		this.jwtProperties = jwtProperties;
	}

	ApiKeyGatewayFilter(
		ReactiveStringRedisTemplate redisTemplate,
		WebClient internalWebClient,
		ObjectMapper objectMapper,
		JwtProperties jwtProperties
	) {
		this.redisTemplate = redisTemplate;
		this.internalWebClient = internalWebClient;
		this.objectMapper = objectMapper;
		this.jwtProperties = jwtProperties;
	}

	@Override
	public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
		// Step 0 (ALWAYS): strip any inbound external X-Api-Key-* headers & clear auth attribute to prevent spoofing.
		ServerHttpRequest inboundRequest = exchange.getRequest();
		HttpHeaders inboundHeaders = inboundRequest.getHeaders();

		DetectedApiKey detected = detectApiKey(inboundHeaders);

		ServerHttpRequest sanitizedRequest = inboundRequest.mutate()
			.headers(ApiKeyGatewayFilter::stripSpoofedInternalHeaders)
			.build();
		ServerWebExchange mutatedExchange = exchange.mutate().request(sanitizedRequest).build();
		mutatedExchange.getAttributes().remove(AuthFilter.API_KEY_AUTHENTICATED_ATTR);

		String evalPath = resolveEvalPath(mutatedExchange);
		boolean isWhoami = isWhoamiPath(evalPath) || isWhoamiPath(sanitizedRequest.getURI().getRawPath());

		// Step 1: If no external API Key is present, delegate normal CRM JWT & Basic auth untouched.
		if (detected == null) {
			if (isWhoami) {
				return writeError(mutatedExchange.getResponse(), HttpStatus.UNAUTHORIZED, INVALID_API_KEY_MSG);
			}
			return chain.filter(mutatedExchange);
		}

		if (!ApiKeyRedisKeys.isApiKeyToken(detected.rawKey())) {
			return writeError(mutatedExchange.getResponse(), HttpStatus.UNAUTHORIZED, INVALID_API_KEY_MSG);
		}

		// Step 2: SHA-256 hash lookup in Redis -> fallback to blade-system internal resolve (never log rawKey).
		String secretHash = ApiKeyRedisKeys.sha256Hex(detected.rawKey());

		return resolveSpec(secretHash)
			.switchIfEmpty(Mono.defer(() -> {
				return writeError(mutatedExchange.getResponse(), HttpStatus.UNAUTHORIZED, INVALID_API_KEY_MSG)
					.then(Mono.empty());
			}))
			.flatMap(spec -> enforceAndDispatch(mutatedExchange, chain, spec, detected.fromAuthorizationHeader(), evalPath, isWhoami));
	}

	private Mono<Void> enforceAndDispatch(
		ServerWebExchange exchange,
		GatewayFilterChain chain,
		ApiKeyAuthSpec spec,
		boolean fromAuthorizationHeader,
		String evalPath,
		boolean isWhoami
	) {
		ServerHttpRequest request = exchange.getRequest();
		String method = request.getMethod() != null ? request.getMethod().name() : "";
		if (!isWhoami && ApiKeyRoutePolicy.requiresBodyInspection(method, evalPath)) {
			return readBodyForInspection(request)
				.flatMap(cachedBody -> {
					if (cachedBody.tooLarge()) {
						return writeError(exchange.getResponse(), HttpStatus.PAYLOAD_TOO_LARGE, "请求体超过安全校验大小限制");
					}
					Map<String, String> bodyParams = null;
					if (cachedBody.bytes().length > 0) {
						bodyParams = parseInspectableBodyParams(cachedBody.bytes());
						if (bodyParams == null) {
							return writeError(exchange.getResponse(), HttpStatus.BAD_REQUEST, "请求体 JSON 格式非法");
						}
					}
					return evaluateAndForward(exchange, chain, spec, fromAuthorizationHeader, evalPath, false, bodyParams, cachedBody.bytes());
				});
		}
		return evaluateAndForward(exchange, chain, spec, fromAuthorizationHeader, evalPath, isWhoami, null, null);
	}

	private Mono<Void> evaluateAndForward(
		ServerWebExchange exchange,
		GatewayFilterChain chain,
		ApiKeyAuthSpec spec,
		boolean fromAuthorizationHeader,
		String evalPath,
		boolean isWhoami,
		Map<String, String> bodyParams,
		byte[] cachedBodyBytes
	) {
		ServerHttpRequest request = exchange.getRequest();
		String method = request.getMethod() != null ? request.getMethod().name() : "";
		String clientIp = extractClientIp(request);
		Map<String, String> queryParams = flattenQueryParams(request.getQueryParams());
		Map<String, String> headers = flattenHeaders(request.getHeaders());

		// Step 3: Evaluate status, CIDR IP whitelist, self-escalation block, 18-action matrix / Trading rules & account scope.
		ApiKeyRoutePolicy.Decision decision = ApiKeyRoutePolicy.evaluate(spec, method, evalPath, queryParams, headers, bodyParams, clientIp);
		if (!decision.allowed()) {
			HttpStatus status = HttpStatus.resolve(decision.httpStatus());
			if (status == null) {
				status = HttpStatus.FORBIDDEN;
			}
			return writeError(exchange.getResponse(), status, decision.reason());
		}

		// Step 4: Serve GET /agent/v1/whoami directly from gateway (never expose secret/hash/raw whitelist/webhook URL).
		if (isWhoami) {
			return writeWhoamiResponse(exchange.getResponse(), spec);
		}

		// Step 5: Mint short-lived (60s) standard BladeX JWT and inject trusted downstream headers.
		String tenantId = StringUtils.hasText(spec.getTenantId()) ? spec.getTenantId().trim() : DEFAULT_TENANT_ID;
		String ephemeralJwt = mintEphemeralJwt(spec, tenantId);

		ServerHttpRequest mutatedRequest = request.mutate()
			.headers(httpHeaders -> {
				stripSpoofedInternalHeaders(httpHeaders);
				// Never forward raw external API Key downstream (including dual X-API-Key + Authorization: Bearer lex_*).
				stripApiKeyCredentials(httpHeaders, fromAuthorizationHeader);
				httpHeaders.set(AuthProvider.AUTH_KEY, TokenConstant.BEARER + " " + ephemeralJwt);
				httpHeaders.set(TokenConstant.SECURE_HEADER, TokenConstant.SECURE_HEADER_VALUE);
				httpHeaders.set("Tenant-Id", tenantId);
				httpHeaders.set(ApiKeyRedisKeys.HEADER_KEY_ID, safeHeaderValue(spec.getKeyId()));
				httpHeaders.set(ApiKeyRedisKeys.HEADER_KEY_TYPE, safeHeaderValue(spec.getKeyType()));
				httpHeaders.set(ApiKeyRedisKeys.HEADER_KEY_TENANT, safeHeaderValue(tenantId));
				httpHeaders.set(ApiKeyRedisKeys.HEADER_KEY_NAME, safeHeaderValue(spec.getName()));
				httpHeaders.set(ApiKeyRedisKeys.HEADER_KEY_ALLOW_TRADE, String.valueOf(spec.isAllowTradeRequest()));
				if (StringUtils.hasText(spec.getAccountGroupScope())) {
					httpHeaders.set(ApiKeyRedisKeys.HEADER_KEY_SCOPE_GROUPS, safeHeaderValue(spec.getAccountGroupScope()));
				}
				if (spec.getAllowedAccountIds() != null && !spec.getAllowedAccountIds().isEmpty()) {
					httpHeaders.set(ApiKeyRedisKeys.HEADER_KEY_ALLOWED_ACCOUNTS, safeHeaderValue(String.join(",", spec.getAllowedAccountIds())));
				}
				if (spec.getExcludedAccountIds() != null && !spec.getExcludedAccountIds().isEmpty()) {
					httpHeaders.set(ApiKeyRedisKeys.HEADER_KEY_EXCLUDED_ACCOUNTS, safeHeaderValue(String.join(",", spec.getExcludedAccountIds())));
				}
				if (cachedBodyBytes != null) {
					httpHeaders.remove(HttpHeaders.TRANSFER_ENCODING);
					httpHeaders.setContentLength(cachedBodyBytes.length);
				}
			})
			.build();

		ServerHttpRequest downstreamRequest = cachedBodyBytes != null
			? wrapCachedBody(mutatedRequest, exchange.getResponse(), cachedBodyBytes)
			: mutatedRequest;

		ServerWebExchange authenticatedExchange = exchange.mutate().request(downstreamRequest).build();
		authenticatedExchange.getAttributes().put(AuthFilter.API_KEY_AUTHENTICATED_ATTR, Boolean.TRUE);
		return chain.filter(authenticatedExchange);
	}

	private Mono<CachedBody> readBodyForInspection(ServerHttpRequest request) {
		long contentLength = request.getHeaders().getContentLength();
		if (contentLength > MAX_INSPECTED_BODY_BYTES) {
			return Mono.just(new CachedBody(new byte[0], true));
		}
		return DataBufferUtils.join(request.getBody(), MAX_INSPECTED_BODY_BYTES)
			.map(dataBuffer -> {
				try {
					int readable = dataBuffer.readableByteCount();
					byte[] bytes = new byte[readable];
					dataBuffer.read(bytes);
					return new CachedBody(bytes, false);
				} finally {
					DataBufferUtils.release(dataBuffer);
				}
			})
			.defaultIfEmpty(new CachedBody(new byte[0], false))
			.onErrorResume(org.springframework.core.io.buffer.DataBufferLimitException.class,
				ex -> Mono.just(new CachedBody(new byte[0], true)));
	}

	private Map<String, String> parseInspectableBodyParams(byte[] bodyBytes) {
		try {
			JsonNode root = objectMapper.readTree(bodyBytes);
			if (root == null || !root.isObject()) {
				return null;
			}
			Map<String, String> params = new LinkedHashMap<>();
			Iterator<Map.Entry<String, JsonNode>> fields = root.fields();
			while (fields.hasNext()) {
				Map.Entry<String, JsonNode> entry = fields.next();
				JsonNode value = entry.getValue();
				if (value == null || value.isNull()) {
					continue;
				}
				if (value.isValueNode()) {
					String text = value.asText();
					if (StringUtils.hasText(text)) {
						params.put(entry.getKey(), text.trim());
					}
				} else if (value.isArray()) {
					List<String> items = new java.util.ArrayList<>();
					for (JsonNode elem : value) {
						if (elem != null && elem.isValueNode()) {
							String text = elem.asText();
							if (StringUtils.hasText(text)) {
								items.add(text.trim());
							}
						}
					}
					if (!items.isEmpty()) {
						params.put(entry.getKey(), String.join(",", items));
					}
				}
			}
			return params;
		} catch (Exception ex) {
			return null;
		}
	}

	private static ServerHttpRequest wrapCachedBody(
		ServerHttpRequest request,
		ServerHttpResponse response,
		byte[] cachedBytes
	) {
		return new ServerHttpRequestDecorator(request) {
			@Override
			public Flux<DataBuffer> getBody() {
				return Flux.defer(() -> {
					if (cachedBytes.length == 0) {
						return Flux.empty();
					}
					return Flux.just(response.bufferFactory().wrap(cachedBytes));
				});
			}
		};
	}

	private Mono<ApiKeyAuthSpec> resolveSpec(String secretHash) {
		String redisKey = ApiKeyRedisKeys.redisKey(secretHash);
		Mono<ApiKeyAuthSpec> fromRedis = readFromRedis(redisKey);
		return fromRedis.switchIfEmpty(Mono.defer(() -> resolveFromSystemAndCache(secretHash, redisKey)));
	}

	private Mono<ApiKeyAuthSpec> readFromRedis(String redisKey) {
		if (redisTemplate == null) {
			return Mono.empty();
		}
		return redisTemplate.opsForValue().get(redisKey)
			.timeout(REDIS_TIMEOUT)
			.flatMap(json -> {
				ApiKeyAuthSpec parsed = parseSpec(json);
				return parsed != null ? Mono.just(parsed) : Mono.empty();
			})
			.onErrorResume(ex -> {
				log.warn("API Key Redis lookup failed, falling back to blade-system: {}", ex.getMessage());
				return Mono.empty();
			});
	}

	private Mono<ApiKeyAuthSpec> resolveFromSystemAndCache(String secretHash, String redisKey) {
		if (internalWebClient == null) {
			return Mono.empty();
		}
		String internalJwt = mintInternalResolverJwt();
		return internalWebClient.get()
			.uri(INTERNAL_RESOLVE_URI, secretHash)
			.header(AuthProvider.AUTH_KEY, TokenConstant.BEARER + " " + internalJwt)
			.header(TokenConstant.SECURE_HEADER, TokenConstant.SECURE_HEADER_VALUE)
			.header("Tenant-Id", DEFAULT_TENANT_ID)
			.accept(MediaType.APPLICATION_JSON)
			.retrieve()
			.bodyToMono(String.class)
			.timeout(RESOLVE_TIMEOUT)
			.flatMap(body -> {
				ApiKeyAuthSpec spec = parseResolveEnvelope(body);
				if (spec == null) {
					return Mono.empty();
				}
				return cacheSpecInRedis(redisKey, spec).thenReturn(spec);
			})
			.onErrorResume(ex -> {
				log.warn("API Key internal resolve failed: {}", ex.getMessage());
				return Mono.empty();
			});
	}

	private String mintInternalResolverJwt() {
		ApiKeyAuthSpec internalSpec = new ApiKeyAuthSpec();
		internalSpec.setKeyId("0");
		internalSpec.setTenantId(DEFAULT_TENANT_ID);
		internalSpec.setName("gateway-internal-resolver");
		internalSpec.setKeyType("INTERNAL");
		return mintEphemeralJwt(internalSpec, DEFAULT_TENANT_ID);
	}

	private Mono<Void> cacheSpecInRedis(String redisKey, ApiKeyAuthSpec spec) {
		if (redisTemplate == null) {
			return Mono.empty();
		}
		try {
			String serialized = objectMapper.writeValueAsString(spec);
			return redisTemplate.opsForValue().set(redisKey, serialized, CACHE_TTL)
				.timeout(REDIS_TIMEOUT)
				.then()
				.onErrorResume(ex -> {
					log.warn("API Key Redis cache-back failed: {}", ex.getMessage());
					return Mono.empty();
				});
		} catch (JsonProcessingException ex) {
			return Mono.empty();
		}
	}

	private ApiKeyAuthSpec parseSpec(String json) {
		if (!StringUtils.hasText(json)) {
			return null;
		}
		try {
			ApiKeyAuthSpec spec = objectMapper.readValue(json, ApiKeyAuthSpec.class);
			return (spec != null && StringUtils.hasText(spec.getKeyId())) ? spec : null;
		} catch (Exception ex) {
			log.warn("Failed to deserialize cached ApiKeyAuthSpec: {}", ex.getMessage());
			return null;
		}
	}

	private ApiKeyAuthSpec parseResolveEnvelope(String body) {
		if (!StringUtils.hasText(body)) {
			return null;
		}
		try {
			JsonNode root = objectMapper.readTree(body);
			if (root == null || !root.isObject()) {
				return null;
			}
			int code = root.path("code").asInt(-1);
			JsonNode data = root.get("data");
			if (code != 200 || data == null || data.isNull() || !data.isObject()) {
				return null;
			}
			ApiKeyAuthSpec spec = objectMapper.treeToValue(data, ApiKeyAuthSpec.class);
			return (spec != null && StringUtils.hasText(spec.getKeyId())) ? spec : null;
		} catch (Exception ex) {
			log.warn("Failed to parse internal API Key resolve response: {}", ex.getMessage());
			return null;
		}
	}

	String mintEphemeralJwt(ApiKeyAuthSpec spec, String tenantId) {
		Instant now = Instant.now();
		Instant exp = now.plus(EPHEMERAL_TOKEN_TTL_SECONDS, ChronoUnit.SECONDS);
		Instant nbf = now.minus(5, ChronoUnit.SECONDS);

		String name = StringUtils.hasText(spec.getName()) ? spec.getName() : "apikey";
		String account = "apikey:" + name;
		Object userIdClaim = parseLongOrString(spec.getKeyId());

		return Jwts.builder()
			.header().add("typ", "JWT").and()
			.id(UUID.randomUUID().toString())
			.issuer("bladex.cn")
			.audience().add("bladex").and()
			.issuedAt(Date.from(now))
			.notBefore(Date.from(nbf))
			.expiration(Date.from(exp))
			.claim(TokenConstant.TENANT_ID, tenantId)
			.claim(TokenConstant.USER_ID, userIdClaim)
			.claim(TokenConstant.ACCOUNT, account)
			.claim(TokenConstant.USER_NAME, account)
			.claim(TokenConstant.NICK_NAME, name)
			.claim(TokenConstant.ROLE_NAME, "administrator")
			.claim(TokenConstant.ROLE_ID, DEFAULT_ADMIN_ROLE_ID)
			.claim(TokenConstant.DEPT_ID, DEFAULT_ADMIN_DEPT_ID)
			.claim(TokenConstant.CLIENT_ID, EPHEMERAL_CLIENT_ID)
			.claim(TokenConstant.TOKEN_TYPE, TokenConstant.ACCESS_TOKEN)
			.claim("api_key_auth", true)
			.claim("api_key_type", spec.getKeyType())
			.signWith(resolveSigningKey())
			.compact();
	}

	private SecretKey resolveSigningKey() {
		if (JwtUtil.getJwtProperties() != null) {
			return JwtUtil.getSecretKey();
		}
		if (jwtProperties != null) {
			return Keys.hmacShaKeyFor(jwtProperties.getSignKey().getBytes(StandardCharsets.UTF_8));
		}
		throw new IllegalStateException("JWT signing key is not configured");
	}

	private static Object parseLongOrString(String keyId) {
		if (!StringUtils.hasText(keyId)) {
			return 0L;
		}
		try {
			return Long.parseLong(keyId.trim());
		} catch (NumberFormatException ex) {
			return keyId.trim();
		}
	}

	private Mono<Void> writeWhoamiResponse(ServerHttpResponse response, ApiKeyAuthSpec spec) {
		Map<String, Object> data = new LinkedHashMap<>();
		data.put("keyId", spec.getKeyId());
		data.put("tenantId", StringUtils.hasText(spec.getTenantId()) ? spec.getTenantId() : DEFAULT_TENANT_ID);
		data.put("name", spec.getName());
		data.put("keyType", spec.getKeyType());
		data.put("status", spec.getStatus());
		data.put("allowTradeRequest", spec.isAllowTradeRequest());
		data.put("allowCreateAccount", spec.isAllowCreateAccount());
		data.put("accountGroupScope", spec.getAccountGroupScope() != null ? spec.getAccountGroupScope() : "");
		data.put("allowedAccountIds", spec.getAllowedAccountIds() != null ? spec.getAllowedAccountIds() : List.of());
		data.put("excludedAccountIds", spec.getExcludedAccountIds() != null ? spec.getExcludedAccountIds() : List.of());
		data.put("symbolGroupScope", spec.getSymbolGroupScope() != null ? spec.getSymbolGroupScope() : "");
		data.put("defaultAccountGroup", spec.getDefaultAccountGroup() != null ? spec.getDefaultAccountGroup() : "");
		data.put("actionPermissions", spec.getActionPermissions() != null ? spec.getActionPermissions() : Map.of());
		data.put("tradeInstructions", spec.getTradeInstructions() != null ? spec.getTradeInstructions() : List.of());
		data.put("orderTypes", spec.getOrderTypes() != null ? spec.getOrderTypes() : List.of());
		data.put("ipWhitelistConfigured", spec.getIpWhitelist() != null && !spec.getIpWhitelist().isEmpty());
		data.put("webhookConfigured", StringUtils.hasText(spec.getWebhookUrl()));

		Map<String, Object> envelope = new LinkedHashMap<>();
		envelope.put("code", 200);
		envelope.put("success", true);
		envelope.put("msg", "操作成功");
		envelope.put("data", data);

		response.setStatusCode(HttpStatus.OK);
		response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
		response.getHeaders().setCacheControl("no-store");
		return writeJson(response, envelope);
	}

	private Mono<Void> writeError(ServerHttpResponse response, HttpStatus status, String message) {
		response.setStatusCode(status);
		response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
		Map<String, Object> payload = status == HttpStatus.UNAUTHORIZED
			? ResponseProvider.unAuth(message)
			: ResponseProvider.response(status.value(), message);
		return writeJson(response, payload);
	}

	private Mono<Void> writeJson(ServerHttpResponse response, Object payload) {
		byte[] bytes;
		try {
			bytes = objectMapper.writeValueAsBytes(payload);
		} catch (JsonProcessingException ex) {
			log.error("Failed to serialize API Key gateway response: {}", ex.getMessage());
			bytes = "{\"code\":500,\"msg\":\"Internal Server Error\",\"data\":null}".getBytes(StandardCharsets.UTF_8);
		}
		DataBuffer buffer = response.bufferFactory().wrap(bytes);
		return response.writeWith(Flux.just(buffer));
	}

	static DetectedApiKey detectApiKey(HttpHeaders headers) {
		String headerKey = headers.getFirst(ApiKeyRedisKeys.HEADER_API_KEY);
		if (StringUtils.hasText(headerKey)) {
			return new DetectedApiKey(headerKey.trim(), false);
		}
		String authHeader = headers.getFirst(HttpHeaders.AUTHORIZATION);
		if (StringUtils.hasText(authHeader)) {
			String trimmed = authHeader.trim();
			if (trimmed.length() > 7 && trimmed.substring(0, 7).equalsIgnoreCase("Bearer ")) {
				String token = trimmed.substring(7).trim();
				if (ApiKeyRedisKeys.isApiKeyToken(token)) {
					return new DetectedApiKey(token, true);
				}
			}
		}
		return null;
	}

	static void stripApiKeyCredentials(HttpHeaders headers, boolean fromAuthorizationHeader) {
		headers.remove(ApiKeyRedisKeys.HEADER_API_KEY);
		if (fromAuthorizationHeader || containsLexApiKeyAuthorization(headers.get(HttpHeaders.AUTHORIZATION))) {
			headers.remove(HttpHeaders.AUTHORIZATION);
		}
	}

	private static boolean containsLexApiKeyAuthorization(List<String> authValues) {
		if (authValues == null || authValues.isEmpty()) {
			return false;
		}
		for (String value : authValues) {
			if (!StringUtils.hasText(value)) {
				continue;
			}
			String trimmed = value.trim();
			if (ApiKeyRedisKeys.isApiKeyToken(trimmed)) {
				return true;
			}
			if (trimmed.length() > 7 && trimmed.substring(0, 7).equalsIgnoreCase("Bearer ")) {
				if (ApiKeyRedisKeys.isApiKeyToken(trimmed.substring(7).trim())) {
					return true;
				}
			}
		}
		return false;
	}

	static void stripSpoofedInternalHeaders(HttpHeaders headers) {
		List<String> toRemove = headers.keySet().stream()
			.filter(name -> name != null && name.toLowerCase(Locale.ROOT).startsWith(ApiKeyRedisKeys.INTERNAL_HEADER_PREFIX.toLowerCase(Locale.ROOT)))
			.toList();
		toRemove.forEach(headers::remove);
		ApiKeyRedisKeys.INTERNAL_HEADERS.forEach(headers::remove);
	}

	static String extractClientIp(ServerHttpRequest request) {
		InetSocketAddress remoteAddress = request.getRemoteAddress();
		String remoteIp = resolveRemoteIp(remoteAddress);

		// If the peer connected directly from a non-proxy public address, never trust client-supplied proxy headers.
		if (remoteIp != null && !isTrustedProxyAddress(remoteAddress, remoteIp)) {
			return remoteIp;
		}

		HttpHeaders headers = request.getHeaders();
		// Prefer Nginx-overwritten X-Real-IP ($remote_addr) over spoofable leftmost X-Forwarded-For hops.
		String xRealIp = headers.getFirst("X-Real-IP");
		if (StringUtils.hasText(xRealIp)) {
			return ApiKeyCidrMatcher.normalizeClientIp(xRealIp.trim());
		}

		if (remoteIp != null) {
			return remoteIp;
		}

		// Fallback only when both X-Real-IP and remoteAddress are absent: use rightmost hop appended by trusted proxy.
		String xff = headers.getFirst("X-Forwarded-For");
		if (StringUtils.hasText(xff)) {
			String[] hops = xff.split(",");
			for (int i = hops.length - 1; i >= 0; i--) {
				String candidate = hops[i].trim();
				if (StringUtils.hasText(candidate)) {
					return ApiKeyCidrMatcher.normalizeClientIp(candidate);
				}
			}
		}
		return null;
	}

	private static String resolveRemoteIp(InetSocketAddress remoteAddress) {
		if (remoteAddress == null) {
			return null;
		}
		if (remoteAddress.getAddress() != null) {
			return ApiKeyCidrMatcher.normalizeClientIp(remoteAddress.getAddress().getHostAddress());
		}
		if (StringUtils.hasText(remoteAddress.getHostString())) {
			return ApiKeyCidrMatcher.normalizeClientIp(remoteAddress.getHostString());
		}
		return null;
	}

	private static boolean isTrustedProxyAddress(InetSocketAddress remoteAddress, String normalizedIp) {
		if (StringUtils.hasText(normalizedIp) && ApiKeyCidrMatcher.isAllowed(normalizedIp, TRUSTED_PROXY_CIDRS)) {
			return true;
		}
		try {
			InetAddress addr = (remoteAddress != null && remoteAddress.getAddress() != null)
				? remoteAddress.getAddress()
				: InetAddress.getByName(normalizedIp);
			return addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress();
		} catch (Exception ex) {
			return false;
		}
	}

	private static String resolveEvalPath(ServerWebExchange exchange) {
		String originalUrl = RequestProvider.getOriginalRequestUrl(exchange);
		if (StringUtils.hasText(originalUrl)) {
			return originalUrl.split("\\?", 2)[0];
		}
		return exchange.getRequest().getURI().getRawPath();
	}

	private static boolean isWhoamiPath(String path) {
		if (!StringUtils.hasText(path)) {
			return false;
		}
		String normalized = path.trim();
		while (normalized.endsWith("/") && normalized.length() > 1) {
			normalized = normalized.substring(0, normalized.length() - 1);
		}
		return AgentOpenApiHandler.WHOAMI_PATH.equals(normalized)
			|| ("/api" + AgentOpenApiHandler.WHOAMI_PATH).equals(normalized);
	}

	static Map<String, String> flattenQueryParams(MultiValueMap<String, String> queryParams) {
		Map<String, String> flat = new LinkedHashMap<>();
		if (queryParams != null) {
			queryParams.forEach((k, v) -> {
				if (k != null && v != null && !v.isEmpty()) {
					String joined = v.stream()
						.filter(StringUtils::hasText)
						.map(String::trim)
						.collect(java.util.stream.Collectors.joining(","));
					if (!StringUtils.hasText(joined)) {
						return;
					}
					String existingKey = null;
					for (String key : flat.keySet()) {
						if (key.equalsIgnoreCase(k)) {
							existingKey = key;
							break;
						}
					}
					if (existingKey != null) {
						flat.put(existingKey, flat.get(existingKey) + "," + joined);
					} else {
						flat.put(k, joined);
					}
				}
			});
		}
		return flat;
	}

	private static Map<String, String> flattenHeaders(HttpHeaders headers) {
		Map<String, String> flat = new LinkedHashMap<>();
		if (headers != null) {
			headers.forEach((k, v) -> {
				if (k != null && v != null && !v.isEmpty()) {
					flat.put(k, v.get(0));
				}
			});
		}
		return flat;
	}

	private static String safeHeaderValue(String raw) {
		if (raw == null) {
			return "";
		}
		String cleaned = raw.replace("\r", "").replace("\n", "").trim();
		boolean asciiOnly = true;
		for (int i = 0; i < cleaned.length(); i++) {
			char c = cleaned.charAt(i);
			if (c < 0x20 || c > 0x7E) {
				asciiOnly = false;
				break;
			}
		}
		return asciiOnly ? cleaned : URLEncoder.encode(cleaned, StandardCharsets.UTF_8);
	}

	@Override
	public int getOrder() {
		return FILTER_ORDER;
	}

	record DetectedApiKey(String rawKey, boolean fromAuthorizationHeader) {
	}

	record CachedBody(byte[] bytes, boolean tooLarge) {
	}
}
