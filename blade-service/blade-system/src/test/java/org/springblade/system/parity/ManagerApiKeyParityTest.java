package org.springblade.system.parity;

import com.baomidou.mybatisplus.annotation.DbType;
import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.MybatisSqlSessionFactoryBuilder;
import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.PaginationInnerInterceptor;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springblade.common.apikey.ApiKeyAuthSpec;
import org.springblade.common.apikey.ApiKeyRedisKeys;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.system.parity.controller.InternalApiKeyController;
import org.springblade.system.parity.controller.ManagerApiKeyController;
import org.springblade.system.parity.dto.ManagerApiKeyRequest;
import org.springblade.system.parity.entity.ManagerApiKeyEntity;
import org.springblade.system.parity.mapper.ManagerApiKeyMapper;
import org.springblade.system.parity.service.ManagerApiKeyParityService;
import org.springblade.system.parity.support.ManagerApiKeyValidator;
import org.springblade.system.parity.vo.ManagerApiKeyCreateResultVO;
import org.springblade.system.parity.vo.ManagerApiKeyVO;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ManagerApiKeyParityTest {

	private final ManagerApiKeyMapper mapper = mock(ManagerApiKeyMapper.class);
	private final ManagerApiKeyParityService service = new ManagerApiKeyParityService(mapper);

	@Test
	void createPersistsOnlySha256HashAndMaskedKeyNeverPlaintextSecret() {
		try (var auth = mockStatic(AuthUtil.class)) {
			BladeUser user = new BladeUser();
			user.setUserId(42L);
			user.setNickName("SecAdmin");
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-sec");
			auth.when(AuthUtil::getUserId).thenReturn(42L);
			auth.when(AuthUtil::getUser).thenReturn(user);

			when(mapper.insert(any(ManagerApiKeyEntity.class))).thenAnswer(inv -> {
				ManagerApiKeyEntity entity = inv.getArgument(0);
				entity.setId(5001L);
				return 1;
			});

			ManagerApiKeyRequest req = validRequest();
			req.setActionPermissions(Map.of(
				"customer", List.of("EDIT"),          // EDIT should imply VIEW
				"security", List.of("VIEW", "EDIT")   // read-only module must strip EDIT
			));

			ManagerApiKeyCreateResultVO created = service.create(req);
			String secret = created.getApiKeySecret();
			assertNotNull(secret);
			assertTrue(secret.startsWith("lex_mk_"));
			assertTrue(secret.length() >= 40);

			ArgumentCaptor<ManagerApiKeyEntity> captor = ArgumentCaptor.forClass(ManagerApiKeyEntity.class);
			verify(mapper).insert(captor.capture());
			ManagerApiKeyEntity persisted = captor.getValue();

			assertEquals("tenant-sec", persisted.getTenantId());
			assertNotEquals(secret, persisted.getSecretHash());
			assertEquals(ManagerApiKeyValidator.sha256Hex(secret), persisted.getSecretHash());
			assertEquals(64, persisted.getSecretHash().length());
			assertFalse(persisted.getMaskedKey().contains(secret));
			assertTrue(persisted.getMaskedKey().contains("****"));

			// Verify action permission normalization
			assertEquals(List.of("VIEW", "EDIT"), created.getRecord().getActionPermissions().get("customer"));
			assertEquals(List.of("VIEW"), created.getRecord().getActionPermissions().get("security"));

			// Detail & list must NEVER return plaintext secret (VO has no secret field)
			when(mapper.selectOne(any())).thenReturn(persisted);
			ManagerApiKeyVO detail = service.detail("5001");
			assertEquals(persisted.getMaskedKey(), detail.getMaskedKey());
			assertEquals("42", detail.getCreatedById());
			assertEquals("SecAdmin", detail.getCreatedBy());
			assertFalse(detail.toString().contains(secret));
		}
	}

	@Test
	void managerSymbolGroupScopeDefaultsToWildcardWhenBlank() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("000000");
			auth.when(AuthUtil::getUserId).thenReturn(9L);
			when(mapper.insert(any(ManagerApiKeyEntity.class))).thenAnswer(inv -> {
				ManagerApiKeyEntity entity = inv.getArgument(0);
				entity.setId(7001L);
				return 1;
			});
			ManagerApiKeyRequest req = validRequest();
			req.setSymbolGroupScope("   ");
			ManagerApiKeyCreateResultVO created = service.create(req);
			assertEquals("*", created.getRecord().getSymbolGroupScope());
		}
	}

	@Test
	void redisSyncCoversCreateUpdateToggleRotateRemoveAndWarmup() throws Exception {
		StringRedisTemplate redis = mock(StringRedisTemplate.class);
		@SuppressWarnings("unchecked")
		ValueOperations<String, String> ops = mock(ValueOperations.class);
		when(redis.opsForValue()).thenReturn(ops);

		ManagerApiKeyParityService syncedService = new ManagerApiKeyParityService(mapper, redis);
		ObjectMapper jsonMapper = new ObjectMapper();

		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("000000");
			auth.when(AuthUtil::getUserId).thenReturn(1L);

			final ManagerApiKeyEntity[] stored = new ManagerApiKeyEntity[1];
			when(mapper.insert(any(ManagerApiKeyEntity.class))).thenAnswer(inv -> {
				ManagerApiKeyEntity entity = inv.getArgument(0);
				entity.setId(8001L);
				stored[0] = entity;
				return 1;
			});
			when(mapper.selectOne(any())).thenAnswer(inv -> stored[0]);
			when(mapper.updateById(any(ManagerApiKeyEntity.class))).thenReturn(1);
			when(mapper.deleteById(any(Long.class))).thenReturn(1);

			// 1. Create -> writes ApiKeyAuthSpec to Redis without secretHash
			ManagerApiKeyCreateResultVO created = syncedService.create(validRequest());
			String oldHash = ApiKeyRedisKeys.sha256Hex(created.getApiKeySecret());
			ArgumentCaptor<String> payloadCaptor = ArgumentCaptor.forClass(String.class);
			verify(ops).set(eq(ApiKeyRedisKeys.redisKey(oldHash)), payloadCaptor.capture());
			assertFalse(payloadCaptor.getValue().contains(oldHash));
			assertFalse(payloadCaptor.getValue().contains(created.getApiKeySecret()));
			ApiKeyAuthSpec spec = jsonMapper.readValue(payloadCaptor.getValue(), ApiKeyAuthSpec.class);
			assertEquals("8001", spec.getKeyId());
			assertEquals("ENABLED", spec.getStatus());

			// 2. Toggle status -> updates Redis spec
			syncedService.toggleStatus("8001", "DISABLED");
			verify(ops, times(1)).set(eq(ApiKeyRedisKeys.redisKey(oldHash)), contains("\"status\":\"DISABLED\""));
			verify(ops, times(2)).set(eq(ApiKeyRedisKeys.redisKey(oldHash)), anyString());

			// 3. Rotate -> evicts old hash and writes new hash
			ManagerApiKeyCreateResultVO rotated = syncedService.rotateSecret("8001");
			String newHash = ApiKeyRedisKeys.sha256Hex(rotated.getApiKeySecret());
			verify(redis).delete(ApiKeyRedisKeys.redisKey(oldHash));
			verify(ops).set(eq(ApiKeyRedisKeys.redisKey(newHash)), anyString());

			// 4. Remove -> deletes current hash
			syncedService.remove("8001");
			verify(redis).delete(ApiKeyRedisKeys.redisKey(newHash));

			// 5. Internal resolve & warmup
			when(mapper.selectBySecretHash(newHash)).thenReturn(stored[0]);
			InternalApiKeyController internalController = new InternalApiKeyController(syncedService);
			var resolved = internalController.resolve(newHash);
			assertNotNull(resolved.getData());
			assertEquals("8001", resolved.getData().getKeyId());
			assertNull(internalController.resolve("not-a-valid-hash").getData());

			when(mapper.selectAllActiveForCache()).thenReturn(List.of(stored[0]));
			syncedService.warmRedisCache();
			verify(ops, atLeast(2)).set(eq(ApiKeyRedisKeys.redisKey(newHash)), anyString());
		}
	}

	@Test
	void supportsContestPropAndMultiSegmentQuoteGroups() throws Exception {
		var database = new JdbcDataSource();
		database.setURL("jdbc:h2:mem:quote_groups;MODE=MySQL");
		var configuration = new MybatisConfiguration();
		configuration.setEnvironment(new Environment("quote_groups", new JdbcTransactionFactory(), database));
		configuration.addMapper(ManagerApiKeyMapper.class);
		try (var session = new MybatisSqlSessionFactoryBuilder().build(configuration).openSession();
			 var sql = session.getConnection().createStatement();
			 var auth = mockStatic(AuthUtil.class)) {
			sql.execute("""
				CREATE TABLE blade_manager_api_key (
				  id BIGINT PRIMARY KEY, tenant_id VARCHAR NOT NULL, name VARCHAR, key_type VARCHAR, key_status VARCHAR,
				  remark VARCHAR, secret_hash VARCHAR, masked_key VARCHAR, account_group_scope VARCHAR,
				  default_account_group VARCHAR, trade_instructions_json VARCHAR, order_types_json VARCHAR,
				  allow_create_account BOOLEAN, allow_trade_request BOOLEAN, restrict_specific_accounts BOOLEAN,
				  allowed_account_ids VARCHAR, excluded_account_ids VARCHAR, symbol_group_scope VARCHAR,
				  action_permissions_json VARCHAR, ip_whitelist_json VARCHAR, webhook_url VARCHAR,
				  created_by_name VARCHAR, create_user BIGINT, create_dept BIGINT, create_time TIMESTAMP,
				  update_user BIGINT, update_time TIMESTAMP, status INT, is_deleted INT
				)
				""");
			sql.execute("CREATE TABLE trade_account_group(group_code VARCHAR, is_simulate INT, status VARCHAR, is_deleted INT)");
			sql.execute("INSERT INTO trade_account_group VALUES ('Sub/DeepQuotes',1,'1',0),('ContestVIP',0,'1',0),('PropChallenge',1,'1',0)");

			var keys = new ManagerApiKeyParityService(session.getMapper(ManagerApiKeyMapper.class));
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-q");

			for (String validPath : List.of("Demo/Sub/DeepQuotes", "Contest/2026/ContestVIP", "Prop/Phase1/PropChallenge")) {
				ManagerApiKeyRequest req = tradingRequest();
				req.setName("Key-" + validPath);
				req.setDefaultAccountGroup(validPath);
				var created = keys.create(req);
				assertEquals(validPath, created.getRecord().getDefaultAccountGroup());
			}
		}
	}

	@Test
	void managerControllerRbacAllowsAdminAndSettingsApiKeysMenu() {
		PreAuth preAuth = ManagerApiKeyController.class.getAnnotation(PreAuth.class);
		assertNotNull(preAuth);
		assertEquals("hasAnyRole('administrator','admin') || hasMenu('settings:api-keys')", preAuth.value());
		PreAuth internalPreAuth = InternalApiKeyController.class.getAnnotation(PreAuth.class);
		assertNotNull(internalPreAuth);
		assertEquals("hasAnyRole('administrator', 'admin')", internalPreAuth.value());
	}

	@Test
	void rotateReplacesSecretHashAndReturnsNewOneTimeSecret() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("000000");
			auth.when(AuthUtil::getUserId).thenReturn(1L);

			ManagerApiKeyEntity existing = new ManagerApiKeyEntity();
			existing.setId(6001L);
			existing.setTenantId("000000");
			existing.setName("OpsKey");
			existing.setKeyType("MANAGER");
			existing.setKeyStatus("ENABLED");
			existing.setSecretHash("0000000000000000000000000000000000000000000000000000000000000000");
			existing.setMaskedKey("lex_mk_old_****0000");
			existing.setAccountGroupScope("*");
			existing.setSymbolGroupScope("*");
			when(mapper.selectOne(any())).thenReturn(existing);
			when(mapper.updateById(existing)).thenReturn(1);

			ManagerApiKeyCreateResultVO rotated = service.rotateSecret("6001");
			assertNotNull(rotated.getApiKeySecret());
			assertEquals(ManagerApiKeyValidator.sha256Hex(rotated.getApiKeySecret()), existing.getSecretHash());
			assertNotEquals("lex_mk_old_****0000", existing.getMaskedKey());
			verify(mapper).updateById(existing);
		}
	}

	@Test
	void rejectsInvalidCidrWildcardAndLoopbackWebhookUrls() {
		ManagerApiKeyRequest badCidr = validRequest();
		badCidr.setIpWhitelist(List.of("192.168.1.0/33"));
		assertThrows(ServiceException.class, () -> service.create(badCidr));

		ManagerApiKeyRequest badWildcard = validRequest();
		badWildcard.setAccountGroupScope("!!vip/*");
		assertThrows(ServiceException.class, () -> service.create(badWildcard));

		ManagerApiKeyRequest loopbackWebhook = validRequest();
		loopbackWebhook.setWebhookUrl("http://127.0.0.1:8080/hook");
		assertThrows(ServiceException.class, () -> service.create(loopbackWebhook));

		ManagerApiKeyRequest localhostWebhook = validRequest();
		localhostWebhook.setWebhookUrl("https://localhost/hook");
		assertThrows(ServiceException.class, () -> service.create(localhostWebhook));

		ManagerApiKeyRequest metadataWebhook = validRequest();
		metadataWebhook.setWebhookUrl("http://169.254.169.254/latest/meta-data");
		assertThrows(ServiceException.class, () -> service.create(metadataWebhook));
	}

	@Test
	void failsClosedWhenTenantContextIsMissing() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn(null);
			ServiceException ex = assertThrows(ServiceException.class, () -> service.list(1, 20, null, null, null));
			assertEquals("缺少租户上下文", ex.getMessage());
			verifyNoInteractions(mapper);
		}
	}

	@Test
	void tradingKeyLifecycleIsTenantScopedAndSupportsFilteredPagination() throws Exception {
		var database = new JdbcDataSource();
		database.setURL("jdbc:h2:mem:keys;MODE=MySQL");
		var configuration = new MybatisConfiguration();
		configuration.setEnvironment(new Environment("keys", new JdbcTransactionFactory(), database));
		var interceptor = new MybatisPlusInterceptor();
		interceptor.addInnerInterceptor(new PaginationInnerInterceptor(DbType.MYSQL));
		configuration.addInterceptor(interceptor);
		configuration.addMapper(ManagerApiKeyMapper.class);
		try (var session = new MybatisSqlSessionFactoryBuilder().build(configuration).openSession();
			 var sql = session.getConnection().createStatement();
			 var auth = mockStatic(AuthUtil.class)) {
			sql.execute("""
				CREATE TABLE blade_manager_api_key (
				  id BIGINT PRIMARY KEY, tenant_id VARCHAR NOT NULL, name VARCHAR, key_type VARCHAR, key_status VARCHAR,
				  remark VARCHAR, secret_hash VARCHAR, masked_key VARCHAR, account_group_scope VARCHAR,
				  default_account_group VARCHAR, trade_instructions_json VARCHAR, order_types_json VARCHAR,
				  allow_create_account BOOLEAN, allow_trade_request BOOLEAN, restrict_specific_accounts BOOLEAN,
				  allowed_account_ids VARCHAR, excluded_account_ids VARCHAR, symbol_group_scope VARCHAR,
				  action_permissions_json VARCHAR, ip_whitelist_json VARCHAR, webhook_url VARCHAR,
				  created_by_name VARCHAR, create_user BIGINT, create_dept BIGINT, create_time TIMESTAMP,
				  update_user BIGINT, update_time TIMESTAMP, status INT, is_deleted INT
				)
				""");
			sql.execute("CREATE TABLE trade_account_group(group_code VARCHAR, is_simulate INT, status VARCHAR, is_deleted INT)");
			sql.execute("INSERT INTO trade_account_group VALUES ('Quotes',1,'1',0),('Inactive',1,'0',0)");
			var keys = new ManagerApiKeyParityService(session.getMapper(ManagerApiKeyMapper.class));
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-a");
			keys.create(validRequest());
			var req = tradingRequest();
			for (String unavailable : List.of("Demo/Inactive", "Real/Quotes", "Demo/Missing")) {
				req.setDefaultAccountGroup(unavailable);
				assertThrows(ServiceException.class, () -> keys.create(req));
			}
			req.setDefaultAccountGroup("Demo/Quotes");
			var created = keys.create(req);
			String id = created.getRecord().getId();
			assertTrue(created.getApiKeySecret().startsWith("lex_tk_"));
			assertFalse(created.toString().contains(created.getApiKeySecret()));
			var detail = keys.detail(id);
			assertEquals("Demo/Quotes", detail.getDefaultAccountGroup());
			assertEquals("Real/*", detail.getAccountGroupScope());
			assertEquals("9007199254740993", detail.getAllowedAccountIds());
			assertEquals("55", detail.getExcludedAccountIds());
			assertTrue(detail.getAllowCreateAccount());
			assertTrue(detail.isAllowTradeRequest());
			assertEquals(List.of("CLOSE_BY", "MODIFY"), detail.getTradeInstructions());
			assertEquals(List.of("BUY", "SELLSTOP"), detail.getOrderTypes());
			assertTrue(detail.getActionPermissions().isEmpty());
			assertEquals(created.getRecord().getMaskedKey(), detail.getMaskedKey());
			req.setName("Another Trading Key");
			keys.create(req);
			var page = keys.list(2, 1, null, null, "TRADING");
			assertEquals(1, page.getManagerCount());
			assertEquals(2, page.getTradingCount());
			assertEquals(2, page.getTotal());
			assertEquals(List.of(id), page.getRecords().stream().map(ManagerApiKeyVO::getId).toList());
			keys.toggleStatus(id, "DISABLED");
			assertEquals(0, keys.list(1, 20, id, "ENABLED", "TRADING").getTotal());
			assertEquals(1, keys.list(1, 20, id, "DISABLED", "TRADING").getTotal());
			var wrongType = validRequest();
			wrongType.setId(id);
			assertThrows(ServiceException.class, () -> keys.update(wrongType));
			var rotated = keys.rotateSecret(id);
			assertTrue(rotated.getApiKeySecret().startsWith("lex_tk_"));
			assertNotEquals(created.getApiKeySecret(), rotated.getApiKeySecret());
			req.setId(id);
			req.setName("Quote only");
			req.setTradeInstructions(List.of());
			req.setOrderTypes(List.of());
			req.setStatus(null);
			req.setAllowCreateAccount(false);
			req.setAccountGroupScope("");
			req.setAllowedAccountIds(null);
			req.setWebhookUrl(null);
			keys.update(req);
			var quoteOnly = keys.detail(id);
			assertEquals(rotated.getRecord().getMaskedKey(), quoteOnly.getMaskedKey());
			assertEquals("DISABLED", quoteOnly.getStatus());
			assertEquals("", quoteOnly.getAccountGroupScope());
			assertNull(quoteOnly.getAllowedAccountIds());
			assertNull(quoteOnly.getWebhookUrl());
			assertFalse(quoteOnly.isAllowTradeRequest());
			assertFalse(quoteOnly.getAllowCreateAccount());
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-b");
			assertEquals(0, keys.list(1, 20, null, null, "TRADING").getTradingCount());
			assertThrows(ServiceException.class, () -> keys.detail(id));
			assertThrows(ServiceException.class, () -> keys.update(req));
			assertThrows(ServiceException.class, () -> keys.toggleStatus(id, "ENABLED"));
			assertThrows(ServiceException.class, () -> keys.rotateSecret(id));
			assertThrows(ServiceException.class, () -> keys.remove(id));
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-a");
			keys.toggleStatus(id, "ENABLED");
			assertEquals("ENABLED", keys.detail(id).getStatus());
			keys.remove(id);
			assertThrows(ServiceException.class, () -> keys.detail(id));
			assertEquals(1, keys.list(1, 20, null, null, "TRADING").getTradingCount());
		}
	}

	@Test
	void rejectsInvalidTradingScopeIdsPermissionsAndCallbacksBeforeWriting() {
		for (String badGroup : List.of("", "*", "Real/*", "Real/../VIP", "Real/A,Demo/B")) {
			var request = tradingRequest();
			request.setDefaultAccountGroup(badGroup);
			assertThrows(ServiceException.class, () -> service.create(request));
		}
		for (String badId : List.of("0", "01", "9223372036854775808", "1,,2", "-1", "all")) {
			var request = tradingRequest();
			request.setAllowedAccountIds(badId);
			assertThrows(ServiceException.class, () -> service.create(request));
		}
		for (String callback : List.of("https://127.1", "http://10.2.1.55", "https://user:pass@example.org", "http://[::1]")) {
			var request = tradingRequest();
			request.setWebhookUrl(callback);
			assertThrows(ServiceException.class, () -> service.create(request));
		}
		var request = tradingRequest();
		request.setAccountGroupScope("");
		assertThrows(ServiceException.class, () -> service.create(request));
		request.setAllowCreateAccount(false);
		request.setTradeInstructions(List.of("DELETE"));
		assertThrows(ServiceException.class, () -> service.create(request));
		request.setTradeInstructions(List.of());
		request.setOrderTypes(List.of("INVALID"));
		assertThrows(ServiceException.class, () -> service.create(request));
		request.setOrderTypes(List.of());
		request.setActionPermissions(Map.of("customer", List.of("EDIT")));
		assertThrows(ServiceException.class, () -> service.create(request));
		verifyNoInteractions(mapper);
	}

	private static ManagerApiKeyRequest tradingRequest() {
		var req = validRequest();
		req.setType("TRADING");
		req.setName("Trading");
		req.setDefaultAccountGroup("Demo/Quotes");
		req.setAccountGroupScope("Real/*");
		req.setSymbolGroupScope(null);
		req.setAllowedAccountIds("55, 9007199254740993, 55");
		req.setExcludedAccountIds("55");
		req.setTradeInstructions(List.of("CLOSE_BY", "MODIFY"));
		req.setOrderTypes(List.of("BUY", "SELLSTOP"));
		req.setAllowCreateAccount(true);
		return req;
	}

	private static ManagerApiKeyRequest validRequest() {
		ManagerApiKeyRequest req = new ManagerApiKeyRequest();
		req.setName("Integration Key");
		req.setType("MANAGER");
		req.setStatus("ENABLED");
		req.setAccountGroupScope("real/*, !real/test");
		req.setSymbolGroupScope("forex/*");
		req.setIpWhitelist(List.of("203.0.113.10", "198.51.100.0/24"));
		req.setWebhookUrl("https://hooks.example.com/lex/events");
		return req;
	}
}
