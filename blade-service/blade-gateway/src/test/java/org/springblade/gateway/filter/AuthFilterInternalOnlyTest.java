package org.springblade.gateway.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springblade.gateway.props.AuthProperties;
import org.springblade.gateway.provider.AuthProvider;
import org.springframework.cloud.gateway.support.ServerWebExchangeUtils;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AuthFilterInternalOnlyTest {

	private final AuthFilter filter = new AuthFilter(new AuthProperties(), new ObjectMapper(), null, null);

	@Test
	void blocksInternalAgentFeignEndpointsFromExternalAccess() {
		assertTrue(filter.isInternalOnly("/trade-agent/agent/getUserInfo/getUserAccount"));
		assertTrue(filter.isInternalOnly("/trade-agent/agent/getUserInfo/getUserInfo"));
		assertTrue(filter.isInternalOnly("/agent/getUserInfo/getUserAccount"));
		assertTrue(filter.isInternalOnly("/internal/manager-api-key/resolve"));
		assertTrue(filter.isInternalOnly("/blade-system/internal/manager-api-key/resolve"));
		assertTrue(filter.isInternalOnly("/tradeMarket/hedge/submit"));
		assertTrue(filter.isInternalOnly("/trade-market/tradeMarket/hedge/submit"));
	}

	@Test
	void blocksActuatorAllFeignEndpointsPriceSendAndHedgePaths() {
		for (String path : List.of(
			"/actuator/health",
			"/actuator/env",
			"/blade-auth/actuator/prometheus",
			"/trade-core/actuator/beans",
			"/crmFeign/client/info",
			"/trade-crm/crmFeign/client/info",
			"/coreFeign/account/getAccount",
			"/trade-core/coreFeign/account/getAccount",
			"/marketFeign/symbol/price",
			"/trade-market/marketFeign/symbol/price",
			"/paymentFeign/order/status",
			"/trade-payment/paymentFeign/order/status",
			"/socialFeign/signal/list",
			"/trade-social/socialFeign/signal/list",
			"/agentFeign/commission/calc",
			"/trade-agent/agentFeign/commission/calc",
			"/listenerFeign/event/push",
			"/trade-listener/listenerFeign/event/push",
			"/priceSend/push",
			"/trade-market/priceSend/push",
			"/api/tradeMarket/hedge/submit",
			"/api/trade-market/tradeMarket/hedge/submit"
		)) {
			assertTrue(filter.isInternalOnly(path), "Expected internal-only block for " + path);
		}
	}

	@Test
	void stripsMatrixParametersToPreventInternalOnlySkipAndTwoFactorBypass() {
		for (String matrixBypassPath : List.of(
			"/trade-core/coreFeign;a=1/account/getAccount",
			"/trade-crm/crmFeign;v=2;foo=bar/client/info",
			"/blade-auth/actuator;x=1/env",
			"/;a=1/actuator/env",
			"/trade-market/priceSend;k=v/push",
			"/trade-market/tradeMarket;a=1/hedge/submit",
			"/blade-system/internal;a=1/manager-api-key/resolve"
		)) {
			assertTrue(filter.isInternalOnly(matrixBypassPath), "Matrix bypass must be blocked: " + matrixBypassPath);

			MockServerWebExchange ex = MockServerWebExchange.from(
				MockServerHttpRequest.get("http://localhost" + matrixBypassPath).build()
			);
			ex.getAttributes().put(
				ServerWebExchangeUtils.GATEWAY_ORIGINAL_REQUEST_URL_ATTR,
				new LinkedHashSet<>(List.of(URI.create("http://localhost" + matrixBypassPath)))
			);
			AtomicBoolean passed = new AtomicBoolean();
			filter.filter(ex, ignored -> { passed.set(true); return Mono.empty(); }).block();
			assertFalse(passed.get(), "Gateway filter must reject " + matrixBypassPath);
			assertEquals(HttpStatus.FORBIDDEN, ex.getResponse().getStatusCode());
		}

		// Matrix + dot-dot traversal must never match skip or 2FA allowlist
		assertFalse(filter.isSkip("/trade-crm/crmClient/public;a=1/../../crmApi/client/page"));
		assertFalse(filter.isSkip("/trade-core/coreApi/public/..;a=1/orders/createOrder"));
		assertFalse(filter.isAllowedDuringTwoFactor("/blade-auth/oauth/logout;a=1/../../blade-system/user/info"));
	}

	@Test
	void actuatorAndClearCacheAreRemovedFromDefaultSkipUrls() {
		assertFalse(AuthProvider.getDefaultSkipUrl().contains("/actuator/**"));
		assertFalse(AuthProvider.getDefaultSkipUrl().contains("/oauth/clear-cache/**"));
		assertFalse(filter.isSkip("/actuator/env"));
		assertFalse(filter.isSkip("/oauth/clear-cache"));
		assertFalse(filter.isSkip("/blade-auth/oauth/clear-cache"));

		MockServerWebExchange clearCacheEx = MockServerWebExchange.from(
			MockServerHttpRequest.get("http://localhost/oauth/clear-cache").build()
		);
		clearCacheEx.getAttributes().put(
			ServerWebExchangeUtils.GATEWAY_ORIGINAL_REQUEST_URL_ATTR,
			new LinkedHashSet<>(List.of(URI.create("http://localhost/blade-auth/oauth/clear-cache")))
		);
		AtomicBoolean passed = new AtomicBoolean();
		filter.filter(clearCacheEx, ignored -> { passed.set(true); return Mono.empty(); }).block();
		assertFalse(passed.get());
		assertEquals(HttpStatus.UNAUTHORIZED, clearCacheEx.getResponse().getStatusCode());
	}

	@Test
	void doesNotBlockPublicOrBusinessEndpoints() {
		assertFalse(filter.isInternalOnly("/trade-agent/agent/user/login"));
		assertFalse(filter.isInternalOnly("/trade-agent/agent/users/getUserInfo"));
		assertFalse(filter.isInternalOnly("/trade-agent/agentApi/users/page"));
		assertFalse(filter.isInternalOnly(null));
		assertFalse(filter.isInternalOnly(""));
	}
}
