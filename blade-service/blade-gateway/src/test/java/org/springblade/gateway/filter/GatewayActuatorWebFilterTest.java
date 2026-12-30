package org.springblade.gateway.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GatewayActuatorWebFilterTest {

	private final GatewayActuatorWebFilter filter = new GatewayActuatorWebFilter(new ObjectMapper());

	@Test
	void blocksGatewayActuatorIndexEnvAndMatrixBypassEvenFromLoopback() {
		for (String path : new String[]{
			"/actuator",
			"/actuator/",
			"/actuator/env",
			"/actuator/beans",
			"/actuator;a=1/env",
			"/actuator/health/../env"
		}) {
			AtomicBoolean passed = new AtomicBoolean(false);
			MockServerWebExchange exchange = MockServerWebExchange.from(
				MockServerHttpRequest.get(path)
					.remoteAddress(new InetSocketAddress("127.0.0.1", 12345))
			);
			WebFilterChain chain = ex -> {
				passed.set(true);
				return Mono.empty();
			};
			filter.filter(exchange, chain).block();
			assertFalse(passed.get(), "Expected blocked: " + path);
			assertEquals(HttpStatus.FORBIDDEN, exchange.getResponse().getStatusCode(), "Expected 403: " + path);
		}
	}

	@Test
	void allowsDirectLoopbackHealthCheckButBlocksExternalOrForwardedHealthCheck() {
		AtomicBoolean localPassed = new AtomicBoolean(false);
		MockServerWebExchange localExchange = MockServerWebExchange.from(
			MockServerHttpRequest.get("/actuator/health")
				.remoteAddress(new InetSocketAddress("127.0.0.1", 12345))
		);
		filter.filter(localExchange, ex -> {
			localPassed.set(true);
			return Mono.empty();
		}).block();
		assertTrue(localPassed.get(), "Direct loopback health probe must remain allowed");

		AtomicBoolean forwardedPassed = new AtomicBoolean(false);
		MockServerWebExchange forwardedExchange = MockServerWebExchange.from(
			MockServerHttpRequest.get("/actuator/health")
				.remoteAddress(new InetSocketAddress("127.0.0.1", 12345))
				.header("X-Forwarded-For", "1.2.3.4")
		);
		filter.filter(forwardedExchange, ex -> {
			forwardedPassed.set(true);
			return Mono.empty();
		}).block();
		assertFalse(forwardedPassed.get(), "Forwarded health probe must be blocked");
		assertEquals(HttpStatus.FORBIDDEN, forwardedExchange.getResponse().getStatusCode());

		AtomicBoolean remotePassed = new AtomicBoolean(false);
		MockServerWebExchange remoteExchange = MockServerWebExchange.from(
			MockServerHttpRequest.get("/actuator/health")
				.remoteAddress(new InetSocketAddress("172.18.0.1", 12345))
		);
		filter.filter(remoteExchange, ex -> {
			remotePassed.set(true);
			return Mono.empty();
		}).block();
		assertFalse(remotePassed.get(), "Non-loopback health probe must be blocked");
		assertEquals(HttpStatus.FORBIDDEN, remoteExchange.getResponse().getStatusCode());
	}
}
