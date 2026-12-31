package org.springblade.core.metrics.sentinel;

import com.alibaba.csp.sentinel.slots.block.flow.FlowException;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.Metrics;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@ExtendWith(OutputCaptureExtension.class)
class SentinelMetricsExtensionTest {

	private SimpleMeterRegistry registry;
	private SentinelMetricsExtension extension;

	@BeforeEach
	void setUp() {
		registry = new SimpleMeterRegistry();
		Metrics.addRegistry(registry);
		extension = new SentinelMetricsExtension();
	}

	@AfterEach
	void tearDown() {
		Metrics.removeRegistry(registry);
		registry.close();
	}

	@Test
	void threadGaugeTracksResourcesIndependentlyWithoutScrapeMutationOrDuplicateWarn(CapturedOutput output) {
		extension.increaseThreadNum("res-a");
		extension.increaseThreadNum("res-a");
		extension.increaseThreadNum("res-b");
		extension.decreaseThreadNum("res-a");

		Gauge gaugeA = registry.find(SentinelMetricsExtension.CURRENT_THREADS)
			.tag(SentinelMetricsExtension.DEFAULT_TAT_NAME, "res-a")
			.gauge();
		Gauge gaugeB = registry.find(SentinelMetricsExtension.CURRENT_THREADS)
			.tag(SentinelMetricsExtension.DEFAULT_TAT_NAME, "res-b")
			.gauge();

		assertNotNull(gaugeA);
		assertNotNull(gaugeB);
		// Repeated gauge reads (simulating Prometheus scrapes) must not mutate the thread counts.
		assertEquals(1.0, gaugeA.value());
		assertEquals(1.0, gaugeA.value());
		assertEquals(1.0, gaugeA.value());
		assertEquals(1.0, gaugeB.value());
		assertEquals(1.0, gaugeB.value());

		extension.decreaseThreadNum("res-a");
		extension.decreaseThreadNum("res-b");
		assertEquals(0.0, gaugeA.value());
		assertEquals(0.0, gaugeB.value());

		assertFalse(output.getAll().contains("This Gauge has been already registered"));
	}

	@Test
	void addBlockUsesExplicitTagKeysAndHandlesNullFields() {
		FlowException ex = new FlowException("default");
		extension.addBlock("order-create", 2, null, ex);

		Counter counter = registry.find(SentinelMetricsExtension.BLOCK_REQUESTS_TOTAL)
			.tag(SentinelMetricsExtension.DEFAULT_TAT_NAME, "order-create")
			.tag("exception", "FlowException")
			.tag("ruleLimitApp", "default")
			.tag("origin", "")
			.counter();

		assertNotNull(counter);
		assertEquals(2.0, counter.count());
	}
}
