package org.springblade.system.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ManagerApiKeyParityService {

	private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
	private static final TypeReference<Map<String, List<String>>> ACTION_PERM_TYPE = new TypeReference<>() {};
	private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {};

	private final ManagerApiKeyMapper managerApiKeyMapper;

	public ManagerApiKeyListVO list(Integer current, Integer size, String keyword, String status) {
		String tenantId = resolveTenantId();
		int pageNum = current != null && current > 0 ? current : 1;
		int pageSize = size != null && size > 0 ? Math.min(size, 200) : 20;

		List<ManagerApiKeyEntity> all = loadTenantKeys(tenantId);
		long managerCount = all.stream().filter(k -> "MANAGER".equals(k.getKeyType())).count();
		long tradingCount = all.stream().filter(k -> "TRADING".equals(k.getKeyType())).count();

		String kw = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
		List<ManagerApiKeyEntity> filtered = all.stream()
			.filter(k -> StringUtil.isBlank(status) || status.equals(k.getKeyStatus()))
			.filter(k -> kw.isEmpty()
				|| (k.getName() != null && k.getName().toLowerCase(Locale.ROOT).contains(kw))
				|| (k.getRemark() != null && k.getRemark().toLowerCase(Locale.ROOT).contains(kw))
				|| (k.getMaskedKey() != null && k.getMaskedKey().toLowerCase(Locale.ROOT).contains(kw)))
			.toList();

		int fromIndex = Math.min((pageNum - 1) * pageSize, filtered.size());
		int toIndex = Math.min(fromIndex + pageSize, filtered.size());
		List<ManagerApiKeyVO> pageRecords = filtered.subList(fromIndex, toIndex).stream()
			.map(this::toVO)
			.toList();

		ManagerApiKeyListVO result = new ManagerApiKeyListVO();
		result.setRecords(pageRecords);
		result.setTotal(filtered.size());
		result.setManagerCount(managerCount);
		result.setTradingCount(tradingCount);
		return result;
	}

	public ManagerApiKeyVO detail(String idStr) {
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		return toVO(findTenantKeyOrThrow(tenantId, id));
	}

	@Transactional(rollbackFor = Exception.class)
	public ManagerApiKeyCreateResultVO create(ManagerApiKeyRequest request) {
		String error = ManagerApiKeyValidator.validatePayload(request);
		if (error != null) {
			throw new ServiceException(error);
		}

		String tenantId = resolveTenantId();
		String plaintextSecret = ManagerApiKeyValidator.generatePlaintextSecret();
		String secretHash = ManagerApiKeyValidator.sha256Hex(plaintextSecret);
		String maskedKey = ManagerApiKeyValidator.maskSecret(plaintextSecret);

		ManagerApiKeyEntity entity = new ManagerApiKeyEntity();
		entity.setTenantId(tenantId);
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

		managerApiKeyMapper.insert(entity);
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
		ManagerApiKeyEntity existing = findTenantKeyOrThrow(tenantId, id);

		applyEditableFields(existing, request);
		existing.setUpdateUser(AuthUtil.getUserId());
		existing.setUpdateTime(new Date());

		managerApiKeyMapper.updateById(existing);
		return toVO(existing);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean toggleStatus(String idStr, String status) {
		if (StringUtil.isBlank(status) || !ManagerApiKeyValidator.VALID_STATUSES.contains(status.trim())) {
			throw new ServiceException("无效的 API Key 状态，必须为 ENABLED 或 DISABLED");
		}
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		ManagerApiKeyEntity existing = findTenantKeyOrThrow(tenantId, id);
		existing.setKeyStatus(status.trim());
		existing.setUpdateUser(AuthUtil.getUserId());
		existing.setUpdateTime(new Date());
		managerApiKeyMapper.updateById(existing);
		return true;
	}

	@Transactional(rollbackFor = Exception.class)
	public ManagerApiKeyCreateResultVO rotateSecret(String idStr) {
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		ManagerApiKeyEntity existing = findTenantKeyOrThrow(tenantId, id);

		String plaintextSecret = ManagerApiKeyValidator.generatePlaintextSecret();
		existing.setSecretHash(ManagerApiKeyValidator.sha256Hex(plaintextSecret));
		existing.setMaskedKey(ManagerApiKeyValidator.maskSecret(plaintextSecret));
		existing.setUpdateUser(AuthUtil.getUserId());
		existing.setUpdateTime(new Date());

		managerApiKeyMapper.updateById(existing);
		return new ManagerApiKeyCreateResultVO(toVO(existing), plaintextSecret);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean remove(String idStr) {
		String tenantId = resolveTenantId();
		Long id = parseId(idStr);
		ManagerApiKeyEntity existing = findTenantKeyOrThrow(tenantId, id);
		managerApiKeyMapper.deleteById(existing.getId());
		return true;
	}

	private void applyEditableFields(ManagerApiKeyEntity entity, ManagerApiKeyRequest request) {
		entity.setName(request.getName().trim());
		entity.setKeyType(StringUtil.isNotBlank(request.getType()) ? request.getType().trim() : "MANAGER");
		entity.setKeyStatus(StringUtil.isNotBlank(request.getStatus()) ? request.getStatus().trim() : "ENABLED");
		entity.setRemark(normalizeNullable(request.getRemark()));
		entity.setAccountGroupScope(request.getAccountGroupScope().trim());
		entity.setAllowTradeRequest(Boolean.TRUE.equals(request.getAllowTradeRequest()));
		entity.setRestrictSpecificAccounts(Boolean.TRUE.equals(request.getRestrictSpecificAccounts()));
		entity.setAllowedAccountIds(normalizeNullable(request.getAllowedAccountIds()));
		entity.setExcludedAccountIds(normalizeNullable(request.getExcludedAccountIds()));
		entity.setSymbolGroupScope(request.getSymbolGroupScope().trim());
		entity.setActionPermissionsJson(writeJson(ManagerApiKeyValidator.normalizeActionPermissions(request.getActionPermissions())));
		entity.setIpWhitelistJson(writeJson(ManagerApiKeyValidator.sanitizeIpWhitelist(request.getIpWhitelist())));
		entity.setWebhookUrl(normalizeNullable(request.getWebhookUrl()));
	}

	private List<ManagerApiKeyEntity> loadTenantKeys(String tenantId) {
		LambdaQueryWrapper<ManagerApiKeyEntity> wrapper = Wrappers.<ManagerApiKeyEntity>lambdaQuery()
			.eq(ManagerApiKeyEntity::getTenantId, tenantId)
			.orderByDesc(ManagerApiKeyEntity::getCreateTime)
			.orderByDesc(ManagerApiKeyEntity::getId);
		return managerApiKeyMapper.selectList(wrapper);
	}

	private ManagerApiKeyEntity findTenantKeyOrThrow(String tenantId, Long id) {
		LambdaQueryWrapper<ManagerApiKeyEntity> wrapper = Wrappers.<ManagerApiKeyEntity>lambdaQuery()
			.eq(ManagerApiKeyEntity::getId, id)
			.eq(ManagerApiKeyEntity::getTenantId, tenantId);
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
		vo.setActionPermissions(readActionPermissions(entity.getActionPermissionsJson()));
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
			return OBJECT_MAPPER.readValue(json, STRING_LIST_TYPE);
		} catch (Exception ex) {
			return List.of();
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
