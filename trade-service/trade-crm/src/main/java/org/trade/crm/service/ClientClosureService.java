package org.trade.crm.service;

import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import lombok.RequiredArgsConstructor;
import org.springblade.core.jwt.JwtUtil;
import org.springblade.common.utils.CustomerSessions;
import org.springblade.common.constant.RedisKey;
import org.springblade.core.redis.cache.BladeRedis;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.constant.RoleConstant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.Assert;
import org.trade.crm.mapper.ClientClosureMapper;

import java.util.Arrays;

@Service
@RequiredArgsConstructor
public class ClientClosureService {
	private final ClientClosureMapper mapper;
	private final BladeRedis redis;

	public enum Action { REQUEST, REVOKE, COMPLETE }

	@Transactional(rollbackFor = Exception.class, isolation = Isolation.READ_COMMITTED)
	public String transition(long client, Action action, Long ticket) {
		String tenant = AuthUtil.getTenantId();
		Long actor = AuthUtil.getUserId();
		String role = AuthUtil.getUserRole();
		Assert.hasText(tenant, "Missing tenant");
		Assert.hasText(role, "Missing role");
		Assert.isTrue(actor != null && actor > 0 && client > 0 && client != actor, "Invalid operator");
		var roles = Arrays.stream(role.split(",")).map(String::trim).toList();
		Assert.isTrue(!roles.contains("client"), "Client role cannot manage closure");
		boolean admin = !roles.contains("ordinary") && (roles.contains(RoleConstant.ADMIN) || roles.contains(RoleConstant.ADMINISTRATOR));
		Assert.isTrue(Long.valueOf(client).equals(mapper.lockClient(tenant, client, admin ? null : actor)), "客户不存在或无权限");
		Long current = mapper.pending(tenant, client);
		Assert.isTrue(current == null || current > 0, "Invalid closure ticket");
		if (action == Action.REQUEST) {
			if (current != null) return current.toString();
			verifyEligible(client);
			long id = IdWorker.getId();
			Assert.isTrue(mapper.request(id, tenant, client, actor) == 1, "申请未保存");
			return Long.toString(id);
		}
		Assert.isTrue(current != null && current.equals(ticket), "申请已变化，请刷新后重试");
		boolean cancel = action == Action.REVOKE;
		Assert.isTrue(cancel || action == Action.COMPLETE, "Invalid action");
		var accounts = cancel ? java.util.List.<Long>of() : mapper.lockAccounts(client);
		if (!cancel) verifyEligible(client);
		Assert.isTrue(mapper.resolve(tenant, client, current, actor, cancel) == 1, "申请状态或冷静期不符合要求");
		if (!cancel) {
			Assert.isTrue(mapper.retireDemo(client) == accounts.size(), "请先禁用模拟账户并释放保证金");
			Assert.isTrue(mapper.closeUser(tenant, client) == 1, "客户状态已变化");
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					JwtUtil.getRedisTemplate().opsForValue().set(CustomerSessions.key(tenant, client),
						Long.toString(System.currentTimeMillis()));
					JwtUtil.removeAccessToken(tenant, Long.toString(client));
					JwtUtil.removeRefreshToken(tenant, Long.toString(client));
					for (Long id : accounts) {
						redis.del(RedisKey.ACCOUNT_INFO + "::" + id);
					}
				}
			});
		}
		return current.toString();
	}

	private void verifyEligible(long client) {
		Assert.isTrue(!mapper.blocked(client), "请先处理非模拟账户、未完成订单及待处理的出入金");
	}
}
