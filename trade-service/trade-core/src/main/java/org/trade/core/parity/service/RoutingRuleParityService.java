package org.trade.core.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.core.parity.dto.RoutingDTOs.RoutingConditionItem;
import org.trade.core.parity.dto.RoutingDTOs.RoutingLogItem;
import org.trade.core.parity.dto.RoutingDTOs.RoutingLogQuery;
import org.trade.core.parity.dto.RoutingDTOs.RoutingPreprocessingConfig;
import org.trade.core.parity.dto.RoutingDTOs.RoutingRule;
import org.trade.core.parity.entity.RoutingLogEntity;
import org.trade.core.parity.entity.RoutingRuleEntity;
import org.trade.core.parity.mapper.RoutingLogMapper;
import org.trade.core.parity.mapper.RoutingRuleMapper;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class RoutingRuleParityService {

	public static final int MAX_ROUTING_RULES = 32;

	private static final Set<String> VALID_ACTIONS = Set.of("GATEWAY", "DEALER", "INTERNAL_B_BOOK", "REJECT");
	private static final Set<String> VALID_PRICE_MODES = Set.of("MARKET_PRICE", "REQUEST_PRICE", "BEST_LP", "VWAP");

	private final RoutingRuleMapper ruleMapper;
	private final RoutingLogMapper logMapper;

	public List<RoutingRule> list(String keyword, Boolean enabled) {
		String tenantId = ParityJsonSupport.requireTenantId();
		LambdaQueryWrapper<RoutingRuleEntity> wrapper = new LambdaQueryWrapper<RoutingRuleEntity>()
			.eq(RoutingRuleEntity::getTenantId, tenantId)
			.eq(RoutingRuleEntity::getIsDeleted, 0)
			.orderByAsc(RoutingRuleEntity::getPriority)
			.orderByAsc(RoutingRuleEntity::getId);
		if (StringUtils.hasText(keyword)) {
			String kw = keyword.trim();
			wrapper.and(w -> w.like(RoutingRuleEntity::getName, kw)
				.or().like(RoutingRuleEntity::getTargetGatewayName, kw)
				.or().like(RoutingRuleEntity::getRemark, kw));
		}
		if (enabled != null) {
			wrapper.eq(RoutingRuleEntity::getEnabled, enabled ? 1 : 0);
		}
		return ruleMapper.selectList(wrapper).stream().map(RoutingRuleParityService::toDTO).toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public RoutingRule save(RoutingRule payload) {
		validateRule(payload);
		String tenantId = ParityJsonSupport.requireTenantId();
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();

		boolean isNew = !StringUtils.hasText(payload.getId());
		RoutingRuleEntity entity;
		if (isNew) {
			Long existingCount = ruleMapper.selectCount(new LambdaQueryWrapper<RoutingRuleEntity>()
				.eq(RoutingRuleEntity::getTenantId, tenantId)
				.eq(RoutingRuleEntity::getIsDeleted, 0));
			if (existingCount != null && existingCount >= MAX_ROUTING_RULES) {
				throw new ServiceException("路由规则数量已达上限（最多 " + MAX_ROUTING_RULES + " 条）");
			}
			entity = new RoutingRuleEntity();
			entity.setTenantId(tenantId);
			entity.setPriority(payload.getPriority() != null && payload.getPriority() > 0
				? payload.getPriority() : (existingCount != null ? existingCount.intValue() + 1 : 1));
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		} else {
			entity = requireOwned(payload.getId(), tenantId);
			if (payload.getPriority() != null && payload.getPriority() > 0) {
				entity.setPriority(payload.getPriority());
			}
		}

		entity.setName(payload.getName().trim());
		if (isNew || payload.getEnabled()!=null) entity.setEnabled(Boolean.TRUE.equals(payload.getEnabled()) ? 1 : 0);
		entity.setConditionsJson(ParityJsonSupport.toJson(payload.getConditions() != null ? payload.getConditions() : Collections.emptyList()));
		entity.setActionType(payload.getActionType().trim().toUpperCase(Locale.ROOT));
		entity.setTargetGatewayId(payload.getTargetGatewayId());
		entity.setTargetGatewayName(payload.getTargetGatewayName());
		entity.setDealerPriority(payload.getDealerPriority() != null ? payload.getDealerPriority() : 0);
		entity.setDelayMs(payload.getDelayMs() != null ? payload.getDelayMs() : 0);
		entity.setPriceMode(StringUtils.hasText(payload.getPriceMode()) ? payload.getPriceMode().trim().toUpperCase(Locale.ROOT) : "MARKET_PRICE");
		entity.setPreprocessingJson(ParityJsonSupport.toJson(payload.getPreprocessing() != null ? payload.getPreprocessing() : new RoutingPreprocessingConfig()));
		entity.setRemark(payload.getRemark());
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);

		if (Integer.valueOf(1).equals(entity.getEnabled())) validateExecution(entity);
		int saved = isNew ? ruleMapper.insert(entity) : ruleMapper.updateById(entity);
		if (saved != 1) {
			throw new ServiceException("路由规则未保存");
		}
		return toDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean remove(String idStr) {
		String tenantId = ParityJsonSupport.requireTenantId();
		RoutingRuleEntity entity = requireOwned(idStr, tenantId);
		entity.setIsDeleted(1);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		return ruleMapper.updateById(entity) > 0;
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean toggleStatus(String idStr, Boolean enabled) {
		if (enabled == null) {
			throw new ServiceException("enabled 参数不能为空");
		}

		String tenantId = ParityJsonSupport.requireTenantId();
		RoutingRuleEntity entity = requireOwned(idStr, tenantId);
		if (enabled) validateExecution(entity);
		entity.setEnabled(enabled ? 1 : 0);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		return ruleMapper.updateById(entity) > 0;
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean reorder(List<String> ids) {
		String tenantId = ParityJsonSupport.requireTenantId();
		if (ids == null || ids.isEmpty()) {
			return true;
		}
		if (ids.size() > MAX_ROUTING_RULES) {
			throw new ServiceException("排序规则数量不能超过 " + MAX_ROUTING_RULES + " 条");
		}
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		for (int i = 0; i < ids.size(); i++) {
			Long id = ParityJsonSupport.parseId(ids.get(i), "ids[" + i + "]");
			RoutingRuleEntity entity = ruleMapper.selectOne(new LambdaQueryWrapper<RoutingRuleEntity>()
				.eq(RoutingRuleEntity::getId, id)
				.eq(RoutingRuleEntity::getTenantId, tenantId)
				.eq(RoutingRuleEntity::getIsDeleted, 0)
				.last("FOR UPDATE"));
			if (entity != null) {
				entity.setPriority(i + 1);
				entity.setUpdateUser(userId);
				entity.setUpdateTime(now);
				ruleMapper.updateById(entity);
			}
		}
		return true;
	}

	public IPage<RoutingLogItem> listLogs(RoutingLogQuery query) {
		String tenantId = ParityJsonSupport.requireTenantId();
		int current = query != null && query.getCurrent() != null && query.getCurrent() > 0 ? query.getCurrent() : 1;
		int size = query != null && query.getSize() != null && query.getSize() > 0 ? Math.min(query.getSize(), 200) : 20;

		LambdaQueryWrapper<RoutingLogEntity> wrapper = new LambdaQueryWrapper<RoutingLogEntity>()
			.eq(RoutingLogEntity::getTenantId, tenantId)
			.eq(RoutingLogEntity::getIsDeleted, 0)
			.orderByDesc(RoutingLogEntity::getCreateTime)
			.orderByDesc(RoutingLogEntity::getId);

		if (query != null) {
			if (StringUtils.hasText(query.getRuleId())) {
				wrapper.eq(RoutingLogEntity::getRuleId, query.getRuleId().trim());
			}
			if (StringUtils.hasText(query.getSymbol())) {
				wrapper.like(RoutingLogEntity::getSymbol, query.getSymbol().trim());
			}
			if (StringUtils.hasText(query.getAccountId())) {
				wrapper.eq(RoutingLogEntity::getAccountId, query.getAccountId().trim());
			}
			if (StringUtils.hasText(query.getStatus())) {
				wrapper.eq(RoutingLogEntity::getStatus, query.getStatus().trim().toUpperCase(Locale.ROOT));
			}
			LocalDateTime start = ParityJsonSupport.parseDateTime(query.getStartTime(), false);
			if (start != null) {
				wrapper.ge(RoutingLogEntity::getCreateTime, start);
			}
			LocalDateTime end = ParityJsonSupport.parseDateTime(query.getEndTime(), true);
			if (end != null) {
				wrapper.le(RoutingLogEntity::getCreateTime, end);
			}
		}

		Page<RoutingLogEntity> page = logMapper.selectPage(new Page<>(current, size), wrapper);
		Page<RoutingLogItem> voPage = new Page<>(page.getCurrent(), page.getSize(), page.getTotal());
		voPage.setRecords(page.getRecords().stream().map(this::toLogDTO).toList());
		return voPage;
	}

	private void validateExecution(RoutingRuleEntity entity) {
		RoutingRule rule = toDTO(entity);
		OrderRouting.validateActivation(rule);
		if ("GATEWAY".equals(rule.getActionType()) && ruleMapper.gateway(entity.getTenantId(), rule.getTargetGatewayId()) == null)
			throw new ServiceException("请先绑定有效的交易网关和对冲源");
	}

	public static void validateRule(RoutingRule payload) {
		if (payload == null || !StringUtils.hasText(payload.getName())) {
			throw new ServiceException("路由规则名称不能为空");
		}
		String action = payload.getActionType() != null ? payload.getActionType().trim().toUpperCase(Locale.ROOT) : "";
		if (!VALID_ACTIONS.contains(action)) {
			throw new ServiceException("无效的路由动作类型: " + payload.getActionType());
		}
		if ("GATEWAY".equals(action) && !StringUtils.hasText(payload.getTargetGatewayId()) && !StringUtils.hasText(payload.getTargetGatewayName())) {
			throw new ServiceException("路由动作为 GATEWAY 时必须指定目标网关");
		}
		if (StringUtils.hasText(payload.getPriceMode()) && !VALID_PRICE_MODES.contains(payload.getPriceMode().trim().toUpperCase(Locale.ROOT))) {
			throw new ServiceException("无效的价格模式: " + payload.getPriceMode());
		}
		if (payload.getDelayMs() != null && payload.getDelayMs() < 0) {
			throw new ServiceException("延迟毫秒数不能为负数");
		}
		if (payload.getDealerPriority() != null && payload.getDealerPriority() < 0) {
			throw new ServiceException("Dealer 优先级不能为负数");
		}
		if (payload.getPreprocessing() != null) {
			RoutingPreprocessingConfig pre = payload.getPreprocessing();
			if (StringUtils.hasText(pre.getInstantMaxPositiveSlippagePoints())) {
				BigDecimal val = ParityJsonSupport.parseDecimal(pre.getInstantMaxPositiveSlippagePoints(), "instantMaxPositiveSlippagePoints");
				if (val.compareTo(BigDecimal.ZERO) < 0) {
					throw new ServiceException("正滑点上限不能为负数");
				}
			}
			if (StringUtils.hasText(pre.getInstantMaxNegativeSlippagePoints())) {
				BigDecimal val = ParityJsonSupport.parseDecimal(pre.getInstantMaxNegativeSlippagePoints(), "instantMaxNegativeSlippagePoints");
				if (val.compareTo(BigDecimal.ZERO) < 0) {
					throw new ServiceException("负滑点上限不能为负数");
				}
			}
		}
	}

	private RoutingRuleEntity requireOwned(String idStr, String tenantId) {
		Long id = ParityJsonSupport.parseId(idStr, "id");
		RoutingRuleEntity entity = ruleMapper.selectOne(new LambdaQueryWrapper<RoutingRuleEntity>()
			.eq(RoutingRuleEntity::getId, id)
			.eq(RoutingRuleEntity::getTenantId, tenantId)
			.eq(RoutingRuleEntity::getIsDeleted, 0)
			.last("FOR UPDATE"));
		if (entity == null) {
			throw new ServiceException("路由规则不存在");
		}
		return entity;
	}

	static RoutingRule toDTO(RoutingRuleEntity entity) {
		RoutingRule dto = new RoutingRule();
		dto.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setName(entity.getName());
		dto.setEnabled(Integer.valueOf(1).equals(entity.getEnabled()));
		dto.setPriority(entity.getPriority() != null ? entity.getPriority() : 1);
		dto.setConditions(ParityJsonSupport.fromJsonList(entity.getConditionsJson(), new TypeReference<List<RoutingConditionItem>>() {}));
		dto.setActionType(entity.getActionType());
		dto.setTargetGatewayId(entity.getTargetGatewayId());
		dto.setTargetGatewayName(entity.getTargetGatewayName());
		dto.setDealerPriority(entity.getDealerPriority() != null ? entity.getDealerPriority() : 0);
		dto.setDelayMs(entity.getDelayMs() != null ? entity.getDelayMs() : 0);
		dto.setPriceMode(entity.getPriceMode());
		dto.setPreprocessing(ParityJsonSupport.fromJson(entity.getPreprocessingJson(), RoutingPreprocessingConfig.class, new RoutingPreprocessingConfig()));
		dto.setRemark(entity.getRemark());
		dto.setUpdatedAt(ParityJsonSupport.formatDateTime(entity.getUpdateTime()));
		return dto;
	}

	private RoutingLogItem toLogDTO(RoutingLogEntity entity) {
		RoutingLogItem dto = new RoutingLogItem();
		dto.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setRuleId(entity.getRuleId());
		dto.setRuleName(entity.getRuleName());
		dto.setOrderId(entity.getOrderId());
		dto.setAccountId(entity.getAccountId());
		dto.setSymbol(entity.getSymbol());
		dto.setOrderType(entity.getOrderType());
		dto.setVolume(entity.getVolume() != null ? entity.getVolume().stripTrailingZeros().toPlainString() : "0");
		dto.setMatchedAction(entity.getMatchedAction());
		dto.setTargetGatewayName(entity.getTargetGatewayName());
		dto.setDealerPriority(entity.getDealerPriority());
		dto.setDelayMs(entity.getDelayMs() != null ? entity.getDelayMs() : 0);
		dto.setStatus(entity.getStatus());
		dto.setReason(entity.getReason());
		dto.setCreatedAt(ParityJsonSupport.formatDateTime(entity.getCreateTime()));
		return dto;
	}
}
