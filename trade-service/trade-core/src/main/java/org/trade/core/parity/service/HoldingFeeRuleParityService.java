package org.trade.core.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeChargeEntry;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeRefundPreview;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeRule;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeSymbolItem;
import org.trade.core.parity.entity.HoldingFeeChargeEntity;
import org.trade.core.parity.entity.HoldingFeeRuleEntity;
import org.trade.core.parity.mapper.HoldingFeeChargeMapper;
import org.trade.core.parity.mapper.HoldingFeeRuleMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class HoldingFeeRuleParityService {

	private static final Set<String> VALID_CHARGE_MODES = Set.of(
		"POINTS", "BASE_CURRENCY", "PROFIT_CURRENCY", "MARGIN_CURRENCY", "DEPOSIT_CURRENCY");
	private static final Set<String> VALID_STATUSES = Set.of("ENABLED", "DISABLED");
	private static final Pattern CHARGE_TIME_PATTERN = Pattern.compile("^([01]\\d|2[0-3]):[0-5]\\d$");

	private final HoldingFeeRuleMapper ruleMapper;
	private final HoldingFeeChargeMapper chargeMapper;

	public List<HoldingFeeRule> list() {
		String tenantId = ParityJsonSupport.requireTenantId();
		return ruleMapper.selectList(new LambdaQueryWrapper<HoldingFeeRuleEntity>()
				.eq(HoldingFeeRuleEntity::getTenantId, tenantId)
				.eq(HoldingFeeRuleEntity::getIsDeleted, 0)
				.orderByAsc(HoldingFeeRuleEntity::getSortOrder)
				.orderByAsc(HoldingFeeRuleEntity::getId))
			.stream()
			.map(HoldingFeeRuleParityService::toDTO)
			.toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public HoldingFeeRule save(HoldingFeeRule payload) {
		validateRule(payload);
		String tenantId = ParityJsonSupport.requireTenantId();
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();

		boolean isNew = !StringUtils.hasText(payload.getId());
		HoldingFeeRuleEntity entity;
		if (isNew) {
			Long count = ruleMapper.selectCount(new LambdaQueryWrapper<HoldingFeeRuleEntity>()
				.eq(HoldingFeeRuleEntity::getTenantId, tenantId)
				.eq(HoldingFeeRuleEntity::getIsDeleted, 0));
			entity = new HoldingFeeRuleEntity();
			entity.setTenantId(tenantId);
			entity.setSortOrder(count != null ? count.intValue() + 1 : 1);
			entity.setCreatedBy(ParityJsonSupport.resolveOperator());
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		} else {
			entity = requireOwned(payload.getId(), tenantId, true);
		}

		entity.setName(payload.getName().trim());
		entity.setStatus(payload.getStatus().trim().toUpperCase(Locale.ROOT));
		entity.setAccountGroupExpression(payload.getAccountGroupExpression() != null ? payload.getAccountGroupExpression().trim() : "");
		entity.setIncludeAccounts(payload.getIncludeAccounts() != null ? payload.getIncludeAccounts().trim() : "");
		entity.setExcludeAccounts(payload.getExcludeAccounts() != null ? payload.getExcludeAccounts().trim() : "");
		entity.setChargeMode(payload.getChargeMode().trim().toUpperCase(Locale.ROOT));
		entity.setExemptionDays(payload.getExemptionDays() != null ? payload.getExemptionDays() : 0);
		entity.setChargeFrequencyDays(payload.getChargeFrequencyDays() != null ? payload.getChargeFrequencyDays() : 1);
		entity.setCumulative(Boolean.TRUE.equals(payload.getCumulative()) ? 1 : 0);
		entity.setWeekdayCoefficientsJson(ParityJsonSupport.toJson(payload.getWeekdayCoefficients() != null ? payload.getWeekdayCoefficients() : Collections.emptyMap()));
		entity.setChargeTime(payload.getChargeTime().trim());
		entity.setServerTimeZone(StringUtils.hasText(payload.getServerTimeZone()) ? payload.getServerTimeZone().trim() : "UTC+0");
		entity.setSkipBalanceCheck(Boolean.TRUE.equals(payload.getSkipBalanceCheck()) ? 1 : 0);
		entity.setRemark(payload.getRemark());
		entity.setSymbolsJson(ParityJsonSupport.toJson(payload.getSymbols() != null ? payload.getSymbols() : Collections.emptyList()));
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);

		int saved = isNew ? ruleMapper.insert(entity) : ruleMapper.updateById(entity);
		if (saved != 1) {
			throw new ServiceException("持仓费规则未保存");
		}
		return toDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public void remove(String idStr) {
		String tenantId = ParityJsonSupport.requireTenantId();
		HoldingFeeRuleEntity entity = requireOwned(idStr, tenantId, true);
		entity.setIsDeleted(1);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		ruleMapper.updateById(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public HoldingFeeRule toggleStatus(String idStr, String status) {
		if (!StringUtils.hasText(status) || !VALID_STATUSES.contains(status.trim().toUpperCase(Locale.ROOT))) {
			throw new ServiceException("无效的持仓费规则状态: " + status);
		}
		String tenantId = ParityJsonSupport.requireTenantId();
		HoldingFeeRuleEntity entity = requireOwned(idStr, tenantId, true);
		entity.setStatus(status.trim().toUpperCase(Locale.ROOT));
		if ("ENABLED".equals(entity.getStatus())) validateRule(toDTO(entity));
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		if (ruleMapper.updateById(entity) != 1) {
			throw new ServiceException("持仓费规则状态未更新");
		}
		return toDTO(entity);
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
			HoldingFeeRuleEntity entity = ruleMapper.selectOne(new LambdaQueryWrapper<HoldingFeeRuleEntity>()
				.eq(HoldingFeeRuleEntity::getId, id)
				.eq(HoldingFeeRuleEntity::getTenantId, tenantId)
				.eq(HoldingFeeRuleEntity::getIsDeleted, 0)
				.last("FOR UPDATE"));
			if (entity != null) {
				entity.setSortOrder(i + 1);
				entity.setUpdateUser(userId);
				entity.setUpdateTime(now);
				ruleMapper.updateById(entity);
			}
		}
	}

	public List<HoldingFeeChargeEntry> getOrderCharges(String orderId) {
		String tenantId = ParityJsonSupport.requireTenantId();
		if (!StringUtils.hasText(orderId)) {
			return Collections.emptyList();
		}
		return chargeMapper.selectList(new LambdaQueryWrapper<HoldingFeeChargeEntity>()
				.eq(HoldingFeeChargeEntity::getTenantId, tenantId)
				.eq(HoldingFeeChargeEntity::getIsDeleted, 0)
				.eq(HoldingFeeChargeEntity::getOrderId, orderId.trim())
				.orderByAsc(HoldingFeeChargeEntity::getChargeDate)
				.orderByAsc(HoldingFeeChargeEntity::getId))
			.stream()
			.map(this::toChargeDTO)
			.toList();
	}

	public HoldingFeeRefundPreview buildRefundPreview(String orderId, List<HoldingFeeChargeEntry> entries) {
		BigDecimal totalCharged = BigDecimal.ZERO;
		String currency = "USD";
		if (entries != null) {
			for (HoldingFeeChargeEntry entry : entries) {
				if (entry == null) {
					continue;
				}
				if (StringUtils.hasText(entry.getCurrency())) {
					currency = entry.getCurrency();
				}
				if (StringUtils.hasText(entry.getAmount())) {
					totalCharged = totalCharged.add(ParityJsonSupport.parseDecimal(entry.getAmount(), "amount"));
				}
			}
		}
		BigDecimal refund = totalCharged.abs().setScale(2, RoundingMode.HALF_UP);
		HoldingFeeRefundPreview preview = new HoldingFeeRefundPreview();
		preview.setOrderId(orderId);
		preview.setTotalCharged(totalCharged.setScale(2, RoundingMode.HALF_UP).toPlainString());
		preview.setRefundAmount(refund.toPlainString());
		preview.setBalanceOrderType("Balance:Charge");
		preview.setRefundRemark("Refund holding fee for order #" + orderId);
		preview.setChargeCount(entries != null ? entries.size() : 0);
		preview.setCurrency(currency);
		return preview;
	}

	public static BigDecimal calculateHoldingFee(BigDecimal feeRate, BigDecimal lots, BigDecimal weekdayCoefficient, int scale) {
		if (feeRate == null || lots == null || weekdayCoefficient == null) {
			throw new ServiceException("持仓费计算参数不能为空");
		}
		if (lots.compareTo(BigDecimal.ZERO) < 0 || weekdayCoefficient.compareTo(BigDecimal.ZERO) < 0) {
			throw new ServiceException("手数与星期系数不能为负数");
		}
		int safeScale = Math.max(0, Math.min(scale, 8));
		return feeRate.multiply(lots).multiply(weekdayCoefficient).setScale(safeScale, RoundingMode.HALF_UP);
	}

	@Transactional(rollbackFor = Exception.class)
	public List<HoldingFeeSymbolItem> importCsvSymbols(String ruleId, String csvContent) {
		List<HoldingFeeSymbolItem> parsed = parseCsvSymbols(csvContent);
		if (StringUtils.hasText(ruleId)) {
			String tenantId = ParityJsonSupport.requireTenantId();
			HoldingFeeRuleEntity entity = requireOwned(ruleId, tenantId, true);
			entity.setSymbolsJson(ParityJsonSupport.toJson(parsed));
			validateRule(toDTO(entity));
			entity.setUpdateUser(AuthUtil.getUserId());
			entity.setUpdateTime(LocalDateTime.now());
			ruleMapper.updateById(entity);
		}
		return parsed;
	}

	public static List<HoldingFeeSymbolItem> parseCsvSymbols(String csvContent) {
		if (!StringUtils.hasText(csvContent)) {
			throw new ServiceException("CSV 内容不能为空");
		}
		String[] lines = csvContent.split("\\r?\\n");
		List<HoldingFeeSymbolItem> items = new ArrayList<>();
		for (int i = 0; i < lines.length; i++) {
			String line = lines[i].trim();
			if (!StringUtils.hasText(line)) {
				continue;
			}
			String[] parts = line.split(",");
			if (i == 0 && parts.length >= 1 && "symbol".equalsIgnoreCase(parts[0].trim())) {
				continue;
			}
			if (parts.length < 3) {
				throw new ServiceException("CSV 第 " + (i + 1) + " 行格式错误，需包含 symbol,buyFee,sellFee");
			}
			String sym = parts[0].trim();
			if (!StringUtils.hasText(sym)) {
				throw new ServiceException("CSV 第 " + (i + 1) + " 行品种不能为空");
			}
			BigDecimal buyFee = ParityJsonSupport.parseDecimal(parts[1], "buyFee(row " + (i + 1) + ")");
			BigDecimal sellFee = ParityJsonSupport.parseDecimal(parts[2], "sellFee(row " + (i + 1) + ")");
			HoldingFeeSymbolItem item = new HoldingFeeSymbolItem();
			item.setSymbol(sym);
			item.setBuyFee(buyFee.stripTrailingZeros().toPlainString());
			item.setSellFee(sellFee.stripTrailingZeros().toPlainString());
			items.add(item);
		}
		return items;
	}

	public String exportCsvSymbols(String ruleId) {
		String tenantId = ParityJsonSupport.requireTenantId();
		HoldingFeeRuleEntity entity = requireOwned(ruleId, tenantId, false);
		List<HoldingFeeSymbolItem> items = ParityJsonSupport.fromJsonList(
			entity.getSymbolsJson(), new TypeReference<List<HoldingFeeSymbolItem>>() {});
		StringBuilder sb = new StringBuilder("symbol,buyFee,sellFee\n");
		for (HoldingFeeSymbolItem item : items) {
			sb.append(item.getSymbol()).append(',')
				.append(item.getBuyFee()).append(',')
				.append(item.getSellFee()).append('\n');
		}
		return sb.toString();
	}

	public static void validateRule(HoldingFeeRule payload) {
		if (payload == null || !StringUtils.hasText(payload.getName())) {
			throw new ServiceException("持仓费规则名称不能为空");
		}
		String status = payload.getStatus() != null ? payload.getStatus().trim().toUpperCase(Locale.ROOT) : "";
		if (!VALID_STATUSES.contains(status)) {
			throw new ServiceException("无效的规则状态: " + payload.getStatus());
		}
		String mode = payload.getChargeMode() != null ? payload.getChargeMode().trim().toUpperCase(Locale.ROOT) : "";
		if (!VALID_CHARGE_MODES.contains(mode)) {
			throw new ServiceException("无效的计费模式: " + payload.getChargeMode());
		}
		if (payload.getExemptionDays() != null && payload.getExemptionDays() < 0) {
			throw new ServiceException("豁免天数不能为负数");
		}
		if (payload.getChargeFrequencyDays() != null && payload.getChargeFrequencyDays() < 0) {
			throw new ServiceException("计费周期天数不能为负数");
		}
		if (!StringUtils.hasText(payload.getChargeTime()) || !CHARGE_TIME_PATTERN.matcher(payload.getChargeTime().trim()).matches()) {
			throw new ServiceException("扣费时间格式必须为 HH:mm");
		}
		try {
			if (StringUtils.hasText(payload.getServerTimeZone())) java.time.ZoneId.of(payload.getServerTimeZone().trim());
		} catch (java.time.DateTimeException invalid) {
			throw new ServiceException("无效的持仓费时区");
		}
		if ("ENABLED".equals(status) && (
			!StringUtils.hasText(payload.getAccountGroupExpression()) && !StringUtils.hasText(payload.getIncludeAccounts())
			|| payload.getSymbols() == null || payload.getSymbols().isEmpty()
			|| payload.getWeekdayCoefficients() == null || payload.getWeekdayCoefficients().values().stream().noneMatch(StringUtils::hasText))) {
			throw new ServiceException("启用持仓费规则需要账户范围、交易品种和星期系数");
		}
		if (payload.getWeekdayCoefficients() != null) {
			for (Map.Entry<String, String> entry : payload.getWeekdayCoefficients().entrySet()) {
				String key = entry.getKey();
				try {
					int day = Integer.parseInt(key);
					if (day < 0 || day > 6 || key.length() != 1) {
						throw new ServiceException("星期系数键值必须在 0..6 之间");
					}
				} catch (NumberFormatException e) {
					throw new ServiceException("星期系数键值必须为数字 0..6: " + key);
				}
				if (StringUtils.hasText(entry.getValue())) {
					BigDecimal coeff = ParityJsonSupport.parseDecimal(entry.getValue(), "weekdayCoefficients[" + key + "]");
					if (coeff.compareTo(BigDecimal.ZERO) < 0) {
						throw new ServiceException("星期系数不能为负数");
					}
				}
			}
		}
		if (payload.getSymbols() != null) {
			Set<String> symbols = new java.util.HashSet<>();
			for (HoldingFeeSymbolItem item : payload.getSymbols()) {
				if (item == null || !StringUtils.hasText(item.getSymbol())) {
					throw new ServiceException("品种持仓费配置中品种名称不能为空");
				}
				if (!symbols.add(item.getSymbol().trim().toUpperCase(Locale.ROOT))) throw new ServiceException("品种不能重复");
				ParityJsonSupport.parseDecimal(item.getBuyFee(), item.getSymbol() + ".buyFee");
				ParityJsonSupport.parseDecimal(item.getSellFee(), item.getSymbol() + ".sellFee");
			}
		}
	}

	private HoldingFeeRuleEntity requireOwned(String idStr, String tenantId, boolean forUpdate) {
		Long id = ParityJsonSupport.parseId(idStr, "id");
		HoldingFeeRuleEntity entity = ruleMapper.selectOne(new LambdaQueryWrapper<HoldingFeeRuleEntity>()
			.eq(HoldingFeeRuleEntity::getId, id)
			.eq(HoldingFeeRuleEntity::getTenantId, tenantId)
			.eq(HoldingFeeRuleEntity::getIsDeleted, 0)
			.last(forUpdate, "FOR UPDATE"));
		if (entity == null) {
			throw new ServiceException("持仓费规则不存在");
		}
		return entity;
	}

	static HoldingFeeRule toDTO(HoldingFeeRuleEntity entity) {
		HoldingFeeRule dto = new HoldingFeeRule();
		dto.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setName(entity.getName());
		dto.setStatus(entity.getStatus());
		dto.setAccountGroupExpression(entity.getAccountGroupExpression() != null ? entity.getAccountGroupExpression() : "");
		dto.setIncludeAccounts(entity.getIncludeAccounts() != null ? entity.getIncludeAccounts() : "");
		dto.setExcludeAccounts(entity.getExcludeAccounts() != null ? entity.getExcludeAccounts() : "");
		dto.setChargeMode(entity.getChargeMode());
		dto.setExemptionDays(entity.getExemptionDays() != null ? entity.getExemptionDays() : 0);
		dto.setChargeFrequencyDays(entity.getChargeFrequencyDays() != null ? entity.getChargeFrequencyDays() : 1);
		dto.setCumulative(Integer.valueOf(1).equals(entity.getCumulative()));
		dto.setWeekdayCoefficients(ParityJsonSupport.fromJsonMap(
			entity.getWeekdayCoefficientsJson(), new TypeReference<Map<String, String>>() {}));
		dto.setChargeTime(entity.getChargeTime());
		dto.setServerTimeZone(entity.getServerTimeZone());
		dto.setSkipBalanceCheck(Integer.valueOf(1).equals(entity.getSkipBalanceCheck()));
		dto.setRemark(entity.getRemark());
		dto.setSymbols(ParityJsonSupport.fromJsonList(
			entity.getSymbolsJson(), new TypeReference<List<HoldingFeeSymbolItem>>() {}));
		dto.setSortOrder(entity.getSortOrder() != null ? entity.getSortOrder() : 0);
		dto.setCreatedAt(ParityJsonSupport.formatDateTime(entity.getCreateTime()));
		dto.setUpdatedAt(ParityJsonSupport.formatDateTime(entity.getUpdateTime()));
		dto.setCreatedBy(entity.getCreatedBy());
		return dto;
	}

	private HoldingFeeChargeEntry toChargeDTO(HoldingFeeChargeEntity entity) {
		HoldingFeeChargeEntry dto = new HoldingFeeChargeEntry();
		dto.setChargeId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setOrderId(entity.getOrderId());
		dto.setChargeDate(entity.getChargeDate());
		dto.setAmount(entity.getAmount() != null ? entity.getAmount().toPlainString() : "0.00");
		dto.setCurrency(entity.getCurrency());
		dto.setRemark(entity.getRemark());
		return dto;
	}
}
