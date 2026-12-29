package org.trade.crm.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.jwt.JwtUtil;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.User;
import org.springblade.system.feign.IUserClient;
import org.springblade.system.feign.IUserSearchClient;
import org.springframework.test.util.ReflectionTestUtils;
import org.trade.crm.enums.UsableStatus;
import org.trade.crm.mapper.ClientMapper;
import org.trade.crm.vo.ClientProfile;
import org.trade.crm.vo.page.ClientPageVO;
import org.trade.crm.vo.save.ClientUpdateVO;
import org.trade.crm.vo.search.ClientSearchVO;

import java.io.IOException;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ClientProfileTest {
	private final ClientServiceImpl service = new ClientServiceImpl();
	private final ClientMapper mapper = mock(ClientMapper.class);
	private final IUserClient users = mock(IUserClient.class);
	private final IUserSearchClient search = mock(IUserSearchClient.class);
	private final ClientUpdateVO request = new ClientUpdateVO();
	private final ClientPageVO row = new ClientPageVO();

	@BeforeEach
	void setUp() {
		ReflectionTestUtils.setField(service, "baseMapper", mapper);
		ReflectionTestUtils.setField(service, "userClient", users);
		ReflectionTestUtils.setField(service, "userSearchClient", search);
		User current = new User();
		current.setTenantId("test");
		current.setId(101L);
		current.setStatus(1);
		current.setPhone("1234567");
		current.setEmail("alex@example.test");
		row.setId(current.getId());
		row.setUserInfo(current);
		request.setId(current.getId());
		when(mapper.selectClientPage(any(), argThat(q -> "test".equals(q.getTenantId()) && q.getClientId().equals(101L)), eq(202L)))
			.thenReturn(List.of(row));
		when(users.updateUserInfo(any())).thenReturn(R.data(true));
	}

	private boolean update() {
		try (var auth = mockStatic(AuthUtil.class); var messages = mockStatic(I18nUtil.class)) {
			auth.when(AuthUtil::getUserRole).thenReturn("ordinary");
			auth.when(AuthUtil::getUserId).thenReturn(202L);
			auth.when(AuthUtil::getTenantId).thenReturn("test");
			return service.clientUpdate(request);
		}
	}

	@Test
	void unchangedMasksAndPasswordDoNotReachUserServiceAndKycNameIsLocked() {
		row.setIsKycAuth(true);
		request.setEmail("a**x@example.test");
		request.setPhone("123*4567");
		request.setPassword("ignored");
		request.setRealName("changed");
		request.setName("nickname");
		ClientProfile profile = new ClientProfile();
		profile.setTags(List.of("活跃", "custom"));
		request.setProfile(profile);
		assertTrue(update());
		verify(users).updateUserInfo(argThat(u -> u.getEmail() == null && u.getPhone() == null && u.getPassword() == null
			&& u.getRealName() == null && u.getStatus() == null && "nickname".equals(u.getName())));
		verify(mapper).updateClientProfile(101L, profile, null);
		verifyNoInteractions(search);
	}

	@Test
	void modifiedMasksOrGroupOutsideScopeOrMissingRecordAreRejected() {
		request.setEmail("a**z@example.test");
		assertThrows(IllegalArgumentException.class, this::update);
		request.setEmail(null);
		request.setPhone("123*4568");
		assertThrows(IllegalArgumentException.class, this::update);
		request.setPhone(null);
		request.setClientGroupId(99L);
		assertThrows(IllegalArgumentException.class, this::update);
		request.setId(999L);
		assertThrows(IllegalArgumentException.class, this::update);
		verifyNoInteractions(users, search);
	}

	@Test
	void disableIsIsolatedFromProfileChangesAndPendingClosure() {
		request.setStatus(UsableStatus.DISABLED);
		request.setName("ignored");
		row.setClosureId(21L);
		assertThrows(IllegalArgumentException.class, this::update);
		verifyNoInteractions(users);
		row.setClosureId(null);
		try (var tokens = mockStatic(JwtUtil.class)) {
			var redis = mock(org.springframework.data.redis.core.RedisTemplate.class, RETURNS_DEEP_STUBS);
			tokens.when(JwtUtil::getRedisTemplate).thenReturn(redis);
			assertTrue(update());
			verify(users).updateUserInfo(argThat(u -> u.getStatus() == 0 && u.getId().equals(101L) && u.getName() == null));
			verify(redis.opsForValue()).set(eq("lex:crm:revoked-through:test:101"), anyString());
			tokens.verify(() -> JwtUtil.removeAccessToken("test", "101"));
			tokens.verify(() -> JwtUtil.removeRefreshToken("test", "101"));
		}
	}

	@Test
	void mapperBindsProfileAndSearchFiltersIncludingDisabledAndPendingStatuses() throws IOException {
		var config = new MybatisConfiguration();
		String path = "org/trade/crm/mapper/ClientMapper.xml";
		try (var stream = getClass().getClassLoader().getResourceAsStream(path)) {
			new XMLMapperBuilder(stream, config, path, config.getSqlFragments()).parse();
		}
		var select = config.getMappedStatement(ClientMapper.class.getName() + ".selectClientPage");
		var filter = new ClientSearchVO();
		filter.setTenantId("test");
		filter.setKeyword("customer%_");
		filter.setTag("custom");
		filter.setClientStatus(0);
		var params = Map.of("clientSearch", filter, "operationId", 202L);
		String disabled = select.getBoundSql(params).getSql();
		assertTrue(disabled.contains("cl.id is null and u.status = ?"));
		assertTrue(disabled.contains("u.tenant_id = ?"));
		assertTrue(disabled.contains("json_contains(c.tags, json_quote(?))"));
		assertFalse(disabled.contains(filter.getKeyword()));
		assertTrue(disabled.contains("order by u.create_time desc, c.id desc"));
		filter.setClientStatus(2);
		assertTrue(select.getBoundSql(params).getSql().contains("cl.id is not null"));

		var profile = new ClientProfile();
		profile.setTags(List.of());
		var update = config.getMappedStatement(ClientMapper.class.getName() + ".updateClientProfile");
		var bound = update.getBoundSql(Map.of("id", 101L, "profile", profile));
		assertTrue(bound.getSql().contains("tags = ?"));
		assertFalse(bound.getSql().contains("registration_source"));
	}
}
