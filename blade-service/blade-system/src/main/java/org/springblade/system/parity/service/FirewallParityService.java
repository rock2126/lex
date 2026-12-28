package org.springblade.system.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.utils.Func;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.system.parity.dto.FirewallRuleRequest;
import org.springblade.system.parity.entity.FirewallConfigEntity;
import org.springblade.system.parity.entity.FirewallRuleEntity;
import org.springblade.system.parity.mapper.FirewallConfigMapper;
import org.springblade.system.parity.mapper.FirewallRuleMapper;
import org.springblade.system.parity.support.FirewallRuleValidator;
import org.springblade.system.parity.vo.FirewallApplyResultVO;
import org.springblade.system.parity.vo.FirewallConfigOverviewVO;
import org.springblade.system.parity.vo.FirewallRuleListVO;
import org.springblade.system.parity.vo.FirewallRuleVO;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class FirewallParityService {

	private final FirewallRuleMapper firewallRuleMapper;
	private final FirewallConfigMapper firewallConfigMapper;

	public FirewallRuleListVO list(Integer current, Integer size, String action, String scope,
								   String ruleStatus, String keyword, String currentIp) {
		String tenantId = resolveTenantId();
		int pageNum = current != null && current > 0 ? current : 1;
		int pageSize = size != null && size > 0 ? Math.min(size, 200) : 20;

		List<FirewallRuleEntity> allRules = loadTenantRules(tenantId);
		int pendingCount = (int) allRules.stream()
			.filter(r -> !"ACTIVE".equals(r.getRuleStatus()))
			.count();

		String kw = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
		List<FirewallRuleEntity> filtered = allRules.stream()
			.filter(r -> StringUtil.isBlank(action) || action.equals(r.getAction()))
			.filter(r -> StringUtil.isBlank(scope) || scope.equals(r.getScope()))
			.filter(r -> StringUtil.isBlank(ruleStatus) || ruleStatus.equals(r.getRuleStatus()))
			.filter(r -> kw.isEmpty()
				|| (r.getIpExpression() != null && r.getIpExpression().toLowerCase(Locale.ROOT).contains(kw))
				|| (r.getRemark() != null && r.getRemark().toLowerCase(Locale.ROOT).contains(kw)))
			.toList();

		int fromIndex = Math.min((pageNum - 1) * pageSize, filtered.size());
		int toIndex = Math.min(fromIndex + pageSize, filtered.size());
		List<FirewallRuleVO> pageRecords = filtered.subList(fromIndex, toIndex).stream()
			.map(this::toVO)
			.toList();

		FirewallConfigEntity config = loadTenantConfig(tenantId);

		FirewallRuleListVO result = new FirewallRuleListVO();
		result.setRecords(pageRecords);
		result.setTotal(filtered.size());
		result.setCurrentIp(currentIp);
		result.setBlockMessage(config != null && StringUtil.isNotBlank(config.getBlockMessage())
			? config.getBlockMessage()
			: FirewallRuleValidator.DEFAULT_BLOCK_MESSAGE);
		result.setPendingChangeCount(pendingCount);
		result.setLastAppliedAt(formatIso(config != null ? config.getLastAppliedAt() : null));
		return result;
	}

	public FirewallConfigOverviewVO overview(String currentIp) {
		String tenantId = resolveTenantId();
		List<FirewallRuleEntity> allRules = loadTenantRules(tenantId);
		int pendingCount = (int) allRules.stream()
			.filter(r -> !"ACTIVE".equals(r.getRuleStatus()))
			.count();
		FirewallConfigEntity config = loadTenantConfig(tenantId);

		FirewallConfigOverviewVO vo = new FirewallConfigOverviewVO();
		vo.setCurrentIp(currentIp);
		vo.setBlockMessage(config != null && StringUtil.isNotBlank(config.getBlockMessage())
			? config.getBlockMessage()
			: FirewallRuleValidator.DEFAULT_BLOCK_MESSAGE);
		vo.setPendingChangeCount(pendingCount);
		vo.setLastAppliedAt(formatIso(config != null ? config.getLastAppliedAt() : null));
		return vo;
	}

	@Transactional(rollbackFor = Exception.class)
	public FirewallRuleVO create(FirewallRuleRequest request, String currentIp) {
		String tenantId = resolveTenantId();
		FirewallRuleValidator.ValidationResult ipCheck = validateRuleRequest(request);

		FirewallRuleEntity entity = new FirewallRuleEntity();
		entity.setTenantId(tenantId);
		entity.setAction(request.getAction().trim());
		entity.setScope(request.getScope().trim());
		entity.setIpExpression(ipCheck.normalized());
		entity.setRemark(normalizeRemark(request.getRemark()));
		entity.setEnabled(request.getEnabled() == null || request.getEnabled());
		entity.setRuleStatus("PENDING_ADD");
		entity.setStatus(1);
		entity.setIsDeleted(0);

		Date now = new Date();
		String operator = resolveOperatorName();
		Long userId = AuthUtil.getUserId();
		entity.setCreateUser(userId);
		entity.setUpdateUser(userId);
		entity.setCreatedByName(operator);
		entity.setUpdatedByName(operator);
		entity.setCreateTime(now);
		entity.setUpdateTime(now);

		List<FirewallRuleEntity> simulated = new ArrayList<>(loadTenantRules(tenantId));
		simulated.add(entity);
		FirewallRuleValidator.SelfLockoutResult lockout = FirewallRuleValidator.checkSelfIpLockout(currentIp, simulated);
		if (lockout.lockedOut()) {
			throw new ServiceException(lockout.reason());
		}

		firewallRuleMapper.insert(entity);
		return toVO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public FirewallRuleVO update(FirewallRuleRequest request, String currentIp) {
		if (request == null || StringUtil.isBlank(request.getId())) {
			throw new ServiceException("规则 ID 不能为空");
		}
		String tenantId = resolveTenantId();
		Long id = parseId(request.getId());
		FirewallRuleEntity existing = findTenantRuleOrThrow(tenantId, id);
		FirewallRuleValidator.ValidationResult ipCheck = validateRuleRequest(request);

		// Snapshot original active values if first modification since last apply
		if ("ACTIVE".equals(existing.getRuleStatus())) {
			existing.setPrevAction(existing.getAction());
			existing.setPrevScope(existing.getScope());
			existing.setPrevIpExpression(existing.getIpExpression());
			existing.setPrevRemark(existing.getRemark());
			existing.setPrevEnabled(existing.getEnabled());
		}

		FirewallRuleEntity candidate = new FirewallRuleEntity();
		candidate.setId(existing.getId());
		candidate.setTenantId(tenantId);
		candidate.setAction(request.getAction().trim());
		candidate.setScope(request.getScope().trim());
		candidate.setIpExpression(ipCheck.normalized());
		candidate.setRemark(normalizeRemark(request.getRemark()));
		candidate.setEnabled(request.getEnabled() == null ? Boolean.TRUE : request.getEnabled());
		candidate.setRuleStatus("PENDING_ADD".equals(existing.getRuleStatus()) ? "PENDING_ADD" : "PENDING_UPDATE");
		candidate.setIsDeleted(0);

		List<FirewallRuleEntity> allRules = loadTenantRules(tenantId);
		List<FirewallRuleEntity> simulated = allRules.stream()
			.map(r -> r.getId().equals(existing.getId()) ? candidate : r)
			.toList();
		FirewallRuleValidator.SelfLockoutResult lockout = FirewallRuleValidator.checkSelfIpLockout(currentIp, simulated);
		if (lockout.lockedOut()) {
			throw new ServiceException(lockout.reason());
		}

		existing.setAction(candidate.getAction());
		existing.setScope(candidate.getScope());
		existing.setIpExpression(candidate.getIpExpression());
		existing.setRemark(candidate.getRemark());
		existing.setEnabled(candidate.getEnabled());
		existing.setRuleStatus(candidate.getRuleStatus());
		existing.setUpdateUser(AuthUtil.getUserId());
		existing.setUpdatedByName(resolveOperatorName());
		existing.setUpdateTime(new Date());

		firewallRuleMapper.updateById(existing);
		return toVO(existing);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean remove(String idStr, String currentIp) {
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		FirewallRuleEntity existing = findTenantRuleOrThrow(tenantId, id);

		List<FirewallRuleEntity> allRules = loadTenantRules(tenantId);
		List<FirewallRuleEntity> simulated = allRules.stream()
			.filter(r -> !r.getId().equals(existing.getId()))
			.toList();
		FirewallRuleValidator.SelfLockoutResult lockout = FirewallRuleValidator.checkSelfIpLockout(currentIp, simulated);
		if (lockout.lockedOut()) {
			throw new ServiceException("删除该规则会导致当前管理端 IP 被锁定：" + lockout.reason());
		}

		if ("PENDING_ADD".equals(existing.getRuleStatus())) {
			firewallRuleMapper.deleteById(existing.getId());
			return true;
		}

		if ("ACTIVE".equals(existing.getRuleStatus())) {
			existing.setPrevAction(existing.getAction());
			existing.setPrevScope(existing.getScope());
			existing.setPrevIpExpression(existing.getIpExpression());
			existing.setPrevRemark(existing.getRemark());
			existing.setPrevEnabled(existing.getEnabled());
		}
		existing.setRuleStatus("PENDING_DELETE");
		existing.setUpdateUser(AuthUtil.getUserId());
		existing.setUpdatedByName(resolveOperatorName());
		existing.setUpdateTime(new Date());
		firewallRuleMapper.updateById(existing);
		return true;
	}

	@Transactional(rollbackFor = Exception.class)
	public FirewallApplyResultVO apply(String currentIp) {
		String tenantId = resolveTenantId();
		List<FirewallRuleEntity> allRules = loadTenantRules(tenantId);

		FirewallRuleValidator.SelfLockoutResult lockout = FirewallRuleValidator.checkSelfIpLockout(currentIp, allRules);
		if (lockout.lockedOut()) {
			throw new ServiceException(lockout.reason());
		}

		int appliedCount = 0;
		Date now = new Date();
		Long userId = AuthUtil.getUserId();
		String operator = resolveOperatorName();

		for (FirewallRuleEntity rule : allRules) {
			if ("ACTIVE".equals(rule.getRuleStatus())) {
				continue;
			}
			appliedCount++;
			if ("PENDING_DELETE".equals(rule.getRuleStatus())) {
				firewallRuleMapper.deleteById(rule.getId());
			} else {
				rule.setRuleStatus("ACTIVE");
				rule.setPrevAction(null);
				rule.setPrevScope(null);
				rule.setPrevIpExpression(null);
				rule.setPrevRemark(null);
				rule.setPrevEnabled(null);
				rule.setUpdateUser(userId);
				rule.setUpdatedByName(operator);
				rule.setUpdateTime(now);
				firewallRuleMapper.updateById(rule);
			}
		}

		FirewallConfigEntity config = loadTenantConfig(tenantId);
		if (config == null) {
			config = new FirewallConfigEntity();
			config.setTenantId(tenantId);
			config.setBlockMessage(FirewallRuleValidator.DEFAULT_BLOCK_MESSAGE);
			config.setLastAppliedAt(now);
			config.setCreateUser(userId);
			config.setUpdateUser(userId);
			config.setCreateTime(now);
			config.setUpdateTime(now);
			config.setStatus(1);
			config.setIsDeleted(0);
			firewallConfigMapper.insert(config);
		} else {
			config.setLastAppliedAt(now);
			config.setUpdateUser(userId);
			config.setUpdateTime(now);
			firewallConfigMapper.updateById(config);
		}

		return new FirewallApplyResultVO(appliedCount, formatIso(now));
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean discard() {
		String tenantId = resolveTenantId();
		List<FirewallRuleEntity> allRules = loadTenantRules(tenantId);
		Date now = new Date();
		Long userId = AuthUtil.getUserId();
		String operator = resolveOperatorName();

		for (FirewallRuleEntity rule : allRules) {
			if ("PENDING_ADD".equals(rule.getRuleStatus())) {
				firewallRuleMapper.deleteById(rule.getId());
			} else if ("PENDING_UPDATE".equals(rule.getRuleStatus()) || "PENDING_DELETE".equals(rule.getRuleStatus())) {
				if (StringUtil.isNotBlank(rule.getPrevAction())) {
					rule.setAction(rule.getPrevAction());
				}
				if (StringUtil.isNotBlank(rule.getPrevScope())) {
					rule.setScope(rule.getPrevScope());
				}
				if (StringUtil.isNotBlank(rule.getPrevIpExpression())) {
					rule.setIpExpression(rule.getPrevIpExpression());
				}
				if (rule.getPrevEnabled() != null) {
					rule.setEnabled(rule.getPrevEnabled());
				}
				if ("PENDING_UPDATE".equals(rule.getRuleStatus())) {
					rule.setRemark(rule.getPrevRemark());
				}
				rule.setRuleStatus("ACTIVE");
				rule.setPrevAction(null);
				rule.setPrevScope(null);
				rule.setPrevIpExpression(null);
				rule.setPrevRemark(null);
				rule.setPrevEnabled(null);
				rule.setUpdateUser(userId);
				rule.setUpdatedByName(operator);
				rule.setUpdateTime(now);
				firewallRuleMapper.updateById(rule);
			}
		}
		return true;
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean updateBlockMessage(String blockMessage) {
		if (StringUtil.isBlank(blockMessage)) {
			throw new ServiceException("拦截提示语不能为空");
		}
		String trimmed = blockMessage.trim();
		if (trimmed.length() > FirewallRuleValidator.BLOCK_MESSAGE_MAX_LENGTH) {
			throw new ServiceException("拦截提示语不能超过 " + FirewallRuleValidator.BLOCK_MESSAGE_MAX_LENGTH + " 字");
		}

		String tenantId = resolveTenantId();
		FirewallConfigEntity config = loadTenantConfig(tenantId);
		Date now = new Date();
		Long userId = AuthUtil.getUserId();

		if (config == null) {
			config = new FirewallConfigEntity();
			config.setTenantId(tenantId);
			config.setBlockMessage(trimmed);
			config.setCreateUser(userId);
			config.setUpdateUser(userId);
			config.setCreateTime(now);
			config.setUpdateTime(now);
			config.setStatus(1);
			config.setIsDeleted(0);
			firewallConfigMapper.insert(config);
		} else {
			config.setBlockMessage(trimmed);
			config.setUpdateUser(userId);
			config.setUpdateTime(now);
			firewallConfigMapper.updateById(config);
		}
		return true;
	}

	private FirewallRuleValidator.ValidationResult validateRuleRequest(FirewallRuleRequest request) {
		if (request == null) {
			throw new ServiceException("防火墙规则参数不能为空");
		}
		if (StringUtil.isBlank(request.getAction()) || !FirewallRuleValidator.VALID_ACTIONS.contains(request.getAction().trim())) {
			throw new ServiceException("无效的规则动作，必须为 ALLOW、DENY 或 ALWAYS_ALLOW");
		}
		if (StringUtil.isBlank(request.getScope()) || !FirewallRuleValidator.VALID_SCOPES.contains(request.getScope().trim())) {
			throw new ServiceException("无效的生效范围，必须为 CLIENT、ADMIN 或 ALL");
		}
		if (request.getRemark() != null && request.getRemark().trim().length() > FirewallRuleValidator.REMARK_MAX_LENGTH) {
			throw new ServiceException("备注长度不能超过 " + FirewallRuleValidator.REMARK_MAX_LENGTH + " 字");
		}
		FirewallRuleValidator.ValidationResult ipCheck = FirewallRuleValidator.validateIpExpression(request.getIpExpression());
		if (!ipCheck.valid()) {
			throw new ServiceException(ipCheck.message());
		}
		return ipCheck;
	}

	private List<FirewallRuleEntity> loadTenantRules(String tenantId) {
		LambdaQueryWrapper<FirewallRuleEntity> wrapper = Wrappers.<FirewallRuleEntity>lambdaQuery()
			.eq(FirewallRuleEntity::getTenantId, tenantId)
			.orderByDesc(FirewallRuleEntity::getCreateTime)
			.orderByDesc(FirewallRuleEntity::getId);
		return firewallRuleMapper.selectList(wrapper);
	}

	private FirewallConfigEntity loadTenantConfig(String tenantId) {
		LambdaQueryWrapper<FirewallConfigEntity> wrapper = Wrappers.<FirewallConfigEntity>lambdaQuery()
			.eq(FirewallConfigEntity::getTenantId, tenantId)
			.last("LIMIT 1");
		return firewallConfigMapper.selectOne(wrapper);
	}

	private FirewallRuleEntity findTenantRuleOrThrow(String tenantId, Long id) {
		LambdaQueryWrapper<FirewallRuleEntity> wrapper = Wrappers.<FirewallRuleEntity>lambdaQuery()
			.eq(FirewallRuleEntity::getId, id)
			.eq(FirewallRuleEntity::getTenantId, tenantId);
		FirewallRuleEntity entity = firewallRuleMapper.selectOne(wrapper);
		if (entity == null) {
			throw new ServiceException("防火墙规则不存在或无权访问");
		}
		return entity;
	}

	private FirewallRuleVO toVO(FirewallRuleEntity entity) {
		FirewallRuleVO vo = new FirewallRuleVO();
		vo.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		vo.setAction(entity.getAction());
		vo.setScope(entity.getScope());
		vo.setIpExpression(entity.getIpExpression());
		vo.setRemark(entity.getRemark());
		vo.setStatus(entity.getRuleStatus());
		vo.setEnabled(!Boolean.FALSE.equals(entity.getEnabled()));
		vo.setDeleted(Integer.valueOf(1).equals(entity.getIsDeleted()));
		vo.setCreatedBy(entity.getCreatedByName());
		vo.setCreatedAt(formatIso(entity.getCreateTime()));
		vo.setUpdatedBy(entity.getUpdatedByName());
		vo.setUpdatedAt(formatIso(entity.getUpdateTime()));
		return vo;
	}

	private static String normalizeRemark(String remark) {
		if (remark == null) {
			return null;
		}
		String trimmed = remark.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	private static Long parseId(String idStr) {
		if (StringUtil.isBlank(idStr)) {
			throw new ServiceException("规则 ID 不能为空");
		}
		try {
			return Long.parseLong(idStr.trim());
		} catch (NumberFormatException ex) {
			throw new ServiceException("无效的规则 ID");
		}
	}

	private static String resolveTenantId() {
		String tenantId = AuthUtil.getTenantId();
		if (StringUtil.isBlank(tenantId)) {
			throw new ServiceException("缺少租户上下文");
		}
		return tenantId.trim();
	}

	private static String resolveOperatorName() {
		BladeUser user = AuthUtil.getUser();
		if (user == null) {
			return "system";
		}
		if (StringUtil.isNotBlank(user.getNickName())) {
			return user.getNickName();
		}
		if (StringUtil.isNotBlank(user.getUserName())) {
			return user.getUserName();
		}
		return Func.toStrWithEmpty(user.getAccount(), "system");
	}

	private static String formatIso(Date date) {
		return date == null ? null : Instant.ofEpochMilli(date.getTime()).toString();
	}
}
