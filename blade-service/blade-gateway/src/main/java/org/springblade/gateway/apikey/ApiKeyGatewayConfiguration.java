package org.springblade.gateway.apikey;

import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.web.reactive.function.client.WebClient;

/**
 * Spring Cloud Gateway wiring for API Key runtime resolution and {@code /agent/v1/whoami} routing.
 */
@Configuration(proxyBeanMethods = false)
public class ApiKeyGatewayConfiguration {

	public static final String API_KEY_WEB_CLIENT_BUILDER = "apiKeyLoadBalancedWebClientBuilder";

	@Bean(name = API_KEY_WEB_CLIENT_BUILDER)
	@LoadBalanced
	public WebClient.Builder apiKeyLoadBalancedWebClientBuilder() {
		return WebClient.builder();
	}

	/**
	 * Routes {@code GET/HEAD /agent/v1/whoami} into the Gateway GlobalFilter chain so
	 * {@link ApiKeyGatewayFilter} enforces API Key auth, CIDR whitelist, and returns the
	 * self-check JSON payload directly from the gateway without contacting any upstream.
	 */
	@Bean
	public RouteLocator agentWhoamiRouteLocator(RouteLocatorBuilder builder) {
		return builder.routes()
			.route("lex-agent-whoami", route -> route
				.path(AgentOpenApiHandler.WHOAMI_PATH)
				.and()
				.method(HttpMethod.GET, HttpMethod.HEAD)
				.uri("no://op"))
			.build();
	}
}
