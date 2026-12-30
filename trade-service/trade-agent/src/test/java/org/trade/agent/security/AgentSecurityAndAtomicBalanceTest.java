package org.trade.agent.security;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.MappedStatement;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.MockedStatic;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.trade.agent.dto.CommissionRecordsDTO;
import org.trade.agent.dto.ModifyPwdDTO;
import org.trade.agent.dto.SendCheckCodeDTO;
import org.trade.agent.dto.UsersDTO;
import org.trade.agent.enums.JumpEnum;
import org.trade.agent.enums.RegTypeEnum;
import org.trade.agent.enums.SourceEnum;
import org.trade.agent.enums.UserTypeEnum;
import org.trade.agent.mapper.UsersMapper;
import org.trade.agent.service.IUsersService;
import org.trade.agent.service.UserServiceHelper;
import org.trade.agent.service.impl.CommissionRecordsServiceImpl;
import org.trade.agent.service.impl.UsersServiceImpl;
import org.trade.crm.feign.IClient;
import org.trade.crm.vo.ClientSaveReqVO;

import java.io.InputStream;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AgentSecurityAndAtomicBalanceTest {

	private static void setField(Object target, String name, Object val) throws Exception {
		Class<?> c = target.getClass();
		while (c != null) {
			try {
				Field f = c.getDeclaredField(name);
				f.setAccessible(true);
				f.set(target, val);
				return;
			} catch (NoSuchFieldException e) {
				c = c.getSuperclass();
			}
		}
		throw new NoSuchFieldException(name);
	}

	@Test
	void clearAgentIdPreservesSubtreeScopeForAgentPlatformAndSqlEnforcesClosure() throws Exception {
		UserServiceHelper helper = new UserServiceHelper();
		UsersDTO agentSearch = new UsersDTO();
		agentSearch.setPlatformType(UserTypeEnum.AGENT);
		agentSearch.setAgentId(100L);
		agentSearch.setUserName("alice");

		helper.clearAgentIdIfUserInfoProvided(agentSearch);
		assertEquals(100L, agentSearch.getAgentId(), "Agent portal search must never clear agentId");

		UsersDTO managerSearch = new UsersDTO();
		managerSearch.setPlatformType(UserTypeEnum.USER);
		managerSearch.setAgentId(0L);
		managerSearch.setUserName("alice");
		helper.clearAgentIdIfUserInfoProvided(managerSearch);
		assertNull(managerSearch.getAgentId());

		MybatisConfiguration cfg = new MybatisConfiguration();
		String resource = "org/trade/agent/mapper/UsersMapper.xml";
		try (InputStream is = Thread.currentThread().getContextClassLoader().getResourceAsStream(resource)) {
			assertNotNull(is);
			new XMLMapperBuilder(is, cfg, resource, cfg.getSqlFragments()).parse();
		}

		MappedStatement ms = cfg.getMappedStatement("org.trade.agent.mapper.UsersMapper.selectUsersPage");
		Map<String, Object> params = new HashMap<>();
		params.put("dto", agentSearch);
		BoundSql boundSql = ms.getBoundSql(params);
		String sql = boundSql.getSql().replaceAll("\\s+", " ").trim();
		assertTrue(sql.contains("agent_users_closure WHERE ancestor = ?"),
			"Agent search must scope results to agent_users_closure subtree, got: " + sql);
	}

	@Test
	void commissionRecordsJumpClEnforcesSubtreeAuthorization() throws Exception {
		CommissionRecordsServiceImpl svc = new CommissionRecordsServiceImpl();
		IUsersService usersService = mock(IUsersService.class);
		setField(svc, "usersService", usersService);
		doThrow(new SecurityException("无权访问非本人名下客户数据")).when(usersService).assertInSubtree(999L);

		CommissionRecordsDTO dto = new CommissionRecordsDTO();
		dto.setSourceType(SourceEnum.AGENT);
		dto.setJumpType(JumpEnum.CL);
		dto.setAgentId(999L);

		try (MockedStatic<AuthUtil> auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(100L);
			assertThrows(SecurityException.class, () -> svc.selectCommissionRecordsPage(null, dto));
		}
		verify(usersService).assertInSubtree(999L);
	}

	@Test
	@SuppressWarnings("unchecked")
	void sendCheckCodeRateLimitsAndVerifyLocksOutAfterFiveFailuresAndModifyPwdUsesEmailField() throws Exception {
		RedisTemplate<Object, Object> redis = mock(RedisTemplate.class);
		ValueOperations<Object, Object> ops = mock(ValueOperations.class);
		when(redis.opsForValue()).thenReturn(ops);
		IClient crmClient = mock(IClient.class);

		UsersServiceImpl svc = new UsersServiceImpl();
		setField(svc, "redisTemplate", redis);
		setField(svc, "registerType", RegTypeEnum.EMAIL.getStatus());
		setField(svc, "testUniversalCodeEnabled", false);
		setField(svc, "clientServie", crmClient);

		// Cooldown blocks immediate re-send
		SendCheckCodeDTO sendDto = new SendCheckCodeDTO();
		sendDto.setEmailOrPhone("agent@example.com");
		when(redis.hasKey(endsWith(":cooldown"))).thenReturn(true);
		assertThrows(IllegalArgumentException.class, () -> svc.sendCheckCode(sendDto));

		// 5 consecutive wrong codes invalidate OTP key
		when(ops.get("k_otp")).thenReturn(777888);
		AtomicLong fails = new AtomicLong(0);
		when(ops.increment("k_otp:fail", 1L)).thenAnswer(inv -> fails.incrementAndGet());
		for (int i = 0; i < 4; i++) {
			assertThrows(IllegalArgumentException.class, () -> svc.verifyCheckCode("k_otp", "000000"));
		}
		verify(redis).expire("k_otp:fail", 600L, TimeUnit.SECONDS);
		verify(redis, never()).delete("k_otp");
		assertThrows(IllegalArgumentException.class, () -> svc.verifyCheckCode("k_otp", "000000"));
		verify(redis).delete("k_otp");

		// Email mode modifyPwd sets email field rather than phone
		when(ops.get(contains("agent@example.com"))).thenReturn(777888);
		when(crmClient.modifyPwd(any())).thenReturn(R.status(true));
		ModifyPwdDTO pwdDto = new ModifyPwdDTO();
		pwdDto.setEmailOrPhone("agent@example.com");
		pwdDto.setCheckCode("777888");
		pwdDto.setPassword("NewPass123");
		pwdDto.setConfirmPassword("NewPass123");
		assertTrue(svc.modifyPwd(pwdDto));

		ArgumentCaptor<ClientSaveReqVO> cap = ArgumentCaptor.forClass(ClientSaveReqVO.class);
		verify(crmClient).modifyPwd(cap.capture());
		assertEquals("agent@example.com", cap.getValue().getEmail());
		assertNull(cap.getValue().getPhone());
	}

	@Test
	void adjustBalanceAtomicSqlGuardsMinimumBalanceAndUpdatesBothColumns() throws Exception {
		MybatisConfiguration cfg = new MybatisConfiguration();
		String resource = "org/trade/agent/mapper/UsersMapper.xml";
		try (InputStream is = Thread.currentThread().getContextClassLoader().getResourceAsStream(resource)) {
			assertNotNull(is);
			new XMLMapperBuilder(is, cfg, resource, cfg.getSqlFragments()).parse();
		}

		MappedStatement ms = cfg.getMappedStatement("org.trade.agent.mapper.UsersMapper.adjustBalanceAtomic");
		Map<String, Object> params = new HashMap<>();
		params.put("userId", 10L);
		params.put("moneyDelta", new BigDecimal("-50"));
		params.put("frozenDelta", new BigDecimal("50"));
		params.put("minRequiredMoney", new BigDecimal("50"));
		BoundSql boundSql = ms.getBoundSql(params);
		String sql = boundSql.getSql().replaceAll("\\s+", " ").trim();

		assertTrue(sql.contains("money = COALESCE(money, 0) + ?"));
		assertTrue(sql.contains("frozen_money = GREATEST(0, COALESCE(frozen_money, 0) + ?)"));
		assertTrue(sql.contains("AND COALESCE(money, 0) >= ?"));

		// Verify UsersServiceImpl.adjustBalanceAtomic throws on 0 rows affected
		UsersMapper usersMapper = mock(UsersMapper.class);
		when(usersMapper.adjustBalanceAtomic(10L, new BigDecimal("-50"), new BigDecimal("50"), new BigDecimal("50"))).thenReturn(0);
		UsersServiceImpl svc = new UsersServiceImpl();
		setField(svc, "baseMapper", usersMapper);
		assertThrows(IllegalArgumentException.class,
			() -> svc.adjustBalanceAtomic(10L, new BigDecimal("-50"), new BigDecimal("50"), new BigDecimal("50")));
	}
}
