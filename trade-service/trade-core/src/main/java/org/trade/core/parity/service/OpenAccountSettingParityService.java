package org.trade.core.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.CompanyUrlsConfig;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.CurrencyDefaultGroup;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.InitialFundOption;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.MultiLangText;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.NativeAccountTypeConfig;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.OpenAccountAgreementItem;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.OpenAccountEntryResolution;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.OpenAccountMetaConfig;
import org.trade.core.parity.entity.OpenAccountSettingEntity;
import org.trade.core.parity.entity.OpenAccountTypeEntity;
import org.trade.core.parity.mapper.OpenAccountSettingMapper;
import org.trade.core.parity.mapper.OpenAccountTypeMapper;

import java.net.URI;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class OpenAccountSettingParityService {

	private static final Set<String> VALID_ENVIRONMENTS = Set.of("DEMO", "REAL");

	private final OpenAccountSettingMapper settingMapper;
	private final OpenAccountTypeMapper accountTypeMapper;

	public OpenAccountMetaConfig getMetaConfig() {
		String tenantId = ParityJsonSupport.requireTenantId();
		OpenAccountSettingEntity entity = settingMapper.selectOne(new LambdaQueryWrapper<OpenAccountSettingEntity>()
			.eq(OpenAccountSettingEntity::getTenantId, tenantId)
			.eq(OpenAccountSettingEntity::getIsDeleted, 0)
			.last("LIMIT 1"));
		if (entity == null) {
			return new OpenAccountMetaConfig();
		}
		return toMetaDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public OpenAccountMetaConfig saveMetaConfig(OpenAccountMetaConfig payload) {
		if (payload == null) {
			throw new ServiceException("开户配置不能为空");
		}
		String tenantId = ParityJsonSupport.requireTenantId();
		validateUrls(payload.getCompanyUrls());
		if (payload.getAgreements() != null) {
			for (OpenAccountAgreementItem agreement : payload.getAgreements()) {
				if (agreement != null && StringUtils.hasText(agreement.getUrl())) {
					validateHttpUrl(agreement.getUrl(), "agreement.url");
				}
			}
		}

		OpenAccountSettingEntity entity = settingMapper.selectOne(new LambdaQueryWrapper<OpenAccountSettingEntity>()
			.eq(OpenAccountSettingEntity::getTenantId, tenantId)
			.eq(OpenAccountSettingEntity::getIsDeleted, 0)
			.last("LIMIT 1"));

		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		String operator = ParityJsonSupport.resolveOperator();

		boolean isNew = entity == null;
		if (isNew) {
			entity = new OpenAccountSettingEntity();
			entity.setTenantId(tenantId);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		}
		if (payload.getDeclarations() != null) {
			entity.setDeclarationsJson(ParityJsonSupport.toJson(payload.getDeclarations()));
		}
		if (payload.getAgreements() != null) {
			entity.setAgreementsJson(ParityJsonSupport.toJson(payload.getAgreements()));
		}
		if (payload.getCompanyUrls() != null) {
			entity.setCompanyUrlsJson(ParityJsonSupport.toJson(payload.getCompanyUrls()));
		}
		if (payload.getFilterOfficialServerInList() != null) {
			entity.setFilterOfficialServerInList(Boolean.TRUE.equals(payload.getFilterOfficialServerInList()) ? 1 : 0);
		} else if (entity.getFilterOfficialServerInList() == null) {
			entity.setFilterOfficialServerInList(0);
		}
		entity.setUpdatedBy(operator);
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);

		if (isNew) {
			settingMapper.insert(entity);
		} else {
			settingMapper.updateById(entity);
		}
		return toMetaDTO(entity);
	}

	public List<NativeAccountTypeConfig> listAccountTypes(String environment, Boolean islamic, String keyword) {
		String tenantId = ParityJsonSupport.requireTenantId();
		LambdaQueryWrapper<OpenAccountTypeEntity> wrapper = new LambdaQueryWrapper<OpenAccountTypeEntity>()
			.eq(OpenAccountTypeEntity::getTenantId, tenantId)
			.eq(OpenAccountTypeEntity::getIsDeleted, 0)
			.orderByDesc(OpenAccountTypeEntity::getUpdateTime)
			.orderByDesc(OpenAccountTypeEntity::getId);

		if (StringUtils.hasText(environment)) {
			String env = environment.trim().toUpperCase(Locale.ROOT);
			validateEnvironment(env);
			wrapper.eq(OpenAccountTypeEntity::getEnvironment, env);
		}
		if (islamic != null) {
			wrapper.eq(OpenAccountTypeEntity::getIslamic, Boolean.TRUE.equals(islamic) ? 1 : 0);
		}
		List<NativeAccountTypeConfig> list = accountTypeMapper.selectList(wrapper).stream()
			.map(this::toAccountTypeDTO)
			.toList();
		if (StringUtils.hasText(keyword)) {
			String kw = keyword.trim().toLowerCase(Locale.ROOT);
			return list.stream().filter(item -> matchesKeyword(item, kw)).toList();
		}
		return list;
	}

	@Transactional(rollbackFor = Exception.class)
	public NativeAccountTypeConfig saveAccountType(NativeAccountTypeConfig payload) {
		if (payload == null) {
			throw new ServiceException("账户类型配置不能为空");
		}
		String tenantId = ParityJsonSupport.requireTenantId();
		String env = payload.getEnvironment() != null ? payload.getEnvironment().trim().toUpperCase(Locale.ROOT) : "";
		validateEnvironment(env);
		if (payload.getAccountTypeNames() == null || payload.getAccountTypeNames().isEmpty()) {
			throw new ServiceException("账户类型多语言名称不能为空");
		}

		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		OpenAccountTypeEntity entity;
		boolean isNew = !StringUtils.hasText(payload.getId());
		if (isNew) {
			entity = new OpenAccountTypeEntity();
			entity.setTenantId(tenantId);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		} else {
			Long id = ParityJsonSupport.parseId(payload.getId(), "id");
			entity = accountTypeMapper.selectOne(new LambdaQueryWrapper<OpenAccountTypeEntity>()
				.eq(OpenAccountTypeEntity::getId, id)
				.eq(OpenAccountTypeEntity::getTenantId, tenantId)
				.eq(OpenAccountTypeEntity::getIsDeleted, 0));
			if (entity == null) {
				throw new ServiceException("账户类型配置不存在");
			}
		}

		entity.setEnvironment(env);
		entity.setIslamic(Boolean.TRUE.equals(payload.getIslamic()) ? 1 : 0);
		entity.setAccountTypeNamesJson(ParityJsonSupport.toJson(payload.getAccountTypeNames()));
		entity.setGroupIdsJson(ParityJsonSupport.toJson(payload.getGroupIds() != null ? payload.getGroupIds() : Collections.emptyList()));
		entity.setGroupCodesJson(ParityJsonSupport.toJson(payload.getGroupCodes() != null ? payload.getGroupCodes() : Collections.emptyList()));
		entity.setDefaultOpeningGroupsJson(ParityJsonSupport.toJson(payload.getDefaultOpeningGroups() != null ? payload.getDefaultOpeningGroups() : Collections.emptyList()));
		entity.setLeveragesJson(ParityJsonSupport.toJson(payload.getLeverages() != null ? payload.getLeverages() : Collections.emptyList()));
		entity.setDefaultLeverage(payload.getDefaultLeverage());
		entity.setInitialFundsJson(ParityJsonSupport.toJson(payload.getInitialFunds() != null ? payload.getInitialFunds() : Collections.emptyList()));
		entity.setStatus(StringUtils.hasText(payload.getStatus()) ? payload.getStatus().trim().toUpperCase(Locale.ROOT) : "ENABLED");
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);

		if (isNew) {
			accountTypeMapper.insert(entity);
		} else {
			accountTypeMapper.updateById(entity);
		}
		return toAccountTypeDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public void removeAccountType(String idStr) {
		String tenantId = ParityJsonSupport.requireTenantId();
		Long id = ParityJsonSupport.parseId(idStr, "id");
		OpenAccountTypeEntity entity = accountTypeMapper.selectOne(new LambdaQueryWrapper<OpenAccountTypeEntity>()
			.eq(OpenAccountTypeEntity::getId, id)
			.eq(OpenAccountTypeEntity::getTenantId, tenantId)
			.eq(OpenAccountTypeEntity::getIsDeleted, 0));
		if (entity == null) {
			throw new ServiceException("账户类型配置不存在");
		}
		entity.setIsDeleted(1);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		accountTypeMapper.updateById(entity);
	}

	/**
	 * Enforces URL > Native priority: when the corresponding external open URL is configured,
	 * external URL takes precedence over native account type opening flow.
	 */
	public OpenAccountEntryResolution resolveOpeningEntry(String environment) {
		String env = environment != null ? environment.trim().toUpperCase(Locale.ROOT) : "REAL";
		validateEnvironment(env);
		OpenAccountMetaConfig meta = getMetaConfig();
		CompanyUrlsConfig urls = meta.getCompanyUrls() != null ? meta.getCompanyUrls() : new CompanyUrlsConfig();
		String candidateUrl = "DEMO".equals(env) ? urls.getDemoOpenUrl() : urls.getRealOpenUrl();

		OpenAccountEntryResolution resolution = new OpenAccountEntryResolution();
		resolution.setEnvironment(env);
		if (StringUtils.hasText(candidateUrl)) {
			resolution.setMode("EXTERNAL_URL");
			resolution.setExternalUrl(candidateUrl.trim());
			resolution.setNativeConfigs(Collections.emptyList());
		} else {
			resolution.setMode("NATIVE");
			resolution.setExternalUrl(null);
			resolution.setNativeConfigs(listAccountTypes(env, null, null));
		}
		return resolution;
	}

	private void validateUrls(CompanyUrlsConfig urls) {
		if (urls == null) {
			return;
		}
		validateHttpUrl(urls.getDemoOpenUrl(), "demoOpenUrl");
		validateHttpUrl(urls.getRealOpenUrl(), "realOpenUrl");
		validateHttpUrl(urls.getPropOpenUrl(), "propOpenUrl");
		validateHttpUrl(urls.getPersonalCenterUrl(), "personalCenterUrl");
		validateHttpUrl(urls.getDepositUrl(), "depositUrl");
		validateHttpUrl(urls.getWithdrawUrl(), "withdrawUrl");
		validateHttpUrl(urls.getTransferUrl(), "transferUrl");
		validateHttpUrl(urls.getOfficialWebsiteUrl(), "officialWebsiteUrl");
		validateHttpUrl(urls.getSupportUrl(), "supportUrl");
		validateHttpUrl(urls.getCustomerServiceUrl(), "customerServiceUrl");
	}

	private void validateHttpUrl(String rawUrl, String fieldName) {
		if (!StringUtils.hasText(rawUrl)) {
			return;
		}
		try {
			URI uri = URI.create(rawUrl.trim());
			String scheme = uri.getScheme();
			if (scheme == null || (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) || !StringUtils.hasText(uri.getHost())) {
				throw new ServiceException(fieldName + " 必须是合法的 http/https 地址");
			}
		} catch (ServiceException e) {
			throw e;
		} catch (Exception e) {
			throw new ServiceException(fieldName + " URL 格式不正确");
		}
	}

	private void validateEnvironment(String env) {
		if (!VALID_ENVIRONMENTS.contains(env)) {
			throw new ServiceException("无效的账户环境: " + env);
		}
	}

	private boolean matchesKeyword(NativeAccountTypeConfig item, String kw) {
		if (item.getAccountTypeNames() != null && item.getAccountTypeNames().stream()
			.anyMatch(n -> n.getContent() != null && n.getContent().toLowerCase(Locale.ROOT).contains(kw))) {
			return true;
		}
		return item.getGroupCodes() != null && item.getGroupCodes().stream()
			.anyMatch(g -> g != null && g.toLowerCase(Locale.ROOT).contains(kw));
	}

	private OpenAccountMetaConfig toMetaDTO(OpenAccountSettingEntity entity) {
		OpenAccountMetaConfig dto = new OpenAccountMetaConfig();
		dto.setDeclarations(ParityJsonSupport.fromJsonList(entity.getDeclarationsJson(), new TypeReference<List<MultiLangText>>() {}));
		dto.setAgreements(ParityJsonSupport.fromJsonList(entity.getAgreementsJson(), new TypeReference<List<OpenAccountAgreementItem>>() {}));
		dto.setCompanyUrls(ParityJsonSupport.fromJson(entity.getCompanyUrlsJson(), CompanyUrlsConfig.class, new CompanyUrlsConfig()));
		dto.setFilterOfficialServerInList(Integer.valueOf(1).equals(entity.getFilterOfficialServerInList()));
		dto.setUpdatedAt(ParityJsonSupport.formatDateTime(entity.getUpdateTime()));
		dto.setUpdatedBy(entity.getUpdatedBy());
		return dto;
	}

	private NativeAccountTypeConfig toAccountTypeDTO(OpenAccountTypeEntity entity) {
		NativeAccountTypeConfig dto = new NativeAccountTypeConfig();
		dto.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setEnvironment(entity.getEnvironment());
		dto.setIslamic(Integer.valueOf(1).equals(entity.getIslamic()));
		dto.setAccountTypeNames(ParityJsonSupport.fromJsonList(entity.getAccountTypeNamesJson(), new TypeReference<List<MultiLangText>>() {}));
		dto.setGroupIds(ParityJsonSupport.fromJsonList(entity.getGroupIdsJson(), new TypeReference<List<String>>() {}));
		dto.setGroupCodes(ParityJsonSupport.fromJsonList(entity.getGroupCodesJson(), new TypeReference<List<String>>() {}));
		dto.setDefaultOpeningGroups(ParityJsonSupport.fromJsonList(entity.getDefaultOpeningGroupsJson(), new TypeReference<List<CurrencyDefaultGroup>>() {}));
		dto.setLeverages(ParityJsonSupport.fromJsonList(entity.getLeveragesJson(), new TypeReference<List<String>>() {}));
		dto.setDefaultLeverage(entity.getDefaultLeverage());
		dto.setInitialFunds(ParityJsonSupport.fromJsonList(entity.getInitialFundsJson(), new TypeReference<List<InitialFundOption>>() {}));
		dto.setStatus(entity.getStatus());
		dto.setUpdatedAt(ParityJsonSupport.formatDateTime(entity.getUpdateTime()));
		return dto;
	}
}
