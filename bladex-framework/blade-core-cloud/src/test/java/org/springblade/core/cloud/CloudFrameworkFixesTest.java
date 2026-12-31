package org.springblade.core.cloud;

import io.undertow.connector.ByteBufferPool;
import io.undertow.server.DefaultByteBufferPool;
import io.undertow.servlet.api.DeploymentInfo;
import io.undertow.websockets.jsr.WebSocketDeploymentInfo;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springblade.core.cloud.feign.EnableBladeFeign;
import org.springblade.core.cloud.server.UndertowHttp2Configuration;
import org.springblade.core.launch.constant.AppConstant;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.web.embedded.undertow.UndertowDeploymentInfoCustomizer;
import org.springframework.boot.web.embedded.undertow.UndertowServletWebServerFactory;
import org.springframework.cloud.openfeign.EnableFeignClients;
import org.springframework.core.annotation.AnnotatedElementUtils;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;

@ExtendWith(OutputCaptureExtension.class)
class CloudFrameworkFixesTest {

	@EnableBladeFeign
	static class DefaultFeignApp {
	}

	@EnableBladeFeign(basePackages = {"org.example.custom"})
	static class CustomFeignApp {
	}

	@Test
	void enableBladeFeignUsesExplicitAliasForWithoutDeprecationWarn(CapturedOutput output) {
		EnableFeignClients defaultMerged = AnnotatedElementUtils.findMergedAnnotation(DefaultFeignApp.class, EnableFeignClients.class);
		assertNotNull(defaultMerged);
		assertArrayEquals(new String[]{AppConstant.BASE_PACKAGES}, defaultMerged.value());

		EnableFeignClients customMerged = AnnotatedElementUtils.findMergedAnnotation(CustomFeignApp.class, EnableFeignClients.class);
		assertNotNull(customMerged);
		assertArrayEquals(new String[]{"org.example.custom"}, customMerged.basePackages());

		assertFalse(output.getAll().contains("Support for convention-based annotation attribute overrides is deprecated"));
	}

	@Test
	void undertowWebSocketCustomizerConfiguresBufferPoolWithoutOverwritingCustomPool() {
		UndertowHttp2Configuration config = new UndertowHttp2Configuration();
		UndertowServletWebServerFactory factory = new UndertowServletWebServerFactory();
		config.undertowWebSocketDeploymentCustomizer().customize(factory);

		// Case 1: existing WebSocketDeploymentInfo without buffers (as added by Spring Boot's customizer)
		DeploymentInfo existingInfoDeployment = new DeploymentInfo();
		WebSocketDeploymentInfo existingWsInfo = new WebSocketDeploymentInfo();
		existingInfoDeployment.addServletContextAttribute(WebSocketDeploymentInfo.ATTRIBUTE_NAME, existingWsInfo);
		for (UndertowDeploymentInfoCustomizer customizer : factory.getDeploymentInfoCustomizers()) {
			customizer.customize(existingInfoDeployment);
		}
		assertSame(existingWsInfo, existingInfoDeployment.getServletContextAttributes().get(WebSocketDeploymentInfo.ATTRIBUTE_NAME));
		assertNotNull(existingWsInfo.getBuffers());

		// Case 2: absent WebSocketDeploymentInfo
		DeploymentInfo freshDeployment = new DeploymentInfo();
		for (UndertowDeploymentInfoCustomizer customizer : factory.getDeploymentInfoCustomizers()) {
			customizer.customize(freshDeployment);
		}
		WebSocketDeploymentInfo createdWsInfo = (WebSocketDeploymentInfo) freshDeployment.getServletContextAttributes()
			.get(WebSocketDeploymentInfo.ATTRIBUTE_NAME);
		assertNotNull(createdWsInfo);
		assertNotNull(createdWsInfo.getBuffers());

		// Case 3: custom buffer pool already set must be preserved
		DeploymentInfo customPoolDeployment = new DeploymentInfo();
		ByteBufferPool customPool = new DefaultByteBufferPool(false, 2048);
		WebSocketDeploymentInfo customWsInfo = new WebSocketDeploymentInfo().setBuffers(customPool);
		customPoolDeployment.addServletContextAttribute(WebSocketDeploymentInfo.ATTRIBUTE_NAME, customWsInfo);
		for (UndertowDeploymentInfoCustomizer customizer : factory.getDeploymentInfoCustomizers()) {
			customizer.customize(customPoolDeployment);
		}
		assertSame(customPool, customWsInfo.getBuffers());
	}
}
