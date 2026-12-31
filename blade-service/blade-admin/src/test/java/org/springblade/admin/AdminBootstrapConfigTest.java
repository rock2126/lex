package org.springblade.admin;

import com.github.benmanes.caffeine.cache.Caffeine;
import de.codecentric.boot.admin.server.config.AdminServerProperties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.core.env.PropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;

import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

class AdminBootstrapConfigTest {

	@Test
	void bootstrapConfiguresMonitorTimeoutsDisablesThymeleafCheckAndDropsUndertow() throws Exception {
		List<PropertySource<?>> sources = new YamlPropertySourceLoader()
			.load("bootstrap", new ClassPathResource("bootstrap.yml"));
		StandardEnvironment environment = new StandardEnvironment();
		for (PropertySource<?> source : sources) {
			environment.getPropertySources().addLast(source);
		}

		assertNull(environment.getProperty("server.undertow.threads.io"));
		assertNull(environment.getProperty("server.undertow.threads.worker"));
		assertNull(environment.getProperty("server.undertow.buffer-size"));
		assertFalse(environment.getProperty("spring.thymeleaf.check-template-location", Boolean.class, true));

		AdminServerProperties properties = Binder.get(environment)
			.bind("spring.boot.admin", AdminServerProperties.class)
			.get();
		AdminServerProperties.MonitorProperties monitor = properties.getMonitor();
		assertEquals(Duration.ofSeconds(30), monitor.getStatusInterval());
		assertEquals(Duration.ofSeconds(30), monitor.getStatusLifetime());
		assertEquals(Duration.ofMinutes(1), monitor.getInfoInterval());
		assertEquals(Duration.ofMinutes(1), monitor.getInfoLifetime());
		assertEquals(Duration.ofSeconds(8), monitor.getDefaultTimeout());

		assertNull(environment.getProperty("spring.boot.admin.monitor.connect-timeout"));
		assertNull(environment.getProperty("spring.boot.admin.monitor.read-timeout"));
		assertNotNull(ConfigurationPropertySources.get(environment));
	}

	@Test
	void caffeineAndSpringCacheManagerArePresentForLoadBalancer() {
		assertNotNull(Caffeine.newBuilder());
		assertNotNull(new CaffeineCacheManager());
	}
}
