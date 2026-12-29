package org.springblade.auth.exception;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springblade.auth.endpoint.BladeTokenController;
import org.springblade.auth.service.BladeClientService;
import org.springblade.auth.service.BladeUserDetailsServiceImpl;
import org.springblade.auth.utils.TokenUtil;
import org.springblade.core.jwt.props.JwtProperties;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.social.props.SocialProperties;
import org.springblade.system.feign.IUserClient;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthExceptionTranslatorTest {

	private BladeClientService clientService;
	private BladeUserDetailsServiceImpl userDetailsService;
	private BladeRedis bladeRedis;
	private MockMvc mockMvc;

	@BeforeEach
	void setUp() {
		clientService = mock(BladeClientService.class);
		userDetailsService = mock(BladeUserDetailsServiceImpl.class);
		bladeRedis = mock(BladeRedis.class);
		BladeTokenController controller = new BladeTokenController(
			clientService,
			userDetailsService,
			bladeRedis,
			mock(IUserClient.class),
			new SocialProperties(),
			new JwtProperties()
		);
		mockMvc = MockMvcBuilders.standaloneSetup(controller)
			.setControllerAdvice(new AuthExceptionTranslator())
			.build();
	}

	private static String basicAuth(String clientId, String secret) {
		String raw = clientId + ":" + secret;
		return "Basic " + Base64.getEncoder().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
	}

	@Test
	void wrongCaptchaReturnsHttp400JsonInsteadOf500() throws Exception {
		when(clientService.authenticate("saber", "saber_secret")).thenReturn(Map.of("client_id", "saber"));
		when(bladeRedis.get(anyString())).thenReturn("12345");

		mockMvc.perform(post("/oauth/token")
				.param("grant_type", "captcha")
				.param("username", "admin")
				.param("password", "pwd")
				.header(HttpHeaders.AUTHORIZATION, basicAuth("saber", "saber_secret"))
				.header(TokenUtil.CAPTCHA_HEADER_KEY, "cap-key")
				.header(TokenUtil.CAPTCHA_HEADER_CODE, "WRONG"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value(400))
			.andExpect(jsonPath("$.success").value(false))
			.andExpect(jsonPath("$.msg").value(TokenUtil.CAPTCHA_NOT_CORRECT));
	}

	@Test
	void unknownUserOrLockedAccountReturnsHttp400JsonInsteadOf500() throws Exception {
		when(clientService.authenticate("saber", "saber_secret")).thenReturn(Map.of("client_id", "saber"));
		when(userDetailsService.loadUserByUsername("missing")).thenThrow(new UsernameNotFoundException("用户名或密码错误"));
		when(userDetailsService.loadUserByUsername("locked")).thenThrow(new LockedException("账号已锁定"));

		mockMvc.perform(post("/oauth/token")
				.param("grant_type", "password")
				.param("username", "missing")
				.param("password", "bad")
				.header(HttpHeaders.AUTHORIZATION, basicAuth("saber", "saber_secret")))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value(400))
			.andExpect(jsonPath("$.success").value(false))
			.andExpect(jsonPath("$.msg").value("用户名或密码错误"));

		mockMvc.perform(post("/oauth/token")
				.param("grant_type", "password")
				.param("username", "locked")
				.param("password", "bad")
				.header(HttpHeaders.AUTHORIZATION, basicAuth("saber", "saber_secret")))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value(400))
			.andExpect(jsonPath("$.success").value(false))
			.andExpect(jsonPath("$.msg").value("账号已锁定"));
	}

	@Test
	void missingOrMalformedBasicAuthReturnsHttp400JsonInsteadOf500() throws Exception {
		mockMvc.perform(post("/oauth/token")
				.param("grant_type", "password"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value(400))
			.andExpect(jsonPath("$.success").value(false));

		mockMvc.perform(post("/oauth/token")
				.param("grant_type", "password")
				.header(HttpHeaders.AUTHORIZATION, "Basic !!!not-base64!!!"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value(400))
			.andExpect(jsonPath("$.success").value(false))
			.andExpect(jsonPath("$.msg").value("Invalid Basic Auth header"));
	}

	@Test
	void translatorHandlesEmptyExceptionMessageSafely() {
		AuthExceptionTranslator translator = new AuthExceptionTranslator();
		var result = translator.handleAuthenticationException(new BadCredentialsException(""));
		assert result != null;
		assert result.getCode() == 400;
		assert !result.isSuccess();
		assert result.getMsg() != null && !result.getMsg().isBlank();
	}
}
