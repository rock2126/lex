package org.springblade.core.boot;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springblade.core.launch.constant.TokenConstant;
import org.springblade.core.log.error.BladeRestExceptionTranslator;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.aspect.AuthAspect;
import org.springblade.core.secure.auth.AuthFun;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.support.StaticApplicationContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PreAuthResponseTest {
	@RestController
	static class ReportController {
		@GetMapping("/report")
		@PreAuth(menu = "payment:customer-report")
		public String report() {
			return "ok";
		}

		@GetMapping("/capabilities")
		@PreAuth("hasMenu('customer:list,customer:account')")
		public String capabilities() {
			return "ok";
		}
	}

	private MockMvc mvc() {
		AuthAspect aspect = new AuthAspect(mock(AuthFun.class));
		aspect.setApplicationContext(new StaticApplicationContext());
		AspectJProxyFactory proxy = new AspectJProxyFactory(new ReportController());
		proxy.addAspect(aspect);
		return MockMvcBuilders.standaloneSetup((Object) proxy.getProxy())
			.setControllerAdvice(new BladeRestExceptionTranslator(null, null)).build();
	}

	@Test
	@ExtendWith(OutputCaptureExtension.class)
	void deniedAuthenticatedRequestsReturnForbidden(CapturedOutput output) throws Exception {
		MockMvc mvc = mvc();
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::hasAuth).thenReturn(true);
			for (String path : new String[]{"/report", "/capabilities"}) {
				mvc.perform(get(path).header(TokenConstant.AUTH_HEADER, "private-header-marker")
					.param("detail", "private-param-marker"))
					.andExpect(status().isForbidden())
					.andExpect(jsonPath("$.code").value(403))
					.andExpect(jsonPath("$.success").value(false));
			}
		}
		assertFalse(output.getAll().contains("private-header-marker"));
		assertFalse(output.getAll().contains("private-param-marker"));
	}

	@Test
	void unauthenticatedRequestsRemainUnauthorized() throws Exception {
		try (var auth = mockStatic(AuthUtil.class)) {
			mvc().perform(get("/report")).andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.code").value(401));
		}
	}
}
