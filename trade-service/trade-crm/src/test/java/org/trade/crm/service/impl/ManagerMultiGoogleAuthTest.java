package org.trade.crm.service.impl;

import cn.hutool.core.codec.Base32;
import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.mapping.ParameterMapping;
import org.junit.jupiter.api.Test;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.jwt.JwtUtil;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.User;
import org.springblade.system.feign.IUserClient;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;
import org.trade.crm.dto.UserGoogleAuthRecord;
import org.trade.crm.dto.VerifyGoogleCodeDTO;
import org.trade.crm.dto.VerifySecretDTO;
import org.trade.crm.mapper.UserGoogleAuthMapper;
import org.trade.crm.util.GoogleAuthenticatorUtils;
import org.trade.crm.vo.GoogleAuthDeviceVO;
import org.trade.crm.vo.GoogleSecretVo;
import org.trade.crm.vo.ResetGoogleDTO;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ManagerMultiGoogleAuthTest {

	private static String currentTotp(String secret) {
		try {
			byte[] key = Base32.decode(secret);
			long step = (System.currentTimeMillis() / 1000L) / 30L;
			byte[] data = new byte[8];
			for (int i = 8; i-- > 0; step >>>= 8) {
				data[i] = (byte) step;
			}
			Mac mac = Mac.getInstance("HmacSHA1");
			mac.init(new SecretKeySpec(key, "HmacSHA1"));
			byte[] hash = mac.doFinal(data);
			int offset = hash[hash.length - 1] & 0xF;
			long truncated = 0;
			for (int i = 0; i < 4; i++) {
				truncated = (truncated << 8) | (hash[offset + i] & 0xFF);
			}
			truncated &= 0x7FFFFFFF;
			truncated %= 1_000_000;
			return String.format("%06d", truncated);
		} catch (Exception e) {
			throw new RuntimeException(e);
		}
	}

	private static String differentTotp(String... secrets) {
		for (int candidate = 0; candidate < 100; candidate++) {
			String code = String.format("%06d", candidate);
			boolean matchesAny = false;
			for (String secret : secrets) {
				if (Boolean.TRUE.equals(GoogleAuthenticatorUtils.authcode(code, secret))) {
					matchesAny = true;
					break;
				}
			}
			if (!matchesAny) {
				return code;
			}
		}
		throw new IllegalStateException("Could not find non-matching TOTP code");
	}

	private static final class InMemoryUserGoogleAuthMapper implements UserGoogleAuthMapper {
		private final List<UserGoogleAuthRecord> rows = new ArrayList<>();
		private final List<Long> touchedIds = new ArrayList<>();

		@Override
		public List<UserGoogleAuthRecord> selectActiveByUserId(Long userId) {
			return rows.stream()
				.filter(r -> r.getUserId().equals(userId) && Integer.valueOf(0).equals(r.getIsDeleted()))
				.sorted(Comparator
					.comparing(UserGoogleAuthRecord::getCreateTime, Comparator.nullsLast(Comparator.naturalOrder()))
					.thenComparing(UserGoogleAuthRecord::getId, Comparator.nullsLast(Comparator.naturalOrder())))
				.map(InMemoryUserGoogleAuthMapper::copy)
				.toList();
		}

		@Override
		public int insertDevice(UserGoogleAuthRecord record) {
			boolean duplicateId = rows.stream().anyMatch(r -> r.getId().equals(record.getId()));
			if (duplicateId) {
				throw new IllegalStateException("Duplicate primary key: " + record.getId());
			}
			rows.add(copy(record));
			return 1;
		}

		@Override
		public int softDeleteByIdAndUserId(Long id, Long userId) {
			int updated = 0;
			for (UserGoogleAuthRecord row : rows) {
				if (row.getId().equals(id) && row.getUserId().equals(userId) && Integer.valueOf(0).equals(row.getIsDeleted())) {
					row.setIsDeleted(1);
					updated++;
				}
			}
			return updated;
		}

		@Override
		public int softDeleteAllByUserId(Long userId) {
			int updated = 0;
			for (UserGoogleAuthRecord row : rows) {
				if (row.getUserId().equals(userId) && Integer.valueOf(0).equals(row.getIsDeleted())) {
					row.setIsDeleted(1);
					updated++;
				}
			}
			return updated;
		}

		@Override
		public int touchLastUsedTime(Long id, Date lastUsedTime) {
			for (UserGoogleAuthRecord row : rows) {
				if (row.getId().equals(id) && Integer.valueOf(0).equals(row.getIsDeleted())) {
					row.setLastUsedTime(lastUsedTime);
					touchedIds.add(id);
					return 1;
				}
			}
			return 0;
		}

		private static UserGoogleAuthRecord copy(UserGoogleAuthRecord src) {
			UserGoogleAuthRecord target = new UserGoogleAuthRecord();
			target.setId(src.getId());
			target.setTenantId(src.getTenantId());
			target.setUserId(src.getUserId());
			target.setLabel(src.getLabel());
			target.setSecretKey(src.getSecretKey());
			target.setCreateUser(src.getCreateUser());
			target.setCreateTime(src.getCreateTime());
			target.setLastUsedTime(src.getLastUsedTime());
			target.setIsDeleted(src.getIsDeleted());
			return target;
		}
	}

	private record TestEnv(
		ManagerServiceImpl service,
		IUserClient userClient,
		InMemoryUserGoogleAuthMapper mapper,
		Map<String, Object> redisStore,
		RedisTemplate<String, Object> redisTemplate,
		User user
	) {}

	@SuppressWarnings("unchecked")
	private TestEnv setup(long userId, String tenantId, String account, Integer googleStatus, String legacySecret) {
		User user = new User();
		user.setId(userId);
		user.setTenantId(tenantId);
		user.setAccount(account);
		user.setGoogleStatus(googleStatus);
		user.setGoogleSecretKey(legacySecret);
		user.setCreateTime(new Date(1_700_000_000_000L));

		IUserClient userClient = mock(IUserClient.class);
		when(userClient.userInfoById(userId)).thenAnswer(inv -> R.data(user));
		when(userClient.updateUser(any(User.class))).thenAnswer(inv -> {
			User patch = inv.getArgument(0);
			if (patch.getGoogleStatus() != null) {
				user.setGoogleStatus(patch.getGoogleStatus());
			}
			if (patch.getGoogleSecretKey() != null) {
				user.setGoogleSecretKey(patch.getGoogleSecretKey());
			}
			return R.data(true);
		});

		Map<String, Object> redisStore = new HashMap<>();
		RedisTemplate<String, Object> redisTemplate = mock(RedisTemplate.class);
		ValueOperations<String, Object> valueOps = mock(ValueOperations.class);
		when(redisTemplate.opsForValue()).thenReturn(valueOps);
		when(valueOps.get(anyString())).thenAnswer(inv -> redisStore.get(inv.getArgument(0)));
		when(valueOps.get(anyString(), anyLong(), anyLong())).thenAnswer(inv -> {
			Object v = redisStore.get(inv.getArgument(0));
			return v == null ? null : String.valueOf(v);
		});
		doAnswer(inv -> {
			redisStore.put(inv.getArgument(0), inv.getArgument(1));
			return null;
		}).when(valueOps).set(anyString(), any(), anyLong(), any(TimeUnit.class));
		when(redisTemplate.delete(anyString())).thenAnswer(inv -> redisStore.remove(inv.getArgument(0)) != null);

		InMemoryUserGoogleAuthMapper mapper = new InMemoryUserGoogleAuthMapper();
		ManagerServiceImpl service = new ManagerServiceImpl();
		ReflectionTestUtils.setField(service, "userClient", userClient);
		ReflectionTestUtils.setField(service, "userGoogleAuthMapper", mapper);
		return new TestEnv(service, userClient, mapper, redisStore, redisTemplate, user);
	}

	@Test
	void legacySingleSecretIsPreservedWhenListingAndAddingSecondDevice() throws Exception {
		long userId = 1123598821738675201L;
		String legacySecret = GoogleAuthenticatorUtils.generateSecretKey();
		TestEnv env = setup(userId, "000000", "admin", 1, legacySecret);

		try (var auth = mockStatic(AuthUtil.class);
			 var jwt = mockStatic(JwtUtil.class);
			 var i18n = mockStatic(I18nUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(userId);
			jwt.when(JwtUtil::getRedisTemplate).thenReturn(env.redisTemplate());
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("google_fail");

			List<GoogleAuthDeviceVO> initialDevices = env.service().listGoogleAuthDevices(userId);
			assertEquals(1, initialDevices.size());
			assertEquals(userId, initialDevices.get(0).getId());
			assertEquals("默认验证器", initialDevices.get(0).getLabel());
			assertTrue(env.mapper().rows.isEmpty(), "read-only list should not write to DB");

			String json = new ObjectMapper().writeValueAsString(initialDevices.get(0));
			assertTrue(json.contains("\"id\":\"" + userId + "\""));
			assertFalse(json.contains("secret"));
			assertFalse(json.contains(legacySecret));

			GoogleSecretVo second = env.service().createGoogleScret(userId, "Ops Laptop").getData();
			assertNotNull(second);
			assertNotNull(second.getSecret());
			assertNotEquals(legacySecret, second.getSecret());
			assertEquals(1, second.getGoogleStatus());
			assertEquals(1, second.getBoundCount());
			assertTrue(second.getQrCode().contains("Ops+Laptop"));

			VerifySecretDTO bindDto = new VerifySecretDTO();
			bindDto.setUserId(userId);
			bindDto.setSecret(second.getSecret());
			bindDto.setGoogleCode(currentTotp(second.getSecret()));
			bindDto.setLabel("  Ops Laptop  ");
			assertTrue(env.service().verifyGoogleScret(bindDto));

			List<UserGoogleAuthRecord> stored = env.mapper().selectActiveByUserId(userId);
			assertEquals(2, stored.size());
			assertEquals(userId, stored.get(0).getId());
			assertEquals("默认验证器", stored.get(0).getLabel());
			assertEquals(legacySecret, stored.get(0).getSecretKey());
			assertEquals("Ops Laptop", stored.get(1).getLabel());
			assertEquals(second.getSecret(), stored.get(1).getSecretKey());
			assertEquals(1, env.user().getGoogleStatus());
			assertEquals(legacySecret, env.user().getGoogleSecretKey());
			assertTrue(env.service().userId(userId));
		}
	}

	@Test
	void multiBindLoginAndSelectiveUnbindBehaveProperly() {
		long userId = 2001L;
		TestEnv env = setup(userId, "", "admin", 0, "");

		try (var auth = mockStatic(AuthUtil.class);
			 var jwt = mockStatic(JwtUtil.class);
			 var i18n = mockStatic(I18nUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(userId);
			jwt.when(JwtUtil::getRedisTemplate).thenReturn(env.redisTemplate());
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("google_fail");

			assertFalse(env.service().userId(userId));

			GoogleSecretVo firstSecret = env.service().createGoogleScret(userId).getData();
			assertEquals(0, firstSecret.getGoogleStatus());
			assertEquals(0, firstSecret.getBoundCount());

			VerifySecretDTO bind1 = new VerifySecretDTO();
			bind1.setUserId(userId);
			bind1.setSecret(firstSecret.getSecret());
			bind1.setGoogleCode(currentTotp(firstSecret.getSecret()));
			assertTrue(env.service().verifyGoogleScret(bind1));
			assertEquals("000000", env.mapper().selectActiveByUserId(userId).get(0).getTenantId());
			assertEquals("默认验证器", env.mapper().selectActiveByUserId(userId).get(0).getLabel());
			assertNull(env.redisStore().get("blade:token:2fa:bind-secret:" + userId));

			GoogleSecretVo secondSecret = env.service().createGoogleScret(userId, "Backup Phone").getData();
			assertEquals(1, secondSecret.getGoogleStatus());
			assertEquals(1, secondSecret.getBoundCount());
			assertNotEquals(firstSecret.getSecret(), secondSecret.getSecret());

			VerifySecretDTO bind2 = new VerifySecretDTO();
			bind2.setUserId(userId);
			bind2.setSecret(secondSecret.getSecret());
			bind2.setGoogleCode(currentTotp(secondSecret.getSecret()));
			assertTrue(env.service().verifyGoogleScret(bind2));

			List<GoogleAuthDeviceVO> devices = env.service().listGoogleAuthDevices(userId);
			assertEquals(2, devices.size());
			assertEquals("默认验证器", devices.get(0).getLabel());
			assertEquals("验证器 #2", devices.get(1).getLabel());

			Long device1Id = devices.get(0).getId();
			Long device2Id = devices.get(1).getId();

			VerifyGoogleCodeDTO code1 = new VerifyGoogleCodeDTO();
			code1.setGoogleCode(currentTotp(firstSecret.getSecret()));
			assertTrue(env.service().checkGoogleCode(code1));
			assertTrue(env.mapper().touchedIds.contains(device1Id));
			assertNotNull(env.mapper().selectActiveByUserId(userId).get(0).getLastUsedTime());

			VerifyGoogleCodeDTO code2 = new VerifyGoogleCodeDTO();
			code2.setGoogleCode(currentTotp(secondSecret.getSecret()));
			assertTrue(env.service().checkGoogleCode(code2));
			assertTrue(env.mapper().touchedIds.contains(device2Id));
			assertNotNull(env.mapper().selectActiveByUserId(userId).get(1).getLastUsedTime());

			VerifyGoogleCodeDTO invalid = new VerifyGoogleCodeDTO();
			invalid.setGoogleCode(differentTotp(firstSecret.getSecret(), secondSecret.getSecret()));
			assertThrows(IllegalArgumentException.class, () -> env.service().checkGoogleCode(invalid));

			ResetGoogleDTO missingCode = new ResetGoogleDTO();
			missingCode.setUserId(userId);
			missingCode.setAuthenticatorId(device1Id);
			assertThrows(ServiceException.class, () -> env.service().resetGoogle(missingCode));

			ResetGoogleDTO wrongCode = new ResetGoogleDTO();
			wrongCode.setUserId(userId);
			wrongCode.setAuthenticatorId(device1Id);
			wrongCode.setGoogleCode(invalid.getGoogleCode());
			assertThrows(IllegalArgumentException.class, () -> env.service().resetGoogle(wrongCode));

			ResetGoogleDTO unbindFirst = new ResetGoogleDTO();
			unbindFirst.setUserId(userId);
			unbindFirst.setAuthenticatorId(device1Id);
			unbindFirst.setGoogleCode(currentTotp(secondSecret.getSecret()));
			assertTrue(env.service().resetGoogle(unbindFirst));

			assertEquals(1, env.user().getGoogleStatus());
			assertEquals(secondSecret.getSecret(), env.user().getGoogleSecretKey());
			assertTrue(env.service().userId(userId));
			if (!Boolean.TRUE.equals(GoogleAuthenticatorUtils.authcode(currentTotp(firstSecret.getSecret()), secondSecret.getSecret()))) {
				assertThrows(IllegalArgumentException.class, () -> env.service().checkGoogleCode(code1));
			}
			assertTrue(env.service().checkGoogleCode(code2));

			assertThrows(ServiceException.class, () -> env.service().resetGoogle(unbindFirst));

			ResetGoogleDTO unbindLast = new ResetGoogleDTO();
			unbindLast.setUserId(userId);
			unbindLast.setAuthenticatorId(device2Id);
			unbindLast.setGoogleCode(currentTotp(secondSecret.getSecret()));
			assertTrue(env.service().resetGoogle(unbindLast));

			assertEquals(0, env.user().getGoogleStatus());
			assertEquals("", env.user().getGoogleSecretKey());
			assertFalse(env.service().userId(userId));
			assertTrue(env.service().listGoogleAuthDevices(userId).isEmpty());
		}
	}

	@Test
	void resetAllAndAdminUnbindWithoutOtpWorkCorrectly() {
		long adminId = 10L;
		long targetId = 20L;
		TestEnv env = setup(targetId, "000000", "ops", 0, "");

		try (var auth = mockStatic(AuthUtil.class);
			 var jwt = mockStatic(JwtUtil.class);
			 var i18n = mockStatic(I18nUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(adminId);
			auth.when(AuthUtil::isAdministrator).thenReturn(true);
			jwt.when(JwtUtil::getRedisTemplate).thenReturn(env.redisTemplate());
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("google_fail");

			for (int i = 1; i <= 2; i++) {
				GoogleSecretVo secretVo = env.service().createGoogleScret(targetId, "Device " + i).getData();
				VerifySecretDTO bind = new VerifySecretDTO();
				bind.setUserId(targetId);
				bind.setSecret(secretVo.getSecret());
				bind.setGoogleCode(currentTotp(secretVo.getSecret()));
				bind.setLabel("Device " + i);
				assertTrue(env.service().verifyGoogleScret(bind));
			}

			ResetGoogleDTO resetAll = new ResetGoogleDTO();
			resetAll.setUserId(targetId);
			resetAll.setAuthenticatorId(null);
			assertTrue(env.service().resetGoogle(resetAll));

			assertTrue(env.mapper().selectActiveByUserId(targetId).isEmpty());
			assertEquals(0, env.user().getGoogleStatus());
			assertEquals("", env.user().getGoogleSecretKey());
			assertFalse(env.service().userId(targetId));
		}
	}

	@Test
	void authorizationAndMaxDeviceCapAndLabelLengthAreEnforced() {
		long callerId = 100L;
		long otherUserId = 200L;
		TestEnv otherEnv = setup(otherUserId, "000000", "other", 0, "");

		try (var auth = mockStatic(AuthUtil.class);
			 var jwt = mockStatic(JwtUtil.class);
			 var i18n = mockStatic(I18nUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(callerId);
			auth.when(AuthUtil::isAdministrator).thenReturn(false);
			jwt.when(JwtUtil::getRedisTemplate).thenReturn(otherEnv.redisTemplate());
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("google_fail");

			assertThrows(ServiceException.class, () -> otherEnv.service().listGoogleAuthDevices(otherUserId));
			assertThrows(ServiceException.class, () -> otherEnv.service().userId(otherUserId));
			assertThrows(ServiceException.class, () -> otherEnv.service().createGoogleScret(otherUserId, "x"));

			VerifySecretDTO bind = new VerifySecretDTO();
			bind.setUserId(otherUserId);
			bind.setSecret("JBSWY3DPEHPK3PXP");
			bind.setGoogleCode("123456");
			assertThrows(ServiceException.class, () -> otherEnv.service().verifyGoogleScret(bind));

			ResetGoogleDTO reset = new ResetGoogleDTO();
			reset.setUserId(otherUserId);
			assertThrows(ServiceException.class, () -> otherEnv.service().resetGoogle(reset));

			auth.when(AuthUtil::getUserId).thenReturn(otherUserId);
			String tooLongLabel = "a".repeat(65);
			assertThrows(ServiceException.class, () -> otherEnv.service().createGoogleScret(otherUserId, tooLongLabel));

			VerifySecretDTO tooLongBind = new VerifySecretDTO();
			tooLongBind.setUserId(otherUserId);
			tooLongBind.setSecret("JBSWY3DPEHPK3PXP");
			tooLongBind.setGoogleCode("123456");
			tooLongBind.setLabel(tooLongLabel);
			assertThrows(ServiceException.class, () -> otherEnv.service().verifyGoogleScret(tooLongBind));

			for (int i = 1; i <= 20; i++) {
				UserGoogleAuthRecord rec = new UserGoogleAuthRecord();
				rec.setId(1000L + i);
				rec.setTenantId("000000");
				rec.setUserId(otherUserId);
				rec.setLabel("Device " + i);
				rec.setSecretKey(GoogleAuthenticatorUtils.generateSecretKey());
				rec.setCreateUser(otherUserId);
				rec.setCreateTime(new Date(1_700_000_000_000L + i));
				rec.setIsDeleted(0);
				otherEnv.mapper().insertDevice(rec);
			}

			ServiceException createCap = assertThrows(ServiceException.class,
				() -> otherEnv.service().createGoogleScret(otherUserId, "Device 21"));
			assertTrue(createCap.getMessage().contains("20"));

			ServiceException bindCap = assertThrows(ServiceException.class,
				() -> otherEnv.service().verifyGoogleScret(bind));
			assertTrue(bindCap.getMessage().contains("20"));
		}
	}

	@Test
	void verifyFailsAndRollsBackPendingSecretWhenUserUpdateFails() {
		long userId = 300L;
		TestEnv env = setup(userId, "000000", "admin", 0, "");
		when(env.userClient().updateUser(any(User.class))).thenReturn(R.fail("boom"));

		try (var auth = mockStatic(AuthUtil.class);
			 var jwt = mockStatic(JwtUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(userId);
			jwt.when(JwtUtil::getRedisTemplate).thenReturn(env.redisTemplate());

			GoogleSecretVo secretVo = env.service().createGoogleScret(userId, "Primary").getData();
			VerifySecretDTO bind = new VerifySecretDTO();
			bind.setUserId(userId);
			bind.setSecret(secretVo.getSecret());
			bind.setGoogleCode(currentTotp(secretVo.getSecret()));

			assertThrows(IllegalArgumentException.class, () -> env.service().verifyGoogleScret(bind));
			assertEquals(secretVo.getSecret(), env.redisStore().get("blade:token:2fa:bind-secret:" + userId));
		}
	}

	@Test
	void touchLastUsedTimeSqlUsesExplicitParameterInsteadOfNow() throws Exception {
		MybatisConfiguration configuration = new MybatisConfiguration();
		String resource = "org/trade/crm/mapper/UserGoogleAuthMapper.xml";
		try (var is = Thread.currentThread().getContextClassLoader().getResourceAsStream(resource)) {
			assertNotNull(is, "UserGoogleAuthMapper.xml must be present on classpath");
			XMLMapperBuilder builder = new XMLMapperBuilder(is, configuration, resource, configuration.getSqlFragments());
			builder.parse();
		}

		MappedStatement ms = configuration.getMappedStatement("org.trade.crm.mapper.UserGoogleAuthMapper.touchLastUsedTime");
		assertNotNull(ms);

		Map<String, Object> params = new HashMap<>();
		params.put("id", 42L);
		params.put("lastUsedTime", new Date());
		BoundSql boundSql = ms.getBoundSql(params);
		String normalizedSql = boundSql.getSql().replaceAll("\\s+", " ").trim();

		assertTrue(normalizedSql.contains("SET last_used_time = ?"),
			"Expected parameterized last_used_time update, got: " + normalizedSql);
		assertFalse(normalizedSql.toUpperCase().contains("NOW("),
			"touchLastUsedTime must not use SQL NOW() which breaks DataChangeRecorderInnerInterceptor: " + normalizedSql);

		List<String> paramProps = boundSql.getParameterMappings().stream()
			.map(ParameterMapping::getProperty)
			.toList();
		assertEquals(List.of("lastUsedTime", "id"), paramProps);
	}
}
