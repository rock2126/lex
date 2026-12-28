package org.springblade.system.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.utils.Func;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.system.parity.dto.BrandSettingsDTO;
import org.springblade.system.parity.dto.BrandThemeTokensDTO;
import org.springblade.system.parity.entity.BrandSettingEntity;
import org.springblade.system.parity.mapper.BrandSettingMapper;
import org.springblade.system.parity.support.BrandSettingsValidator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Date;

@Service
@RequiredArgsConstructor
public class BrandSettingParityService {

	private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

	private final BrandSettingMapper brandSettingMapper;

	public BrandSettingsDTO getConfig() {
		String tenantId = resolveTenantId();
		BrandSettingEntity entity = loadTenantSetting(tenantId);
		if (entity == null) {
			return BrandSettingsValidator.defaultConfig();
		}
		return toDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public BrandSettingsDTO saveConfig(BrandSettingsDTO payload) {
		String error = BrandSettingsValidator.validate(payload);
		if (error != null) {
			throw new ServiceException(error);
		}

		String tenantId = resolveTenantId();
		BrandSettingEntity entity = loadTenantSetting(tenantId);
		Date now = new Date();
		Long userId = AuthUtil.getUserId();
		String operator = resolveOperatorName();

		boolean isNew = entity == null;
		if (isNew) {
			entity = new BrandSettingEntity();
			entity.setTenantId(tenantId);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setStatus(1);
			entity.setIsDeleted(0);
		}

		entity.setLogoLightUrl(normalizeEmpty(payload.getLogoLightUrl()));
		entity.setLogoDarkUrl(normalizeEmpty(payload.getLogoDarkUrl()));
		entity.setLoginLogoUrl(normalizeEmpty(payload.getLoginLogoUrl()));
		entity.setSystemTitle(payload.getSystemTitle().trim());
		entity.setLightThemeJson(writeJson(normalizeTokens(payload.getLightTheme())));
		entity.setDarkThemeJson(writeJson(normalizeTokens(payload.getDarkTheme())));
		entity.setImBrandCode(StringUtil.isNotBlank(payload.getImBrandCode())
			? payload.getImBrandCode().trim()
			: BrandSettingsValidator.DEFAULT_IM_BRAND_CODE);
		entity.setImAiEnabled(Boolean.TRUE.equals(payload.getImAiEnabled()));
		entity.setUpdateUser(userId);
		entity.setUpdatedByName(operator);
		entity.setUpdateTime(now);

		if (isNew) {
			brandSettingMapper.insert(entity);
		} else {
			brandSettingMapper.updateById(entity);
		}
		return toDTO(entity);
	}

	private BrandSettingEntity loadTenantSetting(String tenantId) {
		LambdaQueryWrapper<BrandSettingEntity> wrapper = Wrappers.<BrandSettingEntity>lambdaQuery()
			.eq(BrandSettingEntity::getTenantId, tenantId)
			.last("LIMIT 1");
		return brandSettingMapper.selectOne(wrapper);
	}

	private BrandSettingsDTO toDTO(BrandSettingEntity entity) {
		BrandSettingsDTO dto = new BrandSettingsDTO();
		dto.setLogoLightUrl(normalizeEmpty(entity.getLogoLightUrl()));
		dto.setLogoDarkUrl(normalizeEmpty(entity.getLogoDarkUrl()));
		dto.setLoginLogoUrl(normalizeEmpty(entity.getLoginLogoUrl()));
		dto.setSystemTitle(StringUtil.isNotBlank(entity.getSystemTitle())
			? entity.getSystemTitle()
			: BrandSettingsValidator.DEFAULT_SYSTEM_TITLE);
		dto.setLightTheme(readTokens(entity.getLightThemeJson(), BrandSettingsValidator.defaultLightTheme()));
		dto.setDarkTheme(readTokens(entity.getDarkThemeJson(), BrandSettingsValidator.defaultDarkTheme()));
		dto.setImBrandCode(StringUtil.isNotBlank(entity.getImBrandCode())
			? entity.getImBrandCode()
			: BrandSettingsValidator.DEFAULT_IM_BRAND_CODE);
		dto.setImAiEnabled(Boolean.TRUE.equals(entity.getImAiEnabled()));
		dto.setUpdatedAt(entity.getUpdateTime() != null ? Instant.ofEpochMilli(entity.getUpdateTime().getTime()).toString() : null);
		dto.setUpdatedBy(entity.getUpdatedByName());
		return dto;
	}

	private static BrandThemeTokensDTO normalizeTokens(BrandThemeTokensDTO tokens) {
		return new BrandThemeTokensDTO(
			tokens.getBrandPrimary().trim(),
			tokens.getBrandHover().trim(),
			tokens.getBrandPress().trim(),
			tokens.getTextBrand().trim()
		);
	}

	private static BrandThemeTokensDTO readTokens(String json, BrandThemeTokensDTO fallback) {
		if (StringUtil.isBlank(json)) {
			return fallback;
		}
		try {
			BrandThemeTokensDTO parsed = OBJECT_MAPPER.readValue(json, BrandThemeTokensDTO.class);
			return parsed != null ? parsed : fallback;
		} catch (Exception ex) {
			return fallback;
		}
	}

	private static String writeJson(Object value) {
		try {
			return OBJECT_MAPPER.writeValueAsString(value);
		} catch (Exception ex) {
			throw new ServiceException("序列化主题配置失败");
		}
	}

	private static String normalizeEmpty(String value) {
		return value == null ? "" : value.trim();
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
}
