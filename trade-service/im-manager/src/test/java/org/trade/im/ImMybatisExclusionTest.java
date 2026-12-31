package org.trade.im;

import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ImMybatisExclusionTest {

	@Test
	void applicationYamlExcludesValidUnusedMybatisAutoConfigurations() throws Exception {
		List<PropertySource<?>> sources = new YamlPropertySourceLoader()
			.load("application", new ClassPathResource("application.yml"));
		List<String> excluded = new ArrayList<>();
		for (PropertySource<?> source : sources) {
			for (int i = 0; i < 16; i++) {
				Object value = source.getProperty("spring.autoconfigure.exclude[" + i + "]");
				if (value == null) break;
				excluded.add(value.toString());
			}
		}
		assertTrue(excluded.contains("com.baomidou.mybatisplus.autoconfigure.MybatisPlusAutoConfiguration"));
		assertTrue(excluded.contains("org.springblade.core.mp.config.MybatisPlusConfiguration"));

		Set<String> registeredAutoConfigs = loadRegisteredAutoConfigurations();
		for (String className : excluded) {
			assertDoesNotThrow(() -> Class.forName(className), "Excluded class must exist on classpath: " + className);
			assertTrue(registeredAutoConfigs.contains(className),
				"Excluded class must be a registered Spring Boot auto-configuration: " + className);
		}
	}

	private static Set<String> loadRegisteredAutoConfigurations() throws Exception {
		Set<String> registered = new HashSet<>();
		ClassLoader cl = Thread.currentThread().getContextClassLoader();
		Enumeration<URL> imports = cl.getResources("META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports");
		while (imports.hasMoreElements()) {
			try (BufferedReader reader = new BufferedReader(
				new InputStreamReader(imports.nextElement().openStream(), StandardCharsets.UTF_8))) {
				String line;
				while ((line = reader.readLine()) != null) {
					String trimmed = line.trim();
					if (!trimmed.isEmpty() && !trimmed.startsWith("#")) {
						registered.add(trimmed);
					}
				}
			}
		}
		return registered;
	}
}
