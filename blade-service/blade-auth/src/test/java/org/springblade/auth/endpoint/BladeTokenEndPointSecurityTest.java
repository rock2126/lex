package org.springblade.auth.endpoint;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springblade.auth.exception.AuthExceptionTranslator;
import org.springblade.core.cache.utils.CacheUtil;
import org.springblade.core.jwt.props.JwtProperties;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.times;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class BladeTokenEndPointSecurityTest {

	private MockMvc mockMvc;

	@BeforeEach
	void setUp() {
		BladeTokenEndPoint endpoint = new BladeTokenEndPoint(mock(BladeRedis.class), new JwtProperties());
		mockMvc = MockMvcBuilders.standaloneSetup(endpoint)
			.setControllerAdvice(new AuthExceptionTranslator())
			.build();
	}

	@Test
	void clearCacheRejectsAnonymousAndNonAdminUsersWith403() throws Exception {
		// Anonymous user
		try (MockedStatic<AuthUtil> authUtil = mockStatic(AuthUtil.class);
			 MockedStatic<CacheUtil> cacheUtil = mockStatic(CacheUtil.class)) {
			authUtil.when(AuthUtil::getUser).thenReturn(null);

			mockMvc.perform(get("/oauth/clear-cache"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value(403))
				.andExpect(jsonPath("$.success").value(false));

			cacheUtil.verifyNoInteractions();
		}

		// Non-admin roles including substring traps like "subadmin"
		for (String roleName : new String[]{"client", "agent", "user", "subadmin", ""}) {
			BladeUser nonAdmin = new BladeUser();
			nonAdmin.setRoleName(roleName);
			assertFalse(BladeTokenEndPoint.hasAdminRole(nonAdmin), "Role must be rejected: " + roleName);

			try (MockedStatic<AuthUtil> authUtil = mockStatic(AuthUtil.class);
				 MockedStatic<CacheUtil> cacheUtil = mockStatic(CacheUtil.class)) {
				authUtil.when(AuthUtil::getUser).thenReturn(nonAdmin);

				mockMvc.perform(get("/oauth/clear-cache"))
					.andExpect(status().isForbidden())
					.andExpect(jsonPath("$.code").value(403))
					.andExpect(jsonPath("$.success").value(false));

				cacheUtil.verifyNoInteractions();
			}
		}
	}

	@Test
	void clearCacheAllowsAdminAndAdministratorRoles() throws Exception {
		for (String roleName : new String[]{"admin", "administrator", "user,admin"}) {
			BladeUser adminUser = new BladeUser();
			adminUser.setRoleName(roleName);
			assertTrue(BladeTokenEndPoint.hasAdminRole(adminUser), "Role must be allowed: " + roleName);

			try (MockedStatic<AuthUtil> authUtil = mockStatic(AuthUtil.class);
				 MockedStatic<CacheUtil> cacheUtil = mockStatic(CacheUtil.class)) {
				authUtil.when(AuthUtil::getUser).thenReturn(adminUser);

				mockMvc.perform(get("/oauth/clear-cache"))
					.andExpect(status().isOk())
					.andExpect(jsonPath("$.success").value("true"));

				cacheUtil.verify(() -> CacheUtil.clear(anyString()), times(8));
				cacheUtil.verify(() -> CacheUtil.clear(anyString(), any(Boolean.class)), times(4));
			}
		}
	}
}
