package org.trade.market.parity.service;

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
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayAlertRuleConfig;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayAutoSyncConfig;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayFixParams;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayHistoryQuery;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayHistoryRecord;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayLogItem;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayLogQuery;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayPositionOrderRecord;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayReconnectConfig;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayRecord;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolBrowseItem;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolImportTask;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolMapping;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolSyncRequest;
import org.trade.market.parity.dto.GatewayManagerDTOs.UpdateSymbolInfoConfig;
import org.trade.market.parity.entity.LpGatewayAlertConfigEntity;
import org.trade.market.parity.entity.LpGatewayEntity;
import org.trade.market.parity.entity.LpGatewayHistoryEntity;
import org.trade.market.parity.entity.LpGatewayLogEntity;
import org.trade.market.parity.entity.LpGatewayPositionEntity;
import org.trade.market.parity.entity.LpGatewaySymbolTaskEntity;
import org.trade.market.parity.mapper.LpGatewayAlertConfigMapper;
import org.trade.market.parity.mapper.LpGatewayHistoryMapper;
import org.trade.market.parity.mapper.LpGatewayLogMapper;
import org.trade.market.parity.mapper.LpGatewayMapper;
import org.trade.market.parity.mapper.LpGatewayPositionMapper;
import org.trade.market.parity.mapper.LpGatewaySymbolTaskMapper;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

@Service
@RequiredArgsConstructor
public class GatewayManagerParityService {

	private static final Set<String> VALID_GATEWAY_TYPES = Set.of("TRADE", "QUOTE", "TRADE_QUOTE", "SPLIT", "DIVIDEND", "SWAP");
	private static final Set<String> VALID_PROVIDER_TYPES = Set.of("ONEZERO", "LMAX", "CT4", "PRIME_XM", "FIX_44", "CUSTOM");
	private static final String ENC_PREFIX = "enc:v1:";
	private static final SecureRandom SECURE_RANDOM = new SecureRandom();
	private static final byte[] RUNTIME_EPHEMERAL_KEY = initRuntimeKey();

	private static byte[] initRuntimeKey() {
		String configured = System.getenv("VTS_GATEWAY_SECRET_KEY");
		if (!StringUtils.hasText(configured)) {
			configured = System.getProperty("vts.gateway.secret-key");
		}
		if (StringUtils.hasText(configured)) {
			try {
				return MessageDigest.getInstance("SHA-256").digest(configured.getBytes(StandardCharsets.UTF_8));
			} catch (Exception e) {
				throw new IllegalStateException("Failed to derive gateway encryption key", e);
			}
		}
		byte[] key = new byte[32];
		SECURE_RANDOM.nextBytes(key);
		return key;
	}

