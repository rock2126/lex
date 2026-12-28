package org.springblade.system.parity;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.system.parity.dto.FirewallRuleRequest;
import org.springblade.system.parity.entity.FirewallConfigEntity;
import org.springblade.system.parity.entity.FirewallRuleEntity;
import org.springblade.system.parity.mapper.FirewallConfigMapper;
import org.springblade.system.parity.mapper.FirewallRuleMapper;
import org.springblade.system.parity.service.FirewallParityService;
import org.springblade.system.parity.support.FirewallRuleValidator;
import org.springblade.system.parity.vo.FirewallApplyResultVO;
import org.springblade.system.parity.vo.FirewallRuleVO;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class FirewallParityTest {

	private final FirewallRuleMapper ruleMapper = mock(FirewallRuleMapper.class);
	private final FirewallConfigMapper configMapper = mock(FirewallConfigMapper.class);
	private final FirewallParityService service = new FirewallParityService(ruleMapper, configMapper);

	@Test
	void validatesSingleIpv4CidrAndLastOctetRanges() {
		var single = FirewallRuleValidator.validateIpExpression("203.0.113.10");
		assertTrue(single.valid());
		assertEquals("203.0.113.10", single.normalized());
		assertTrue(FirewallRuleValidator.isIpMatchingExpression("203.0.113.10", "203.0.113.10"));
		assertFalse(FirewallRuleValidator.isIpMatchingExpression("203.0.113.11", "203.0.113.10"));

		var cidr = FirewallRuleValidator.validateIpExpression("192.168.1.0/24");
		assertTrue(cidr.valid());
		assertTrue(FirewallRuleValidator.isIpMatchingExpression("192.168.1.254", "192.168.1.0/24"));
		assertFalse(FirewallRuleValidator.isIpMatchingExpression("192.168.2.1", "192.168.1.0/24"));

		var range = FirewallRuleValidator.validateIpExpression("10.0.0.10-50");
		assertTrue(range.valid());
		assertTrue(FirewallRuleValidator.isIpMatchingExpression("10.0.0.10", "10.0.0.10-50"));
		assertTrue(FirewallRuleValidator.isIpMatchingExpression("10.0.0.50", "10.0.0.10-50"));
		assertFalse(FirewallRuleValidator.isIpMatchingExpression("10.0.0.51", "10.0.0.10-50"));

		// Invalid cases: leading zero, bad CIDR prefix, inverted range, out-of-range octet
		assertFalse(FirewallRuleValidator.validateIpExpression("192.168.01.1").valid());
		assertFalse(FirewallRuleValidator.validateIpExpression("192.168.1.0/33").valid());
		assertFalse(FirewallRuleValidator.validateIpExpression("10.0.0.50-10").valid());
		assertFalse(FirewallRuleValidator.validateIpExpression("10.0.0.50-50").valid());
		assertFalse(FirewallRuleValidator.validateIpExpression("256.0.0.1").valid());
	}

	@Test
	void selfIpLockoutGuardRespectsPrecedenceAndBlocksAdminLockout() {
		FirewallRuleEntity denyAllAdmin = rule(1L, "DENY", "ADMIN", "198.51.100.0/24", "ACTIVE", true);
		var lockedByDeny = FirewallRuleValidator.checkSelfIpLockout("198.51.100.42", List.of(denyAllAdmin));
		assertTrue(lockedByDeny.lockedOut());
		assertEquals("DENY", lockedByDeny.matchedAction());

		// ALWAYS_ALLOW overrides DENY
		FirewallRuleEntity alwaysAllowSelf = rule(2L, "ALWAYS_ALLOW", "ADMIN", "198.51.100.42", "ACTIVE", true);
		var savedByAlwaysAllow = FirewallRuleValidator.checkSelfIpLockout("198.51.100.42", List.of(denyAllAdmin, alwaysAllowSelf));
		assertFalse(savedByAlwaysAllow.lockedOut());
		assertEquals("ALWAYS_ALLOW", savedByAlwaysAllow.matchedAction());

		// ALLOW whitelist without current IP locks out admin
		FirewallRuleEntity allowOther = rule(3L, "ALLOW", "ALL", "203.0.113.0/24", "ACTIVE", true);
		var lockedByWhitelist = FirewallRuleValidator.checkSelfIpLockout("198.51.100.42", List.of(allowOther));
		assertTrue(lockedByWhitelist.lockedOut());

		// CLIENT-only DENY does not lock out ADMIN
		FirewallRuleEntity clientDeny = rule(4L, "DENY", "CLIENT", "198.51.100.0/24", "ACTIVE", true);
		assertFalse(FirewallRuleValidator.checkSelfIpLockout("198.51.100.42", List.of(clientDeny)).lockedOut());
	}

	@Test
	void createRejectsSelfIpLockoutAndPersistsValidDraftWithTenantId() {
		try (var auth = mockStatic(AuthUtil.class)) {
			BladeUser user = new BladeUser();
			user.setUserId(101L);
			user.setNickName("AdminUser");
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-a");
			auth.when(AuthUtil::getUserId).thenReturn(101L);
			auth.when(AuthUtil::getUser).thenReturn(user);

			when(ruleMapper.selectList(any())).thenReturn(List.of());

			FirewallRuleRequest lockoutReq = new FirewallRuleRequest();
			lockoutReq.setAction("DENY");
			lockoutReq.setScope("ADMIN");
			lockoutReq.setIpExpression("198.51.100.0/24");

			assertThrows(ServiceException.class, () -> service.create(lockoutReq, "198.51.100.7"));
			verify(ruleMapper, never()).insert(any(FirewallRuleEntity.class));

			FirewallRuleRequest safeReq = new FirewallRuleRequest();
			safeReq.setAction("ALWAYS_ALLOW");
			safeReq.setScope("ADMIN");
			safeReq.setIpExpression("198.51.100.7");
			safeReq.setRemark("Office egress");

			when(ruleMapper.insert(any(FirewallRuleEntity.class))).thenAnswer(inv -> {
				FirewallRuleEntity entity = inv.getArgument(0);
				entity.setId(9001L);
				return 1;
			});

			FirewallRuleVO created = service.create(safeReq, "198.51.100.7");
			assertEquals("9001", created.getId());
			assertEquals("PENDING_ADD", created.getStatus());

			ArgumentCaptor<FirewallRuleEntity> captor = ArgumentCaptor.forClass(FirewallRuleEntity.class);
			verify(ruleMapper).insert(captor.capture());
			assertEquals("tenant-a", captor.getValue().getTenantId());
			assertEquals("PENDING_ADD", captor.getValue().getRuleStatus());
		}
	}

	@Test
	void applyActivatesPendingRulesAndDeletesPendingDelete() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("000000");
			auth.when(AuthUtil::getUserId).thenReturn(1L);

			FirewallRuleEntity pendingAdd = rule(11L, "ALWAYS_ALLOW", "ADMIN", "10.1.1.5", "PENDING_ADD", true);
			FirewallRuleEntity pendingDel = rule(12L, "DENY", "CLIENT", "10.2.2.2", "PENDING_DELETE", true);
			when(ruleMapper.selectList(any())).thenReturn(List.of(pendingAdd, pendingDel));
			when(configMapper.selectOne(any())).thenReturn(null);

			FirewallApplyResultVO result = service.apply("10.1.1.5");
			assertEquals(2, result.getAppliedCount());
			assertNotNull(result.getAppliedAt());

			verify(ruleMapper).deleteById(12L);
			verify(ruleMapper).updateById(argThat((FirewallRuleEntity e) ->
				Long.valueOf(11L).equals(e.getId()) && "ACTIVE".equals(e.getRuleStatus())));
			verify(configMapper).insert(any(FirewallConfigEntity.class));
		}
	}

	@Test
	void failsClosedWhenTenantContextIsMissing() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("  ");
			ServiceException ex = assertThrows(ServiceException.class, () -> service.overview("10.1.1.5"));
			assertEquals("缺少租户上下文", ex.getMessage());
			verifyNoInteractions(ruleMapper, configMapper);
		}
	}

	private static FirewallRuleEntity rule(Long id, String action, String scope, String ip, String status, boolean enabled) {
		FirewallRuleEntity e = new FirewallRuleEntity();
		e.setId(id);
		e.setTenantId("000000");
		e.setAction(action);
		e.setScope(scope);
		e.setIpExpression(ip);
		e.setRuleStatus(status);
		e.setEnabled(enabled);
		e.setIsDeleted(0);
		return e;
	}
}
