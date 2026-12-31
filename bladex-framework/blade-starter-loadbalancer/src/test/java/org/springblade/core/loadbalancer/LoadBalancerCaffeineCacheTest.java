package org.springblade.core.loadbalancer;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.cloud.loadbalancer.cache.CaffeineBasedLoadBalancerCacheManager;
import org.springframework.cloud.loadbalancer.config.LoadBalancerCacheAutoConfiguration;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@ExtendWith(OutputCaptureExtension.class)
class LoadBalancerCaffeineCacheTest {

	private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
		.withConfiguration(AutoConfigurations.of(LoadBalancerCacheAutoConfiguration.class));

	@Test
	void caffeineCacheManagerActivatesWithoutDefaultCacheWarn(CapturedOutput output) {
		contextRunner.run(context -> {
			assertNotNull(context.getBean(CaffeineBasedLoadBalancerCacheManager.class));
		});
		assertFalse(output.getAll().contains("Spring Cloud LoadBalancer is currently working with the default cache"));
	}
}
