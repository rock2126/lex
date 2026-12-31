package org.springblade.auth.service;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.mybatis.spring.annotation.MapperScan;
import org.slf4j.LoggerFactory;
import org.springblade.auth.config.BladeAuthConfiguration;
import org.springblade.auth.utils.TokenUtil;
import org.springblade.core.cache.utils.CacheUtil;
import org.springblade.core.jwt.props.JwtProperties;
import org.springblade.core.log.logger.BladeLogger;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.utils.DigestUtil;
import org.springblade.core.tool.utils.WebUtil;
import org.springblade.system.cache.ParamCache;
import org.springblade.system.entity.Tenant;
import org.springblade.system.entity.User;
import org.springblade.system.entity.UserInfo;
import org.springblade.system.feign.ISysClient;
import org.springblade.system.feign.IUserClient;
import org.springblade.system.feign.IUserSearchClient;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.trade.payment.feign.IUserInfoClient;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.when;

class BladeUserDetailsServiceImplLoginLogTest {

	@Test
	void bladeAuthConfigurationDoesNotDuplicateMapperScan() {
		assertFalse(BladeAuthConfiguration.class.isAnnotationPresent(MapperScan.class));
	}

	@Test
	void successfulLoginTimeUpdateLogsAtDebugNotWarn() {
		List<ILoggingEvent> events = invokeLoginWithUpdateResult(R.data(true));
		assertTrue(events.stream().noneMatch(e -> e.getLevel() == Level.WARN),
			"Successful updateUserLogin must not log at WARN");
		assertTrue(events.stream().anyMatch(e -> e.getLevel() == Level.DEBUG
			&& e.getFormattedMessage().contains("更新登录时间")),
			"Successful updateUserLogin should log at DEBUG");
	}

	@Test
	void failedOrNullLoginTimeUpdateLogsAtWarn() {
		List<ILoggingEvent> failedEvents = invokeLoginWithUpdateResult(R.fail("db timeout"));
		assertEquals(1, failedEvents.stream().filter(e -> e.getLevel() == Level.WARN).count());
		assertTrue(failedEvents.stream().anyMatch(e -> e.getLevel() == Level.WARN
			&& e.getFormattedMessage().contains("更新登录时间失败")));

		List<ILoggingEvent> nullEvents = invokeLoginWithUpdateResult(null);
		assertEquals(1, nullEvents.stream().filter(e -> e.getLevel() == Level.WARN).count());
	}

	@SuppressWarnings("unchecked")
	private List<ILoggingEvent> invokeLoginWithUpdateResult(R<Boolean> updateResult) {
		IUserClient userClient = mock(IUserClient.class);
		IUserInfoClient userInfoClient = mock(IUserInfoClient.class);
		IUserSearchClient userSearchClient = mock(IUserSearchClient.class);
		ISysClient sysClient = mock(ISysClient.class);
		BladeRedis bladeRedis = mock(BladeRedis.class);
		BladeLogger bladeLogger = mock(BladeLogger.class);
		JwtProperties jwtProperties = new JwtProperties();
		RedisTemplate<String, Object> redisTemplate = mock(RedisTemplate.class);
		ValueOperations<String, Object> valueOps = mock(ValueOperations.class);
		RabbitTemplate rabbitTemplate = mock(RabbitTemplate.class);

		when(redisTemplate.opsForValue()).thenReturn(valueOps);
		when(valueOps.increment(anyString(), anyLong())).thenReturn(2L);
		when(userSearchClient.selectUserAccount(any())).thenReturn(R.data(List.of("admin")));
		when(sysClient.getTenant("000000")).thenReturn(R.data(new Tenant()));

		User user = new User();
		user.setId(1001L);
		user.setTenantId("000000");
		user.setAccount("admin");
		user.setName("Admin");
		user.setRealName("Admin");
		user.setPassword(DigestUtil.hex("secret"));
		user.setStatus(1);
		user.setRoleId("1");
		user.setDeptId("1");
		user.setPostId("1");

		UserInfo userInfo = new UserInfo();
		userInfo.setUser(user);
		userInfo.setRoles(List.of("administrator"));
		when(userClient.userInfo("000000", "admin", "web")).thenReturn(R.data(userInfo));
		when(userClient.updateUserLogin(1001L, "127.0.0.1")).thenReturn(updateResult);

		HttpServletRequest request = mock(HttpServletRequest.class);
		when(request.getHeader(TokenUtil.USER_TYPE_HEADER_KEY)).thenReturn("web");
		when(request.getHeader(TokenUtil.TENANT_HEADER_KEY)).thenReturn("000000");
		when(request.getParameter(TokenUtil.PASSWORD_KEY)).thenReturn("secret");
		when(request.getParameter(TokenUtil.GRANT_TYPE_KEY)).thenReturn("password");

		BladeUserDetailsServiceImpl service = new BladeUserDetailsServiceImpl(
			userClient, userInfoClient, userSearchClient, sysClient,
			bladeRedis, bladeLogger, jwtProperties, redisTemplate, rabbitTemplate
		);

		Logger logger = (Logger) LoggerFactory.getLogger(BladeUserDetailsServiceImpl.class);
		Level previousLevel = logger.getLevel();
		logger.setLevel(Level.DEBUG);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		logger.addAppender(appender);

		try (MockedStatic<WebUtil> webUtil = mockStatic(WebUtil.class);
			 MockedStatic<ParamCache> paramCache = mockStatic(ParamCache.class);
			 MockedStatic<TokenUtil> tokenUtil = mockStatic(TokenUtil.class);
			 MockedStatic<CacheUtil> cacheUtil = mockStatic(CacheUtil.class)) {
			webUtil.when(WebUtil::getRequest).thenReturn(request);
			webUtil.when(WebUtil::getIP).thenReturn("127.0.0.1");
			paramCache.when(() -> ParamCache.getValue(anyString())).thenReturn("5");
			tokenUtil.when(() -> TokenUtil.judgeTenant(any())).thenReturn(false);
			tokenUtil.when(TokenUtil::getClientIdFromHeader).thenReturn("saber");

			service.loadUserByUsername("admin");
			return List.copyOf(appender.list);
		} finally {
			logger.detachAppender(appender);
			logger.setLevel(previousLevel);
		}
	}
}
