package org.trade.core.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageActiveSchedule;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageRuleSet;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageSymbolRule;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageTier;
import org.trade.core.parity.entity.LeverageRuleSetEntity;
import org.trade.core.parity.mapper.LeverageRuleSetMapper;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class LeverageRuleParityService {

	public static final int MAX_RULE_SETS = 30;
	public static final int MAX_TIERS_PER_RULE = 20;

	private static final Set<String> VALID_SCOPES = Set.of("volume", "symbol_volume", "notional", "symbol_notional");

	private final LeverageRuleSetMapper ruleSetMapper;

	public List<LeverageRuleSet> list() {
		String tenantId = ParityJsonSupport.requireTenantId();
		return ruleSetMapper.selectList(new LambdaQueryWrapper<LeverageRuleSetEntity>()
				.eq(LeverageRuleSetEntity::getTenantId, tenantId)
				.eq(LeverageRuleSetEntity::getIsDeleted, 0)
				.orderByAsc(LeverageRuleSetEntity::getSortOrder)
				.orderByAsc(LeverageRuleSetEntity::getId))
			.stream()
			.map(this::toDTO)
			.toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public LeverageRuleSet save(LeverageRuleSet payload) {
		if (payload == null || !StringUtils.hasText(payload.getName())) {
			throw new ServiceException("浮动杠杆规则组名称不能为空");
		}
		validateSymbolRules(payload.getRules());

		String tenantId = ParityJsonSupport.requireTenantId();
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		String operator = ParityJsonSupport.resolveOperator();

		boolean isNew = !StringUtils.hasText(payload.getId());
		LeverageRuleSetEntity entity;
		if (isNew) {
			Long existingCount = ruleSetMapper.selectCount(new LambdaQueryWrapper<LeverageRuleSetEntity>()
				.eq(LeverageRuleSetEntity::getTenantId, tenantId)
				.eq(LeverageRuleSetEntity::getIsDeleted, 0));
			if (existingCount != null && existingCount >= MAX_RULE_SETS) {
				throw new ServiceException("浮动杠杆规则组数量已达上限（最多 " + MAX_RULE_SETS + " 条）");
			}
			entity = new LeverageRuleSetEntity();
			entity.setTenantId(tenantId);
			entity.setSortOrder(existingCount != null ? existingCount.intValue() + 1 : 1);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		} else {
			entity = requireOwned(payload.getId(), tenantId);
		}

		entity.setName(payload.getName().trim());
		entity.setDescription(payload.getDescription());
		if (payload.getAssignedGroups() != null) {
			entity.setAssignedGroups(payload.getAssignedGroups().trim());
		} else if (entity.getAssignedGroups() == null) {
			entity.setAssignedGroups("");
		}
		entity.setRulesJson(ParityJsonSupport.toJson(payload.getRules() != null ? payload.getRules() : Collections.emptyList()));
		entity.setUpdatedBy(operator);
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);

		int saved = isNew ? ruleSetMapper.insert(entity) : ruleSetMapper.updateById(entity);
		if (saved != 1) {
			throw new ServiceException("浮动杠杆配置未保存");
		}
		return toDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public void remove(String idStr) {
		String tenantId = ParityJsonSupport.requireTenantId();
		LeverageRuleSetEntity entity = requireOwned(idStr, tenantId);
		entity.setIsDeleted(1);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		ruleSetMapper.updateById(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public void sort(List<String> ids) {
		String tenantId = ParityJsonSupport.requireTenantId();
		if (ids == null || ids.isEmpty()) {
			return;
		}
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		for (int i = 0; i < ids.size(); i++) {
			Long id = ParityJsonSupport.parseId(ids.get(i), "ids[" + i + "]");
			LeverageRuleSetEntity entity = ruleSetMapper.selectOne(new LambdaQueryWrapper<LeverageRuleSetEntity>()
				.eq(LeverageRuleSetEntity::getId, id)
				.eq(LeverageRuleSetEntity::getTenantId, tenantId)
				.eq(LeverageRuleSetEntity::getIsDeleted, 0));
			if (entity != null) {
				entity.setSortOrder(i + 1);
				entity.setUpdateUser(userId);
				entity.setUpdateTime(now);
				ruleSetMapper.updateById(entity);
			}
		}
	}

	@Transactional(rollbackFor = Exception.class)
	public LeverageRuleSet assignGroups(String idStr, String assignedGroups) {
		String tenantId = ParityJsonSupport.requireTenantId();
		LeverageRuleSetEntity entity = requireOwned(idStr, tenantId);
		entity.setAssignedGroups(assignedGroups != null ? assignedGroups.trim() : "");
		entity.setUpdatedBy(ParityJsonSupport.resolveOperator());
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		if (ruleSetMapper.updateById(entity) != 1) {
			throw new ServiceException("浮动杠杆账户组配置未保存");
		}
		return toDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public LeverageRuleSet removeGroups(String idStr, List<String> groupPaths) {
		String tenantId = ParityJsonSupport.requireTenantId();
		LeverageRuleSetEntity entity = requireOwned(idStr, tenantId);
		if (groupPaths != null && !groupPaths.isEmpty() && StringUtils.hasText(entity.getAssignedGroups())) {
			Set<String> toRemove = groupPaths.stream()
				.filter(StringUtils::hasText)
				.map(String::trim)
				.collect(Collectors.toSet());
			String updated = Arrays.stream(entity.getAssignedGroups().split("[,\\r\\n]+"))
				.map(String::trim)
				.filter(StringUtils::hasText)
				.filter(g -> !toRemove.contains(g))
				.collect(Collectors.joining(","));
			entity.setAssignedGroups(updated);
			entity.setUpdatedBy(ParityJsonSupport.resolveOperator());
			entity.setUpdateUser(AuthUtil.getUserId());
			entity.setUpdateTime(LocalDateTime.now());
			if (ruleSetMapper.updateById(entity) != 1) {
				throw new ServiceException("浮动杠杆账户组配置未保存");
			}
		}
		return toDTO(entity);
	}

	public static void validateSymbolRules(List<LeverageSymbolRule> rules) {
		if (rules == null || rules.isEmpty()) {
			return;
		}
		for (int idx = 0; idx < rules.size(); idx++) {
			LeverageSymbolRule rule = rules.get(idx);
			if (rule == null) {
				throw new ServiceException("规则项 #" + (idx + 1) + " 不能为空");
			}
			if (StringUtils.hasText(rule.getScope()) && !VALID_SCOPES.contains(rule.getScope().trim())) {
				throw new ServiceException("无效的浮动杠杆计算维度: " + rule.getScope());
			}
			validateTiers(rule.getTiers(), rule.getName() != null ? rule.getName() : ("rule#" + (idx + 1)));
			validateSchedules(rule.getSchedules());
		}
	}

	public static void validateTiers(List<LeverageTier> tiers, String ruleLabel) {
		if (tiers == null || tiers.isEmpty()) {
			throw new ServiceException(ruleLabel + " 至少需要配置 1 个杠杆阶梯");
		}
		if (tiers.size() > MAX_TIERS_PER_RULE) {
			throw new ServiceException(ruleLabel + " 阶梯数量不能超过 " + MAX_TIERS_PER_RULE + " 档");
		}
		BigDecimal prevUpper = null;
		for (int i = 0; i < tiers.size(); i++) {
			LeverageTier tier = tiers.get(i);
			if (tier == null) {
				throw new ServiceException(ruleLabel + " 阶梯 #" + (i + 1) + " 不能为空");
			}
			boolean isLast = (i == tiers.size() - 1);
			String rawTo = tier.getTo() != null ? tier.getTo().trim() : "";
			if (!StringUtils.hasText(rawTo)) {
				throw new ServiceException(ruleLabel + " 阶梯 #" + (i + 1) + " 上限不能为空");
			}
			if ("INFINITY".equalsIgnoreCase(rawTo)) {
				if (!isLast) {
					throw new ServiceException(ruleLabel + " INFINITY 仅允许配置在最后一个阶梯");
				}
			} else {
				BigDecimal upper = ParityJsonSupport.parseDecimal(rawTo, ruleLabel + ".tiers[" + i + "].to");
				if (upper.compareTo(BigDecimal.ZERO) <= 0) {
					throw new ServiceException(ruleLabel + " 阶梯上限必须大于 0");
				}
				if (prevUpper != null && upper.compareTo(prevUpper) <= 0) {
					throw new ServiceException(ruleLabel + " 阶梯上限必须严格递增");
				}
				prevUpper = upper;
			}

			BigDecimal initialRate = ParityJsonSupport.parseDecimal(tier.getInitialMarginRate(), ruleLabel + ".tiers[" + i + "].initialMarginRate");
			if (initialRate.compareTo(BigDecimal.ZERO) <= 0) {
				throw new ServiceException(ruleLabel + " 初始保证金倍率必须大于 0");
			}
			if (StringUtils.hasText(tier.getMaintenanceMarginRate())) {
				BigDecimal maintRate = ParityJsonSupport.parseDecimal(tier.getMaintenanceMarginRate(), ruleLabel + ".tiers[" + i + "].maintenanceMarginRate");
				if (maintRate.compareTo(BigDecimal.ZERO) < 0) {
					throw new ServiceException(ruleLabel + " 维持保证金倍率不能为负数");
				}
			}
		}
	}

	private static void validateSchedules(List<LeverageActiveSchedule> schedules) {
		if (schedules == null) {
			return;
		}
		for (LeverageActiveSchedule s : schedules) {
			if (s == null) {
				continue;
			}
			if (StringUtils.hasText(s.getDateFrom()) && StringUtils.hasText(s.getDateTo())) {
				LocalDate from = LocalDate.parse(s.getDateFrom().trim());
				LocalDate to = LocalDate.parse(s.getDateTo().trim());
				if (from.isAfter(to)) {
					throw new ServiceException("生效日期起止范围无效: " + s.getDateFrom() + " > " + s.getDateTo());
				}
			}
			if (s.getWeekdays() != null) {
				for (Integer wd : s.getWeekdays()) {
					if (wd == null || wd < 0 || wd > 6) {
						throw new ServiceException("生效星期范围应为 0..6");
					}
				}
			}
			if (s.getMonths() != null) {
				for (Integer m : s.getMonths()) {
					if (m == null || m < 1 || m > 12) {
						throw new ServiceException("生效月份范围应为 1..12");
					}
				}
			}
			if (s.getDates() != null) {
				for (Integer d : s.getDates()) {
					if (d == null || d < 1 || d > 31) {
						throw new ServiceException("生效日期范围应为 1..31");
					}
				}
			}
		}
	}

	private LeverageRuleSetEntity requireOwned(String idStr, String tenantId) {
		Long id = ParityJsonSupport.parseId(idStr, "id");
		LeverageRuleSetEntity entity = ruleSetMapper.selectOne(new LambdaQueryWrapper<LeverageRuleSetEntity>()
			.eq(LeverageRuleSetEntity::getId, id)
			.eq(LeverageRuleSetEntity::getTenantId, tenantId)
			.eq(LeverageRuleSetEntity::getIsDeleted, 0));
		if (entity == null) {
			throw new ServiceException("浮动杠杆规则组不存在");
		}
		return entity;
	}

	private LeverageRuleSet toDTO(LeverageRuleSetEntity entity) {
		LeverageRuleSet dto = new LeverageRuleSet();
		dto.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setName(entity.getName());
		dto.setDescription(entity.getDescription());
		dto.setAssignedGroups(entity.getAssignedGroups() != null ? entity.getAssignedGroups() : "");
		dto.setRules(ParityJsonSupport.fromJsonList(entity.getRulesJson(), new TypeReference<List<LeverageSymbolRule>>() {}));
		dto.setSortOrder(entity.getSortOrder() != null ? entity.getSortOrder() : 0);
		dto.setUpdatedAt(ParityJsonSupport.formatDateTime(entity.getUpdateTime()));
		dto.setUpdatedBy(entity.getUpdatedBy());
		return dto;
	}
}
