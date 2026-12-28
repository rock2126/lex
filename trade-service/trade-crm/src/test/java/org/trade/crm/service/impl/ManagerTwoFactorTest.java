package org.trade.crm.service.impl;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.jwt.JwtUtil;
import org.springblade.core.jwt.serializer.JwtRedisKeySerializer;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.User;
import org.springblade.system.feign.IUserClient;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.serializer.JdkSerializationRedisSerializer;
import org.springframework.test.util.ReflectionTestUtils;
import org.trade.crm.dto.VerifyGoogleCodeDTO;
import org.trade.crm.util.GoogleAuthenticatorUtils;

import java.time.Duration;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@EnabledIfEnvironmentVariable(named = "LEX_OTP_TEST_REDIS_PORT", matches = "\\d+")
class ManagerTwoFactorTest {

	@Test
	void retriesRespectTheOriginalWindowAndOnlySuccessClearsFailures() {
		var factory = new LettuceConnectionFactory("127.0.0.1", Integer.parseInt(System.getenv("LEX_OTP_TEST_REDIS_PORT")));
		factory.afterPropertiesSet();
		try (var auth = mockStatic(AuthUtil.class);
			 var jwt = mockStatic(JwtUtil.class);
			 var i18n = mockStatic(I18nUtil.class);
			 var otp = mockStatic(GoogleAuthenticatorUtils.class)) {
			var redis = new RedisTemplate<String, Object>();
			redis.setConnectionFactory(factory);
			redis.setKeySerializer(new JwtRedisKeySerializer());
			redis.setValueSerializer(new JdkSerializationRedisSerializer());
			redis.afterPropertiesSet();
			var strings = new StringRedisTemplate(factory);
			jwt.when(JwtUtil::getRedisTemplate).thenReturn(redis);
			long id = ThreadLocalRandom.current().nextLong(1, Long.MAX_VALUE);
			auth.when(AuthUtil::getUserId).thenReturn(id);
			otp.when(() -> GoogleAuthenticatorUtils.authcode("012345", "test")).thenReturn(true);

			var users = mock(IUserClient.class);
			var user = new User();
			user.setGoogleSecretKey("test");
			when(users.userInfoById(id)).thenReturn(R.data(user));
			var service = new ManagerServiceImpl();
			ReflectionTestUtils.setField(service, "userClient", users);
			var wrong = new VerifyGoogleCodeDTO();
			wrong.setGoogleCode("999999");
			var valid = new VerifyGoogleCodeDTO();
			valid.setGoogleCode("012345");

			String key = "blade:token:2fa:fail:" + id;
			assertThrows(IllegalArgumentException.class, () -> service.checkGoogleCode(wrong));
			assertEquals("1", strings.opsForValue().get(key));
			long ttl = strings.getExpire(key, TimeUnit.SECONDS);
			assertTrue(ttl > 290 && ttl <= 300);
			assertTrue(service.checkGoogleCode(valid));
			assertFalse(strings.hasKey(key));

			strings.opsForValue().set(key, "4", Duration.ofSeconds(45));
			assertThrows(IllegalArgumentException.class, () -> service.checkGoogleCode(wrong));
			assertEquals("5", strings.opsForValue().get(key));
			assertThrows(ServiceException.class, () -> service.checkGoogleCode(valid));
			assertEquals("5", strings.opsForValue().get(key));
			long remaining = strings.getExpire(key, TimeUnit.SECONDS);
			assertTrue(remaining > 0 && remaining <= 45);
		} finally {
			factory.destroy();
		}
	}
}
