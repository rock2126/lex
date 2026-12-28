package org.springblade.system.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.utils.Func;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.system.parity.dto.ManagerApiKeyRequest;
import org.springblade.system.parity.entity.ManagerApiKeyEntity;
import org.springblade.system.parity.mapper.ManagerApiKeyMapper;
import org.springblade.system.parity.support.ManagerApiKeyValidator;
import org.springblade.system.parity.vo.ManagerApiKeyCreateResultVO;
import org.springblade.system.parity.vo.ManagerApiKeyListVO;
import org.springblade.system.parity.vo.ManagerApiKeyVO;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.LinkedHashSet;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ManagerApiKeyParityService {

	private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
	private static final TypeReference<Map<String, List<String>>> ACTION_PERM_TYPE = new TypeReference<>() {};
	private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {};

	private final ManagerApiKeyMapper managerApiKeyMapper;

	public ManagerApiKeyListVO list(Integer current, Integer size, String keyword, String status, String type) {
		String tenantId = resolveTenantId();
		boolean byType = StringUtil.isNotBlank(type);
		boolean byStatus = StringUtil.isNotBlank(status);
		if (byType && !ManagerApiKeyValidator.VALID_TYPES.contains(type)
			|| byStatus && !ManagerApiKeyValidator.VALID_STATUSES.contains(status)) {
			throw new ServiceException("无效的 API Key 类型或状态");
		}
		int pageNum = current != null && current > 0 ? current : 1;
		int pageSize = size != null && size > 0 ? Math.min(size, 200) : 20;
		var query = tenantKeys(tenantId)
			.select(ManagerApiKeyEntity.class, field -> !"secretHash".equals(field.getProperty()))
			.eq(byType, ManagerApiKeyEntity::getKeyType, type)
			.eq(byStatus, ManagerApiKeyEntity::getKeyStatus, status);
		if (StringUtil.isNotBlank(keyword)) {
			String term = keyword.trim();
			query.and(q -> q.like(ManagerApiKeyEntity::getName, term)
				.or().like(ManagerApiKeyEntity::getId, term)
				.or().like(ManagerApiKeyEntity::getRemark, term)
				.or().like(ManagerApiKeyEntity::getMaskedKey, term));
		}
		query.orderByDesc(ManagerApiKeyEntity::getCreateTime).orderByDesc(ManagerApiKeyEntity::getId);
		Page<ManagerApiKeyEntity> page = managerApiKeyMapper.selectPage(new Page<>(pageNum, pageSize), query);
		ManagerApiKeyListVO result = new ManagerApiKeyListVO();
		result.setRecords(page.getRecords().stream().map(this::toVO).toList());
		result.setTotal(page.getTotal());
		result.setManagerCount(managerApiKeyMapper.selectCount(tenantKeys(tenantId).eq(ManagerApiKeyEntity::getKeyType, "MANAGER")));
		result.setTradingCount(managerApiKeyMapper.selectCount(tenantKeys(tenantId).eq(ManagerApiKeyEntity::getKeyType, "TRADING")));
		return result;
	}

	private LambdaQueryWrapper<ManagerApiKeyEntity> tenantKeys(String tenantId) {
		return Wrappers.<ManagerApiKeyEntity>lambdaQuery().eq(ManagerApiKeyEntity::getTenantId, tenantId);
	}

	public ManagerApiKeyVO detail(String idStr) {
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		return toVO(findTenantKeyOrThrow(tenantId, id, false));
	}

	@Transactional(rollbackFor = Exception.class)
	public ManagerApiKeyCreateResultVO create(ManagerApiKeyRequest request) {
		String error = ManagerApiKeyValidator.validatePayload(request);
		if (error != null) {
			throw new ServiceException(error);
		}

		String tenantId = resolveTenantId();
		String keyType = StringUtil.isBlank(request.getType()) ? "MANAGER" : request.getType();
		String plaintextSecret = ManagerApiKeyValidator.generatePlaintextSecret(keyType);
		String secretHash = ManagerApiKeyValidator.sha256Hex(plaintextSecret);
		String maskedKey = ManagerApiKeyValidator.maskSecret(plaintextSecret);

		ManagerApiKeyEntity entity = new ManagerApiKeyEntity();
		entity.setTenantId(tenantId);
		entity.setKeyType(keyType);
		applyEditableFields(entity, request);
		entity.setSecretHash(secretHash);
		entity.setMaskedKey(maskedKey);
		entity.setStatus(1);
		entity.setIsDeleted(0);

		Date now = new Date();
		Long userId = AuthUtil.getUserId();
		entity.setCreateUser(userId);
		entity.setUpdateUser(userId);
		entity.setCreatedByName(resolveOperatorName());
		entity.setCreateTime(now);
		entity.setUpdateTime(now);

		try {
			requireWrite(managerApiKeyMapper.insert(entity));
		} catch (DuplicateKeyException ex) {
			throw new ServiceException("API Key 名称已存在");
		}
		return new ManagerApiKeyCreateResultVO(toVO(entity), plaintextSecret);
	}

	@Transactional(rollbackFor = Exception.class)
	public ManagerApiKeyVO update(ManagerApiKeyRequest request) {
		if (request == null || StringUtil.isBlank(request.getId())) {
			throw new ServiceException("API Key ID 不能为空");
		}
		String error = ManagerApiKeyValidator.validatePayload(request);
		if (error != null) {
			throw new ServiceException(error);
		}

		String tenantId = resolveTenantId();
		Long id = parseId(request.getId());
		ManagerApiKeyEntity existing = findTenantKeyOrThrow(tenantId, id, true);

		if (!existing.getKeyType().equals(StringUtil.isBlank(request.getType()) ? "MANAGER" : request.getType())) {
			throw new ServiceException("不能更改 API Key 类型");
		}
		boolean wasTrading = Boolean.TRUE.equals(existing.getAllowTradeRequest());
		applyEditableFields(existing, request);
		if ("DISABLED".equals(existing.getKeyStatus())) {
			disableBrokers(existing, false);
		} else if (wasTrading && !Boolean.TRUE.equals(existing.getAllowTradeRequest())) {
			disableBrokers(existing, true);
		}
		existing.setUpdateUser(AuthUtil.getUserId());
		existing.setUpdateTime(new Date());

		try {
			requireWrite(managerApiKeyMapper.updateById(existing));
		} catch (DuplicateKeyException ex) {
			throw new ServiceException("API Key 名称已存在");
		}
		return toVO(existing);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean toggleStatus(String idStr, String status) {
		if (StringUtil.isBlank(status) || !ManagerApiKeyValidator.VALID_STATUSES.contains(status.trim())) {
			throw new ServiceException("无效的 API Key 状态，必须为 ENABLED 或 DISABLED");
		}
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		ManagerApiKeyEntity existing = findTenantKeyOrThrow(tenantId, id, true);
		existing.setKeyStatus(status.trim());
		if ("DISABLED".equals(existing.getKeyStatus())) {
			disableBrokers(existing, false);
		} else if ("TRADING".equals(existing.getKeyType())) {
			requireQuoteGroup(existing.getDefaultAccountGroup());
		}
		existing.setUpdateUser(AuthUtil.getUserId());
		existing.setUpdateTime(new Date());
		requireWrite(managerApiKeyMapper.updateById(existing));
		return true;
	}

	@Transactional(rollbackFor = Exception.class)
	public ManagerApiKeyCreateResultVO rotateSecret(String idStr) {
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		ManagerApiKeyEntity existing = findTenantKeyOrThrow(tenantId, id, true);

		String plaintextSecret = ManagerApiKeyValidator.generatePlaintextSecret(existing.getKeyType());
		existing.setSecretHash(ManagerApiKeyValidator.sha256Hex(plaintextSecret));
		existing.setMaskedKey(ManagerApiKeyValidator.maskSecret(plaintextSecret));
		existing.setUpdateUser(AuthUtil.getUserId());
		existing.setUpdateTime(new Date());

		requireWrite(managerApiKeyMapper.updateById(existing));
		return new ManagerApiKeyCreateResultVO(toVO(existing), plaintextSecret);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean remove(String idStr) {
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		ManagerApiKeyEntity existing = findTenantKeyOrThrow(tenantId, id, true);
		disableBrokers(existing, false);
		requireWrite(managerApiKeyMapper.deleteById(existing.getId()));
		return true;
	}

	private void disableBrokers(ManagerApiKeyEntity key, boolean tradingOnly) {
		if ("MANAGER".equals(key.getKeyType())) {
			managerApiKeyMapper.disableBrokers(key.getTenantId(), key.getId().toString(), AuthUtil.getUserId(), tradingOnly);
		}
	}

	private void requireQuoteGroup(String path) {
		if (path == null || !(path.startsWith("Demo/") || path.startsWith("Real/"))
			|| managerApiKeyMapper.activeQuoteGroups(path.startsWith("Demo/"), path.substring(5), path) != 1) {
			throw new ServiceException("默认行情账户组不存在、重复或已停用");
		}
	}

	private static void requireWrite(int affected) {
		if (affected != 1) {
			throw new ServiceException("API Key 操作失败，请刷新后重试");
		}
	}

	private void applyEditableFields(ManagerApiKeyEntity entity, ManagerApiKeyRequest request) {
		entity.setName(request.getName().trim());
		if (StringUtil.isNotBlank(request.getStatus())) {
			entity.setKeyStatus(request.getStatus());
		} else if (entity.getKeyStatus() == null) {
			entity.setKeyStatus("ENABLED");
		}
		entity.setRemark(normalizeNullable(request.getRemark()));
		entity.setAccountGroupScope(request.getAccountGroupScope() == null ? "" : request.getAccountGroupScope().trim());
		var excluded = ManagerApiKeyValidator.accountIds(request.getExcludedAccountIds());
		var allowed = ManagerApiKeyValidator.accountIds(request.getAllowedAccountIds());
		allowed.removeAll(excluded);
		entity.setAllowedAccountIds(normalizeNullable(String.join(",", allowed)));
		entity.setExcludedAccountIds(normalizeNullable(String.join(",", excluded)));
		if ("TRADING".equals(entity.getKeyType())) {
			String group = request.getDefaultAccountGroup().trim();
			requireQuoteGroup(group);
			entity.setDefaultAccountGroup(group);
			entity.setTradeInstructionsJson(writeJson(new LinkedHashSet<>(request.getTradeInstructions())));
			entity.setOrderTypesJson(writeJson(new LinkedHashSet<>(request.getOrderTypes())));
			entity.setAllowCreateAccount(Boolean.TRUE.equals(request.getAllowCreateAccount()));
			entity.setAllowTradeRequest(!request.getTradeInstructions().isEmpty() && !request.getOrderTypes().isEmpty());
			entity.setRestrictSpecificAccounts(false);
			entity.setSymbolGroupScope("");
			entity.setActionPermissionsJson("{}");
		} else {
			entity.setAllowTradeRequest(Boolean.TRUE.equals(request.getAllowTradeRequest()));
			entity.setRestrictSpecificAccounts(Boolean.TRUE.equals(request.getRestrictSpecificAccounts()));
			entity.setSymbolGroupScope(request.getSymbolGroupScope().trim());
			entity.setActionPermissionsJson(writeJson(ManagerApiKeyValidator.normalizeActionPermissions(request.getActionPermissions())));
		}
		entity.setIpWhitelistJson(writeJson(ManagerApiKeyValidator.sanitizeIpWhitelist(request.getIpWhitelist())));
		entity.setWebhookUrl(normalizeNullable(request.getWebhookUrl()));
	}

	private ManagerApiKeyEntity findTenantKeyOrThrow(String tenantId, Long id, boolean lock) {
		var wrapper = tenantKeys(tenantId).eq(ManagerApiKeyEntity::getId, id).last(lock, "FOR UPDATE");
		ManagerApiKeyEntity entity = managerApiKeyMapper.selectOne(wrapper);
		if (entity == null) {
			throw new ServiceException("API Key 不存在或无权访问");
		}
		return entity;
	}

	private ManagerApiKeyVO toVO(ManagerApiKeyEntity entity) {
		ManagerApiKeyVO vo = new ManagerApiKeyVO();
		vo.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		vo.setName(entity.getName());
		vo.setType(entity.getKeyType());
		vo.setStatus(entity.getKeyStatus());
		vo.setRemark(entity.getRemark());
		vo.setMaskedKey(entity.getMaskedKey());
		vo.setAccountGroupScope(entity.getAccountGroupScope());
		vo.setAllowTradeRequest(Boolean.TRUE.equals(entity.getAllowTradeRequest()));
		vo.setRestrictSpecificAccounts(Boolean.TRUE.equals(entity.getRestrictSpecificAccounts()));
		vo.setAllowedAccountIds(entity.getAllowedAccountIds());
		vo.setExcludedAccountIds(entity.getExcludedAccountIds());
		vo.setSymbolGroupScope(entity.getSymbolGroupScope());
		if ("TRADING".equals(entity.getKeyType())) {
			vo.setDefaultAccountGroup(entity.getDefaultAccountGroup());
			vo.setTradeInstructions(readStringList(entity.getTradeInstructionsJson()));
			vo.setOrderTypes(readStringList(entity.getOrderTypesJson()));
			vo.setAllowCreateAccount(Boolean.TRUE.equals(entity.getAllowCreateAccount()));
			vo.setActionPermissions(Map.of());
		} else {
			vo.setActionPermissions(readActionPermissions(entity.getActionPermissionsJson()));
		}
		vo.setIpWhitelist(readStringList(entity.getIpWhitelistJson()));
		vo.setWebhookUrl(entity.getWebhookUrl());
		vo.setCreatedBy(entity.getCreatedByName());
		vo.setCreatedAt(formatIso(entity.getCreateTime()));
		vo.setUpdatedAt(formatIso(entity.getUpdateTime()));
		return vo;
	}

	private static Map<String, List<String>> readActionPermissions(String json) {
		if (StringUtil.isBlank(json)) {
			return ManagerApiKeyValidator.normalizeActionPermissions(Map.of());
		}
		try {
			Map<String, List<String>> raw = OBJECT_MAPPER.readValue(json, ACTION_PERM_TYPE);
			return ManagerApiKeyValidator.normalizeActionPermissions(raw);
		} catch (Exception ex) {
			return ManagerApiKeyValidator.normalizeActionPermissions(Map.of());
		}
	}

	private static List<String> readStringList(String json) {
		if (StringUtil.isBlank(json)) {
			return List.of();
		}
		try {
			return List.copyOf(OBJECT_MAPPER.readValue(json, STRING_LIST_TYPE));
		} catch (Exception ex) {
			throw new ServiceException("API Key 配置格式异常");
		}
	}

	private static String writeJson(Object value) {
		try {
			return OBJECT_MAPPER.writeValueAsString(value);
		} catch (Exception ex) {
			throw new ServiceException("序列化 JSON 配置失败");
		}
	}

	private static String normalizeNullable(String value) {
		if (value == null) {
			return null;
		}
		String trimmed = value.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	private static Long parseId(String idStr) {
		if (StringUtil.isBlank(idStr)) {
			throw new ServiceException("API Key ID 不能为空");
		}
		try {
			return Long.parseLong(idStr.trim());
		} catch (NumberFormatException ex) {
			throw new ServiceException("无效的 API Key ID");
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
