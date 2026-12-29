package org.trade.crm.service.impl;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.cache.utils.CacheUtil;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.UserInfo;
import org.springblade.system.enums.UserEnum;
import org.springblade.system.feign.IUserClient;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.trade.core.entity.AccountEntity;
import org.trade.core.feign.IAccountClient;
import org.trade.core.feign.IAccountGroupClient;
import org.trade.core.vo.AccountGroupVO;
import org.trade.core.vo.save.AccountCreateVO;
import org.trade.crm.entity.ClientEntity;
import org.trade.crm.entity.OperationChannelRelayion;
import org.trade.crm.mapper.ClientMapper;
import org.trade.crm.mapper.OperationChannelRelayionMapper;
import org.trade.crm.vo.save.ClientSaveVO;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ClientRegistrationTest {
	private final ClientServiceImpl service = new ClientServiceImpl();
	private final ClientMapper clients = mock(ClientMapper.class);
	private final OperationChannelRelayionMapper channels = mock(OperationChannelRelayionMapper.class);
	private final IUserClient users = mock(IUserClient.class);
	private final IAccountClient accounts = mock(IAccountClient.class);
	private final ClientSaveVO request = new ClientSaveVO();

	@BeforeEach
	void setUp() {
		ReflectionTestUtils.setField(service, "baseMapper", clients);
		ReflectionTestUtils.setField(service, "operationChannelRelayionMapper", channels);
		ReflectionTestUtils.setField(service, "userClient", users);
		ReflectionTestUtils.setField(service, "accountClient", accounts);
		ReflectionTestUtils.setField(service, "redisTemplate", mock(RedisTemplate.class, RETURNS_DEEP_STUBS));
		request.setClientGroupId(13L);
		when(users.userInfo(anyString(), anyString())).thenReturn(R.data(new UserInfo()));
		when(users.saveUser(any())).thenReturn(R.data(true));
		when(clients.insert(any(ClientEntity.class))).thenAnswer(call -> {
			ClientEntity client = call.getArgument(0);
			assertNull(client.getId());
			client.setId(101L);
			return 1;
		});
		when(channels.insert(any(OperationChannelRelayion.class))).thenReturn(1);
		when(clients.clientAccountGroup(101L, true)).thenReturn(List.of(group(20L, true), group(21L, true)));
		when(accounts.addAccount(any())).thenAnswer(call -> {
			AccountCreateVO create = call.getArgument(0);
			AccountEntity account = new AccountEntity();
			account.setId(987L);
			account.setClientId(create.getClientId());
			account.setAccountGroupId(create.getAccountGroupId());
			return R.data(account);
		});
	}

	private AccountGroupVO group(Long id, boolean demo) {
		AccountGroupVO group = new AccountGroupVO();
		group.setId(id);
		group.setIsSimulate(demo);
		return group;
	}

	private String register() {
		try (var messages = mockStatic(I18nUtil.class); var cache = mockStatic(CacheUtil.class)) {
			return service.clientSave(request);
		}
	}

	@Test
	void demoOnlyUsesGeneratedCustomerForChannelNotificationAndOneAccount() {
		request.setId(999L);
		assertNotNull(register());
		assertEquals(101L, request.getId());
		verify(channels).insert(argThat((OperationChannelRelayion link) -> link.getClientId().equals(101L)));
		verify(accounts).addAccount(new AccountCreateVO(101L, 20L, null, null));
		verifyNoMoreInteractions(accounts);
	}

	@Test
	void rejectsRegistrationWithoutAnEligibleAccountBeforeSavingRemoteUser() {
		when(clients.clientAccountGroup(101L, true)).thenReturn(List.of());
		assertThrows(IllegalArgumentException.class, this::register);
		verify(users, never()).saveUser(any());
		verifyNoInteractions(accounts, channels);
	}

	@Test
	void failedOrEmptyDemoResponseCannotFinishRegistration() {
		doReturn(R.fail("unavailable"), R.data(new AccountEntity()), null).when(accounts).addAccount(any());
		for (int i = 0; i < 3; i++) assertThrows(IllegalArgumentException.class, this::register);
	}

	@Test
	void mixedRegistrationKeepsRealAccountWhenOptionalDemoFails() {
		when(clients.clientAccountGroup(101L, false)).thenReturn(List.of(group(10L, false)));
		doReturn(R.fail("unavailable")).when(accounts).addAccount(new AccountCreateVO(101L, 20L, null, null));
		assertNotNull(register());
		verify(accounts).addAccount(new AccountCreateVO(101L, 10L, null, null));
		verify(accounts).addAccount(new AccountCreateVO(101L, 20L, null, null));
	}

	@Test
	void agentUsesInvitedGroupAndConfiguredDemo() {
		request.setUserType(UserEnum.AGENT_USER.getCategory());
		request.setAccountGroupId(30L);
		var invitations = mock(IAccountGroupClient.class);
		ReflectionTestUtils.setField(service, "accountGroupClient", invitations);
		when(invitations.getAccountGroup(30L)).thenReturn(R.data("{\"id\":30}"));
		assertNotNull(register());
		verify(accounts).addAccount(new AccountCreateVO(101L, 30L, null, null));
		verify(accounts).addAccount(new AccountCreateVO(101L, 20L, null, null));
		verifyNoMoreInteractions(accounts);
	}
}
