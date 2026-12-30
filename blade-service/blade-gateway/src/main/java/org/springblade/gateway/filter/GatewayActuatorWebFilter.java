package org.springblade.gateway.filter;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springblade.gateway.provider.ResponseProvider;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;

/**
 * Blocks external access to blade-gateway's own Spring Boot Actuator endpoints,
 * which bypass Spring Cloud Gateway GlobalFilters because they are served directly by WebFlux.
 * Only direct container-local health probes (/actuator/health) are allowed through.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class GatewayActuatorWebFilter implements WebFilter, Ordered {
	private final ObjectMapper objectMapper;

	@Override
	public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
		String rawPath = exchange.getRequest().getURI().getRawPath();
		String normalized = AuthFilter.sanitizePath(rawPath);
		if (isGatewayActuatorPath(normalized)) {
			if (isLocalHealthProbe(exchange, normalized)) {
				return chain.filter(exchange);
			}
			return forbidden(exchange.getResponse(), "禁止外部访问内部接口");
		}
		return chain.filter(exchange);
	}

	static boolean isGatewayActuatorPath(String normalizedPath) {
		if (normalizedPath == null || normalizedPath.isEmpty()) {
			return false;
		}
		return "/actuator".equals(normalizedPath) || normalizedPath.startsWith("/actuator/");
	}

	static boolean isLocalHealthProbe(ServerWebExchange exchange, String normalizedPath) {
		if (AuthFilter.containsDotDotSegment(normalizedPath)) {
			return false;
		}
		if (!"/actuator/health".equals(normalizedPath) && !normalizedPath.startsWith("/actuator/health/")) {
			return false;
		}
		if (exchange.getRequest().getHeaders().getFirst("X-Forwarded-For") != null
			|| exchange.getRequest().getHeaders().getFirst("X-Real-IP") != null) {
			return false;
		}
		InetSocketAddress remoteAddress = exchange.getRequest().getRemoteAddress();
		return remoteAddress != null
			&& remoteAddress.getAddress() != null
			&& remoteAddress.getAddress().isLoopbackAddress();
	}

	private Mono<Void> forbidden(ServerHttpResponse resp, String msg) {
		resp.setStatusCode(HttpStatus.FORBIDDEN);
		resp.getHeaders().add("Content-Type", "application/json;charset=UTF-8");
		String result = "";
		try {
			result = objectMapper.writeValueAsString(ResponseProvider.response(HttpStatus.FORBIDDEN.value(), msg));
		} catch (JsonProcessingException e) {
			log.error(e.getMessage(), e);
		}
		DataBuffer buffer = resp.bufferFactory().wrap(result.getBytes(StandardCharsets.UTF_8));
		return resp.writeWith(Flux.just(buffer));
	}

	@Override
	public int getOrder() {
		return Ordered.HIGHEST_PRECEDENCE;
	}
}