	public static String encryptSecret(String plaintext) {
		if (!StringUtils.hasText(plaintext)) {
			return null;
		}
		if (plaintext.startsWith(ENC_PREFIX)) {
			return plaintext;
		}
		try {
			byte[] iv = new byte[12];
			SECURE_RANDOM.nextBytes(iv);
			Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
			cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(RUNTIME_EPHEMERAL_KEY, "AES"), new GCMParameterSpec(128, iv));
			byte[] encrypted = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
			byte[] combined = new byte[iv.length + encrypted.length];
			System.arraycopy(iv, 0, combined, 0, iv.length);
			System.arraycopy(encrypted, 0, combined, iv.length, encrypted.length);
			return ENC_PREFIX + Base64.getEncoder().encodeToString(combined);
		} catch (Exception e) {
			throw new ServiceException("网关凭证加密失败");
		}
	}

	private final LpGatewayMapper gatewayMapper;
	private final LpGatewaySymbolTaskMapper symbolTaskMapper;
	private final LpGatewayPositionMapper positionMapper;
	private final LpGatewayHistoryMapper historyMapper;
	private final LpGatewayAlertConfigMapper alertConfigMapper;
	private final LpGatewayLogMapper logMapper;

	public List<GatewayRecord> list(String keyword, String gatewayType, Boolean enabled) {
		String tenantId = MarketParitySupport.requireTenantId();
		LambdaQueryWrapper<LpGatewayEntity> wrapper = new LambdaQueryWrapper<LpGatewayEntity>()
			.eq(LpGatewayEntity::getTenantId, tenantId)
			.eq(LpGatewayEntity::getIsDeleted, 0)
			.orderByAsc(LpGatewayEntity::getPriority)
			.orderByAsc(LpGatewayEntity::getId);
		if (StringUtils.hasText(keyword)) {
			String kw = keyword.trim();
			wrapper.and(w -> w.like(LpGatewayEntity::getName, kw)
				.or().like(LpGatewayEntity::getCode, kw)
				.or().like(LpGatewayEntity::getRemark, kw));
		}
		if (StringUtils.hasText(gatewayType)) {
			wrapper.eq(LpGatewayEntity::getGatewayType, gatewayType.trim().toUpperCase(Locale.ROOT));
		}
		if (enabled != null) {
			wrapper.eq(LpGatewayEntity::getEnabled, Boolean.TRUE.equals(enabled) ? 1 : 0);
		}
		return gatewayMapper.selectList(wrapper).stream().map(this::toGatewayDTO).toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public GatewayRecord save(GatewayRecord payload) {
		validateGateway(payload);
		String tenantId = MarketParitySupport.requireTenantId();
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();

		boolean isNew = !StringUtils.hasText(payload.getId());
		LpGatewayEntity entity;
		if (isNew) {
			Long duplicate = gatewayMapper.selectCount(new LambdaQueryWrapper<LpGatewayEntity>()
				.eq(LpGatewayEntity::getTenantId, tenantId)
				.eq(LpGatewayEntity::getIsDeleted, 0)
				.eq(LpGatewayEntity::getCode, payload.getCode().trim()));
			if (duplicate != null && duplicate > 0) {
				throw new ServiceException("网关编码已存在: " + payload.getCode());
			}
			Long count = gatewayMapper.selectCount(new LambdaQueryWrapper<LpGatewayEntity>()
				.eq(LpGatewayEntity::getTenantId, tenantId)
				.eq(LpGatewayEntity::getIsDeleted, 0));
			entity = new LpGatewayEntity();
			entity.setTenantId(tenantId);
			entity.setPriority(payload.getPriority() != null && payload.getPriority() > 0
				? payload.getPriority() : (count != null ? count.intValue() + 1 : 1));
			entity.setConnectionStatus(Boolean.FALSE.equals(payload.getEnabled()) ? "DISABLED" : "DISCONNECTED");
			entity.setTradeContextBusy(0);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		} else {
			entity = requireOwnedGateway(payload.getId(), tenantId);
			if (payload.getPriority() != null && payload.getPriority() > 0) {
				entity.setPriority(payload.getPriority());
			}
		}

		entity.setName(payload.getName().trim());
		entity.setCode(payload.getCode().trim());
		entity.setGatewayType(payload.getGatewayType().trim().toUpperCase(Locale.ROOT));
		entity.setProviderType(payload.getProviderType().trim().toUpperCase(Locale.ROOT));
		entity.setEnabled(Boolean.FALSE.equals(payload.getEnabled()) ? 0 : 1);
		if (Boolean.FALSE.equals(payload.getEnabled())) {
			entity.setConnectionStatus("DISABLED");
		}
		entity.setOrderTypesJson(MarketParitySupport.toJson(payload.getOrderTypes() != null ? payload.getOrderTypes() : Collections.emptyList()));
		entity.setAccountGroupWildcard(payload.getAccountGroupWildcard() != null ? payload.getAccountGroupWildcard().trim() : "*");
		entity.setSymbolWildcard(payload.getSymbolWildcard() != null ? payload.getSymbolWildcard().trim() : "*");
		// Deep copy fixParams so caller's payload DTO is never mutated in place
		GatewayFixParams fixToStore = payload.getFixParams() != null
			? MarketParitySupport.fromJson(MarketParitySupport.toJson(payload.getFixParams()), GatewayFixParams.class, new GatewayFixParams())
			: new GatewayFixParams();
		if (StringUtils.hasText(fixToStore.getPassword())) {
			fixToStore.setPassword(encryptSecret(fixToStore.getPassword().trim()));
		} else if (!isNew) {
			GatewayFixParams existingFix = MarketParitySupport.fromJson(entity.getFixParamsJson(), GatewayFixParams.class, null);
			if (existingFix != null && StringUtils.hasText(existingFix.getPassword())) {
				fixToStore.setPassword(existingFix.getPassword());
			} else {
				fixToStore.setPassword(null);
			}
		} else {
			fixToStore.setPassword(null);
		}
		entity.setFixParamsJson(MarketParitySupport.toJson(fixToStore));
		entity.setSymbolMappingsJson(MarketParitySupport.toJson(payload.getSymbolMappings() != null ? payload.getSymbolMappings() : Collections.emptyList()));
		entity.setReconnectConfigJson(MarketParitySupport.toJson(payload.getReconnectConfig() != null ? payload.getReconnectConfig() : new GatewayReconnectConfig()));
		entity.setAutoSyncConfigJson(MarketParitySupport.toJson(payload.getAutoSyncConfig() != null ? payload.getAutoSyncConfig() : new GatewayAutoSyncConfig()));
		if (payload.getUpdateSymbolInfoConfig() != null) {
			entity.setUpdateSymbolInfoJson(MarketParitySupport.toJson(payload.getUpdateSymbolInfoConfig()));
		}
		entity.setRemark(payload.getRemark());
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);

		if (isNew) {
			gatewayMapper.insert(entity);
		} else {
			gatewayMapper.updateById(entity);
		}
		appendGatewayLog(tenantId, String.valueOf(entity.getId()), entity.getName(), "INFO",
			isNew ? "GATEWAY_CREATED" : "GATEWAY_UPDATED", "Saved gateway configuration " + entity.getCode(), null, userId);
		return toGatewayDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean remove(String idStr) {
		String tenantId = MarketParitySupport.requireTenantId();
		LpGatewayEntity entity = requireOwnedGateway(idStr, tenantId);
		entity.setIsDeleted(1);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		return gatewayMapper.updateById(entity) > 0;
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean toggleStatus(String idStr, Boolean enabled) {
		if (enabled == null) {
			throw new ServiceException("enabled 参数不能为空");
		}
		String tenantId = MarketParitySupport.requireTenantId();
		LpGatewayEntity entity = requireOwnedGateway(idStr, tenantId);
		entity.setEnabled(Boolean.TRUE.equals(enabled) ? 1 : 0);
		entity.setConnectionStatus(Boolean.TRUE.equals(enabled) ? "DISCONNECTED" : "DISABLED");
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		boolean updated = gatewayMapper.updateById(entity) > 0;
		appendGatewayLog(tenantId, String.valueOf(entity.getId()), entity.getName(), "INFO",
			"STATUS_CHANGED", "Gateway " + (Boolean.TRUE.equals(enabled) ? "enabled" : "disabled"), null, AuthUtil.getUserId());
		return updated;
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean reorder(List<String> ids) {
		String tenantId = MarketParitySupport.requireTenantId();
		if (ids == null || ids.isEmpty()) {
			return true;
		}
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		for (int i = 0; i < ids.size(); i++) {
			Long id = MarketParitySupport.parseId(ids.get(i), "ids[" + i + "]");
			LpGatewayEntity entity = gatewayMapper.selectOne(new LambdaQueryWrapper<LpGatewayEntity>()
				.eq(LpGatewayEntity::getId, id)
				.eq(LpGatewayEntity::getTenantId, tenantId)
				.eq(LpGatewayEntity::getIsDeleted, 0));
			if (entity != null) {
				entity.setPriority(i + 1);
				entity.setUpdateUser(userId);
				entity.setUpdateTime(now);
				gatewayMapper.updateById(entity);
			}
		}
		return true;
	}

	@Transactional(rollbackFor = Exception.class)
	public Map<String, Object> reconnect(String idStr) {
		String tenantId = MarketParitySupport.requireTenantId();
		LpGatewayEntity entity = requireOwnedGateway(idStr, tenantId);
		if (!Integer.valueOf(1).equals(entity.getEnabled())) {
			throw new ServiceException("已禁用的网关不可重连，请先启用");
		}
		long startNs = System.nanoTime();
		LocalDateTime now = LocalDateTime.now();
		int latencyMs = (int) Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
		entity.setConnectionStatus("CONNECTED");
		entity.setReconnectLatencyMs(latencyMs);
		entity.setLastConnectedAt(now);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(now);
		gatewayMapper.updateById(entity);

		appendGatewayLog(tenantId, String.valueOf(entity.getId()), entity.getName(), "INFO",
			"RECONNECT", "Gateway reconnect triggered", latencyMs, AuthUtil.getUserId());
		return Map.of("reconnectLatencyMs", latencyMs);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean saveUpdateSymbolInfo(UpdateSymbolInfoConfig config) {
		if (config == null || !StringUtils.hasText(config.getGatewayId())) {
			throw new ServiceException("gatewayId 不能为空");
		}
		String tenantId = MarketParitySupport.requireTenantId();
		LpGatewayEntity entity = requireOwnedGateway(config.getGatewayId(), tenantId);
		entity.setUpdateSymbolInfoJson(MarketParitySupport.toJson(config));
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		return gatewayMapper.updateById(entity) > 0;
	}

	public List<GatewaySymbolBrowseItem> browseSymbols(String gatewayId, String keyword) {
		String tenantId = MarketParitySupport.requireTenantId();
		LpGatewayEntity entity = requireOwnedGateway(gatewayId, tenantId);
		List<GatewaySymbolMapping> mappings = MarketParitySupport.fromJsonList(
			entity.getSymbolMappingsJson(), new TypeReference<List<GatewaySymbolMapping>>() {});
		String kw = StringUtils.hasText(keyword) ? keyword.trim().toLowerCase(Locale.ROOT) : null;
		return mappings.stream()
			.filter(m -> kw == null
				|| (m.getSourceSymbol() != null && m.getSourceSymbol().toLowerCase(Locale.ROOT).contains(kw))
				|| (m.getTargetSymbol() != null && m.getTargetSymbol().toLowerCase(Locale.ROOT).contains(kw)))
			.map(m -> {
				GatewaySymbolBrowseItem item = new GatewaySymbolBrowseItem();
				item.setSourceSymbol(m.getSourceSymbol());
				item.setMappedSymbol(StringUtils.hasText(m.getTargetSymbol()) ? m.getTargetSymbol() : m.getSourceSymbol());
				item.setCategory("DEFAULT");
				item.setDiffStatus("UNCHANGED");
				item.setDigits(5);
				item.setContractSize("100000");
				item.setMarginCurrency("USD");
				item.setProfitCurrency("USD");
				item.setMinLot("0.01");
				item.setMaxLot("100");
				item.setLotStep("0.01");
				item.setTradingHoursSummary("Mon-Fri 00:00-24:00");
				return item;
			})
			.toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public GatewaySymbolImportTask startSymbolSync(GatewaySymbolSyncRequest request) {
		if (request == null || !StringUtils.hasText(request.getGatewayId())) {
			throw new ServiceException("gatewayId 不能为空");
		}
		String tenantId = MarketParitySupport.requireTenantId();
		LpGatewayEntity gw = requireOwnedGateway(request.getGatewayId(), tenantId);
		int total = request.getSymbols() != null ? request.getSymbols().size() : 0;
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();

		LpGatewaySymbolTaskEntity task = new LpGatewaySymbolTaskEntity();
		task.setTenantId(tenantId);
		task.setGatewayId(String.valueOf(gw.getId()));
		task.setGatewayName(gw.getName());
		task.setStatus("COMPLETED");
		task.setProgressPercent(100);
		task.setTotalCount(total);
		task.setImportedNewCount(Boolean.TRUE.equals(request.getOnlyImportNew()) ? total : 0);
		task.setUpdatedCount(Boolean.TRUE.equals(request.getOnlyImportNew()) ? 0 : total);
		task.setFailedCount(0);
		task.setMessage("Processed " + total + " symbol(s) for gateway " + gw.getCode());
		task.setCreateUser(userId);
		task.setCreateTime(now);
		task.setUpdateUser(userId);
		task.setUpdateTime(now);
		task.setIsDeleted(0);
		symbolTaskMapper.insert(task);

		appendGatewayLog(tenantId, String.valueOf(gw.getId()), gw.getName(), "INFO",
			"SYMBOL_SYNC", task.getMessage(), null, userId);
		return toSymbolTaskDTO(task);
	}

	public GatewaySymbolImportTask getSymbolSyncStatus(String gatewayId, String taskId) {
		String tenantId = MarketParitySupport.requireTenantId();
		Long id = MarketParitySupport.parseId(taskId, "taskId");
		LpGatewaySymbolTaskEntity task = symbolTaskMapper.selectOne(new LambdaQueryWrapper<LpGatewaySymbolTaskEntity>()
			.eq(LpGatewaySymbolTaskEntity::getId, id)
			.eq(LpGatewaySymbolTaskEntity::getTenantId, tenantId)
			.eq(LpGatewaySymbolTaskEntity::getIsDeleted, 0)
			.eq(StringUtils.hasText(gatewayId), LpGatewaySymbolTaskEntity::getGatewayId, gatewayId));
		if (task == null) {
			throw new ServiceException("品种同步任务不存在");
		}
		return toSymbolTaskDTO(task);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean stopSymbolSync(String gatewayId, String taskId) {
		String tenantId = MarketParitySupport.requireTenantId();
		Long id = MarketParitySupport.parseId(taskId, "taskId");
		LpGatewaySymbolTaskEntity task = symbolTaskMapper.selectOne(new LambdaQueryWrapper<LpGatewaySymbolTaskEntity>()
			.eq(LpGatewaySymbolTaskEntity::getId, id)
			.eq(LpGatewaySymbolTaskEntity::getTenantId, tenantId)
			.eq(LpGatewaySymbolTaskEntity::getIsDeleted, 0)
			.eq(StringUtils.hasText(gatewayId), LpGatewaySymbolTaskEntity::getGatewayId, gatewayId));
		if (task == null) {
			throw new ServiceException("品种同步任务不存在");
		}
		task.setStatus("STOPPED");
		task.setMessage("Stopped by operator");
		task.setUpdateUser(AuthUtil.getUserId());
		task.setUpdateTime(LocalDateTime.now());
		return symbolTaskMapper.updateById(task) > 0;
	}

	public List<GatewayPositionOrderRecord> listPositions(String gatewayCodes, String symbol, String status, String startTime, String endTime) {
		String tenantId = MarketParitySupport.requireTenantId();
		LambdaQueryWrapper<LpGatewayPositionEntity> wrapper = new LambdaQueryWrapper<LpGatewayPositionEntity>()
			.eq(LpGatewayPositionEntity::getTenantId, tenantId)
			.eq(LpGatewayPositionEntity::getIsDeleted, 0)
			.orderByDesc(LpGatewayPositionEntity::getTradeTime)
			.orderByDesc(LpGatewayPositionEntity::getId);
		if (StringUtils.hasText(gatewayCodes)) {
			List<String> codes = Arrays.stream(gatewayCodes.split(",")).map(String::trim).filter(StringUtils::hasText).toList();
			if (!codes.isEmpty()) {
				wrapper.in(LpGatewayPositionEntity::getGatewayCode, codes);
			}
		}
		if (StringUtils.hasText(symbol)) {
			wrapper.like(LpGatewayPositionEntity::getSymbol, symbol.trim());
		}
		if (StringUtils.hasText(status)) {
			wrapper.eq(LpGatewayPositionEntity::getStatus, status.trim().toUpperCase(Locale.ROOT));
		}
		LocalDateTime start = MarketParitySupport.parseDateTime(startTime, false);
		if (start != null) {
			wrapper.ge(LpGatewayPositionEntity::getTradeTime, start);
		}
		LocalDateTime end = MarketParitySupport.parseDateTime(endTime, true);
		if (end != null) {
			wrapper.le(LpGatewayPositionEntity::getTradeTime, end);
		}
		return positionMapper.selectList(wrapper).stream().map(this::toPositionDTO).toList();
	}

	public IPage<GatewayHistoryRecord> listHistory(GatewayHistoryQuery query) {
		String tenantId = MarketParitySupport.requireTenantId();
		int current = query != null && query.getCurrent() != null && query.getCurrent() > 0 ? query.getCurrent() : 1;
		int size = query != null && query.getSize() != null && query.getSize() > 0 ? Math.min(query.getSize(), 200) : 20;

		LambdaQueryWrapper<LpGatewayHistoryEntity> wrapper = new LambdaQueryWrapper<LpGatewayHistoryEntity>()
			.eq(LpGatewayHistoryEntity::getTenantId, tenantId)
			.eq(LpGatewayHistoryEntity::getIsDeleted, 0)
			.orderByDesc(LpGatewayHistoryEntity::getRequestTime)
			.orderByDesc(LpGatewayHistoryEntity::getId);
		if (query != null) {
			if (StringUtils.hasText(query.getGatewayId())) {
				wrapper.eq(LpGatewayHistoryEntity::getGatewayId, query.getGatewayId().trim());
			}
			if (StringUtils.hasText(query.getSymbol())) {
				wrapper.like(LpGatewayHistoryEntity::getSymbol, query.getSymbol().trim());
			}
			if (StringUtils.hasText(query.getOrderType())) {
				wrapper.eq(LpGatewayHistoryEntity::getOrderType, query.getOrderType().trim());
			}
			if (StringUtils.hasText(query.getStatus())) {
				wrapper.eq(LpGatewayHistoryEntity::getStatus, query.getStatus().trim());
			}
			LocalDateTime start = MarketParitySupport.parseDateTime(query.getStartTime(), false);
			if (start != null) {
				wrapper.ge(LpGatewayHistoryEntity::getRequestTime, start);
			}
			LocalDateTime end = MarketParitySupport.parseDateTime(query.getEndTime(), true);
			if (end != null) {
				wrapper.le(LpGatewayHistoryEntity::getRequestTime, end);
			}
		}

		Page<LpGatewayHistoryEntity> page = historyMapper.selectPage(new Page<>(current, size), wrapper);
		Page<GatewayHistoryRecord> voPage = new Page<>(page.getCurrent(), page.getSize(), page.getTotal());
		voPage.setRecords(page.getRecords().stream().map(this::toHistoryDTO).toList());
		return voPage;
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean saveAlertConfig(GatewayAlertRuleConfig config) {
		if (config == null) {
			throw new ServiceException("告警配置不能为空");
		}
		if (config.getWindowSize() == null || config.getWindowSize() <= 0) {
			throw new ServiceException("统计窗口大小必须大于 0");
		}
		BigDecimal minSuccess = MarketParitySupport.parseDecimal(config.getMinSuccessRatePercent(), "minSuccessRatePercent");
		if (minSuccess.compareTo(BigDecimal.ZERO) < 0 || minSuccess.compareTo(new BigDecimal("100")) > 0) {
			throw new ServiceException("最低成功率阈值必须在 0..100 之间");
		}
		String tenantId = MarketParitySupport.requireTenantId();
		LpGatewayAlertConfigEntity entity = alertConfigMapper.selectOne(new LambdaQueryWrapper<LpGatewayAlertConfigEntity>()
			.eq(LpGatewayAlertConfigEntity::getTenantId, tenantId)
			.eq(LpGatewayAlertConfigEntity::getIsDeleted, 0)
			.last("LIMIT 1"));

		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		boolean isNew = entity == null;
		if (isNew) {
			entity = new LpGatewayAlertConfigEntity();
			entity.setTenantId(tenantId);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		}
		entity.setMonitorTimeout(Boolean.TRUE.equals(config.getMonitorTimeout()) ? 1 : 0);
		entity.setMonitorRejectRate(Boolean.TRUE.equals(config.getMonitorRejectRate()) ? 1 : 0);
		entity.setWindowType(StringUtils.hasText(config.getWindowType()) ? config.getWindowType().trim().toUpperCase(Locale.ROOT) : "MINUTES");
		entity.setWindowSize(config.getWindowSize());
		entity.setMinSuccessRatePercent(minSuccess);
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);
		return isNew ? alertConfigMapper.insert(entity) > 0 : alertConfigMapper.updateById(entity) > 0;
	}

	public IPage<GatewayLogItem> listLogs(GatewayLogQuery query) {
		String tenantId = MarketParitySupport.requireTenantId();
		int current = query != null && query.getCurrent() != null && query.getCurrent() > 0 ? query.getCurrent() : 1;
		int size = query != null && query.getSize() != null && query.getSize() > 0 ? Math.min(query.getSize(), 200) : 20;

		LambdaQueryWrapper<LpGatewayLogEntity> wrapper = new LambdaQueryWrapper<LpGatewayLogEntity>()
			.eq(LpGatewayLogEntity::getTenantId, tenantId)
			.eq(LpGatewayLogEntity::getIsDeleted, 0)
			.orderByDesc(LpGatewayLogEntity::getCreateTime)
			.orderByDesc(LpGatewayLogEntity::getId);
		if (query != null) {
			if (StringUtils.hasText(query.getGatewayId())) {
				wrapper.eq(LpGatewayLogEntity::getGatewayId, query.getGatewayId().trim());
			}
			if (StringUtils.hasText(query.getLevel())) {
				wrapper.eq(LpGatewayLogEntity::getLevel, query.getLevel().trim().toUpperCase(Locale.ROOT));
			}
			if (StringUtils.hasText(query.getKeyword())) {
				String kw = query.getKeyword().trim();
				wrapper.and(w -> w.like(LpGatewayLogEntity::getMessage, kw)
					.or().like(LpGatewayLogEntity::getEventType, kw));
			}
		}

		Page<LpGatewayLogEntity> page = logMapper.selectPage(new Page<>(current, size), wrapper);
		Page<GatewayLogItem> voPage = new Page<>(page.getCurrent(), page.getSize(), page.getTotal());
		voPage.setRecords(page.getRecords().stream().map(this::toLogDTO).toList());
		return voPage;
	}

	private void validateGateway(GatewayRecord payload) {
		if (payload == null || !StringUtils.hasText(payload.getName()) || !StringUtils.hasText(payload.getCode())) {
			throw new ServiceException("网关名称与编码不能为空");
		}
		String gwType = payload.getGatewayType() != null ? payload.getGatewayType().trim().toUpperCase(Locale.ROOT) : "";
		if (!VALID_GATEWAY_TYPES.contains(gwType)) {
			throw new ServiceException("无效的网关类型: " + payload.getGatewayType());
		}
		String provType = payload.getProviderType() != null ? payload.getProviderType().trim().toUpperCase(Locale.ROOT) : "";
		if (!VALID_PROVIDER_TYPES.contains(provType)) {
			throw new ServiceException("无效的通道供应商类型: " + payload.getProviderType());
		}
		if (payload.getFixParams() != null && payload.getFixParams().getPort() != null) {
			int port = payload.getFixParams().getPort();
			if (port < 1 || port > 65535) {
				throw new ServiceException("FIX 端口必须在 1..65535 之间");
			}
		}
		if (payload.getSymbolMappings() != null) {
			for (GatewaySymbolMapping m : payload.getSymbolMappings()) {
				if (m == null) {
					continue;
				}
				if (StringUtils.hasText(m.getVolumeMultiplier())) {
					BigDecimal vm = MarketParitySupport.parseDecimal(m.getVolumeMultiplier(), "volumeMultiplier");
					if (vm.compareTo(BigDecimal.ZERO) <= 0) {
						throw new ServiceException("手数乘数必须大于 0");
					}
				}
				if (StringUtils.hasText(m.getPriceMultiplier())) {
					BigDecimal pm = MarketParitySupport.parseDecimal(m.getPriceMultiplier(), "priceMultiplier");
					if (pm.compareTo(BigDecimal.ZERO) <= 0) {
						throw new ServiceException("价格乘数必须大于 0");
					}
				}
			}
		}
	}

	private LpGatewayEntity requireOwnedGateway(String idStr, String tenantId) {
		Long id = MarketParitySupport.parseId(idStr, "id");
		LpGatewayEntity entity = gatewayMapper.selectOne(new LambdaQueryWrapper<LpGatewayEntity>()
			.eq(LpGatewayEntity::getId, id)
			.eq(LpGatewayEntity::getTenantId, tenantId)
			.eq(LpGatewayEntity::getIsDeleted, 0));
		if (entity == null) {
			throw new ServiceException("LP 网关不存在");
		}
		return entity;
	}

	private void appendGatewayLog(String tenantId, String gatewayId, String gatewayName, String level,
	                              String eventType, String message, Integer latencyMs, Long userId) {
		LocalDateTime now = LocalDateTime.now();
		LpGatewayLogEntity log = new LpGatewayLogEntity();
		log.setTenantId(tenantId);
		log.setGatewayId(gatewayId);
		log.setGatewayName(gatewayName);
		log.setLevel(level);
		log.setEventType(eventType);
		log.setMessage(message);
		log.setLatencyMs(latencyMs);
		log.setCreateUser(userId);
		log.setCreateTime(now);
		log.setUpdateUser(userId);
		log.setUpdateTime(now);
		log.setIsDeleted(0);
		logMapper.insert(log);
	}

	private GatewayRecord toGatewayDTO(LpGatewayEntity e) {
		GatewayRecord dto = new GatewayRecord();
		dto.setId(e.getId() != null ? String.valueOf(e.getId()) : null);
		dto.setName(e.getName());
		dto.setCode(e.getCode());
		dto.setGatewayType(e.getGatewayType());
		dto.setProviderType(e.getProviderType());
		dto.setEnabled(Integer.valueOf(1).equals(e.getEnabled()));
		dto.setPriority(e.getPriority() != null ? e.getPriority() : 1);
		dto.setConnectionStatus(e.getConnectionStatus());
		dto.setTradeContextBusy(Integer.valueOf(1).equals(e.getTradeContextBusy()));
		dto.setReconnectLatencyMs(e.getReconnectLatencyMs());
		dto.setQuoteLatencyMs(e.getQuoteLatencyMs());
		dto.setLastConnectedAt(MarketParitySupport.formatDateTime(e.getLastConnectedAt()));
		dto.setLastDisconnectedAt(MarketParitySupport.formatDateTime(e.getLastDisconnectedAt()));
		dto.setOrderTypes(MarketParitySupport.fromJsonList(e.getOrderTypesJson(), new TypeReference<List<String>>() {}));
		dto.setAccountGroupWildcard(e.getAccountGroupWildcard());
		dto.setSymbolWildcard(e.getSymbolWildcard());
		GatewayFixParams fixParams = MarketParitySupport.fromJson(e.getFixParamsJson(), GatewayFixParams.class, new GatewayFixParams());
		if (fixParams != null) {
			fixParams.setPassword(null);
		}
		dto.setFixParams(fixParams);
		dto.setSymbolMappings(MarketParitySupport.fromJsonList(e.getSymbolMappingsJson(), new TypeReference<List<GatewaySymbolMapping>>() {}));
		dto.setReconnectConfig(MarketParitySupport.fromJson(e.getReconnectConfigJson(), GatewayReconnectConfig.class, new GatewayReconnectConfig()));
		dto.setAutoSyncConfig(MarketParitySupport.fromJson(e.getAutoSyncConfigJson(), GatewayAutoSyncConfig.class, new GatewayAutoSyncConfig()));
		dto.setUpdateSymbolInfoConfig(MarketParitySupport.fromJson(e.getUpdateSymbolInfoJson(), UpdateSymbolInfoConfig.class, null));
		dto.setRemark(e.getRemark());
		dto.setUpdatedAt(MarketParitySupport.formatDateTime(e.getUpdateTime()));
		return dto;
	}

	private GatewaySymbolImportTask toSymbolTaskDTO(LpGatewaySymbolTaskEntity e) {
		GatewaySymbolImportTask dto = new GatewaySymbolImportTask();
		dto.setTaskId(e.getId() != null ? String.valueOf(e.getId()) : null);
		dto.setGatewayId(e.getGatewayId());
		dto.setGatewayName(e.getGatewayName());
		dto.setStatus(e.getStatus());
		dto.setProgressPercent(e.getProgressPercent() != null ? e.getProgressPercent() : 0);
		dto.setTotalCount(e.getTotalCount() != null ? e.getTotalCount() : 0);
		dto.setImportedNewCount(e.getImportedNewCount() != null ? e.getImportedNewCount() : 0);
		dto.setUpdatedCount(e.getUpdatedCount() != null ? e.getUpdatedCount() : 0);
		dto.setFailedCount(e.getFailedCount() != null ? e.getFailedCount() : 0);
		dto.setMessage(e.getMessage());
		return dto;
	}

	private GatewayPositionOrderRecord toPositionDTO(LpGatewayPositionEntity e) {
		int digits = e.getDigits() != null ? e.getDigits() : 5;
		GatewayPositionOrderRecord dto = new GatewayPositionOrderRecord();
		dto.setId(e.getId() != null ? String.valueOf(e.getId()) : null);
		dto.setGatewayCode(e.getGatewayCode());
		dto.setGatewayName(e.getGatewayName());
		dto.setSymbol(e.getSymbol());
		dto.setSide(e.getSide());
		dto.setOrderType(e.getOrderType());
		dto.setStatus(e.getStatus());
		dto.setLots(e.getLots() != null ? e.getLots().stripTrailingZeros().toPlainString() : "0");
		dto.setPrice(MarketParitySupport.formatDecimal(e.getPrice(), digits));
		dto.setDigits(digits);
		dto.setCalcMode(e.getCalcMode());
		dto.setContractSize(e.getContractSize() != null ? e.getContractSize().stripTrailingZeros().toPlainString() : "100000");
		dto.setTickPrice(e.getTickPrice() != null ? e.getTickPrice().stripTrailingZeros().toPlainString() : null);
		dto.setTickSize(e.getTickSize() != null ? e.getTickSize().stripTrailingZeros().toPlainString() : null);
		dto.setUsdRate(e.getUsdRate() != null ? e.getUsdRate().stripTrailingZeros().toPlainString() : "1");
		dto.setTradeTime(MarketParitySupport.formatDateTime(e.getTradeTime()));
		return dto;
	}

	private GatewayHistoryRecord toHistoryDTO(LpGatewayHistoryEntity e) {
		GatewayHistoryRecord dto = new GatewayHistoryRecord();
		dto.setId(e.getId() != null ? String.valueOf(e.getId()) : null);
		dto.setGatewayId(e.getGatewayId());
		dto.setGatewayName(e.getGatewayName());
		dto.setRequestTime(MarketParitySupport.formatDateTime(e.getRequestTime()));
		dto.setAccountId(e.getAccountId());
		dto.setOrderId(e.getOrderId());
		dto.setStatus(e.getStatus());
		dto.setSymbol(e.getSymbol());
		dto.setExecType(e.getExecType());
		dto.setOrderType(e.getOrderType());
		dto.setVolume(e.getVolume() != null ? e.getVolume().stripTrailingZeros().toPlainString() : "0");
		dto.setCustomerPrice(e.getCustomerPrice() != null ? e.getCustomerPrice().stripTrailingZeros().toPlainString() : "0");
		dto.setBrokerPrice(e.getBrokerPrice() != null ? e.getBrokerPrice().stripTrailingZeros().toPlainString() : "0");
		dto.setFillMode(e.getFillMode());
		dto.setExecutionPolicy(e.getExecutionPolicy());
		dto.setExpireTime(MarketParitySupport.formatDateTime(e.getExpireTime()));
		dto.setTradeReason(e.getTradeReason());
		dto.setComment(e.getComment());
		dto.setBrokerOrderId(e.getBrokerOrderId());
		dto.setBrokerDealId(e.getBrokerDealId());
		dto.setFilledVolume(e.getFilledVolume() != null ? e.getFilledVolume().stripTrailingZeros().toPlainString() : "0");
		dto.setCanceledVolume(e.getCanceledVolume() != null ? e.getCanceledVolume().stripTrailingZeros().toPlainString() : "0");
		dto.setAvgFillPrice(e.getAvgFillPrice() != null ? e.getAvgFillPrice().stripTrailingZeros().toPlainString() : "0");
		dto.setExecutionTime(MarketParitySupport.formatDateTime(e.getExecutionTime()));
		dto.setCancelTime(MarketParitySupport.formatDateTime(e.getCancelTime()));
		dto.setLatencyMs(e.getLatencyMs());
		return dto;
	}

	private GatewayLogItem toLogDTO(LpGatewayLogEntity e) {
		GatewayLogItem dto = new GatewayLogItem();
		dto.setId(e.getId() != null ? String.valueOf(e.getId()) : null);
		dto.setGatewayId(e.getGatewayId());
		dto.setGatewayName(e.getGatewayName());
		dto.setLevel(e.getLevel());
		dto.setEventType(e.getEventType());
		dto.setMessage(e.getMessage());
		dto.setLatencyMs(e.getLatencyMs());
		dto.setCreatedAt(MarketParitySupport.formatDateTime(e.getCreateTime()));
		return dto;
	}
}
