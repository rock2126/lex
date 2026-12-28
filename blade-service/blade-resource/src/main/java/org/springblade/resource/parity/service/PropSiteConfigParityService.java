package org.springblade.resource.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.resource.parity.dto.SavePropSectionRequest;
import org.springblade.resource.parity.dto.TranslatePropSectionRequest;
import org.springblade.resource.parity.entity.PropSiteConfigEntity;
import org.springblade.resource.parity.mapper.PropSiteConfigMapper;
import org.springblade.resource.parity.support.PropSiteConfigSupport;
import org.springblade.resource.parity.vo.PropPublishResultVO;
import org.springblade.resource.parity.vo.PropSiteConfigDocumentVO;
import org.springblade.resource.parity.vo.TranslatePropSectionResultVO;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class PropSiteConfigParityService {

	private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
	private static final TypeReference<Map<String, Map<String, Object>>> LOCALES_TYPE = new TypeReference<>() {};

	private final PropSiteConfigMapper propSiteConfigMapper;

	public PropSiteConfigDocumentVO detail() {
		String tenantId = resolveTenantId();
		PropSiteConfigEntity entity = loadTenantConfig(tenantId);
		if (entity == null) {
			return emptyDocument();
		}
		return toDocumentVO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public PropSiteConfigDocumentVO saveSection(SavePropSectionRequest request) {
		if (request == null) {
			throw new ServiceException("PROP 官网配置参数不能为空");
		}
		if (!PropSiteConfigSupport.isValidLanguage(request.getLanguage())) {
			throw new ServiceException("不支持的语言代码：" + request.getLanguage());
		}
		if (!PropSiteConfigSupport.isValidSection(request.getSection())) {
			throw new ServiceException("不支持的配置模块：" + request.getSection());
		}

		List<String> errors = PropSiteConfigSupport.validateSection(request.getSection(), request.getData());
		if (!errors.isEmpty()) {
			throw new ServiceException(errors.get(0));
		}

		String tenantId = resolveTenantId();
		PropSiteConfigEntity entity = loadTenantConfig(tenantId);
		Date now = new Date();
		Long userId = AuthUtil.getUserId();

		boolean isNew = entity == null;
		Map<String, Map<String, Object>> locales = isNew
			? PropSiteConfigSupport.createEmptyLocales()
			: readLocales(entity.getDraftJson());

		Map<String, Object> localePayload = locales.computeIfAbsent(
			request.getLanguage(), k -> PropSiteConfigSupport.createEmptyLocalizedPayload());
		localePayload.put(request.getSection(), request.getData() != null ? request.getData() : Map.of());

		String draftJson = writeJson(locales);

		if (isNew) {
			entity = new PropSiteConfigEntity();
			entity.setTenantId(tenantId);
			entity.setVersion(0);
			entity.setPublishStatus("MODIFIED");
			entity.setDraftJson(draftJson);
			entity.setCreateUser(userId);
			entity.setUpdateUser(userId);
			entity.setCreateTime(now);
			entity.setUpdateTime(now);
			entity.setStatus(1);
			entity.setIsDeleted(0);
			propSiteConfigMapper.insert(entity);
		} else {
			entity.setDraftJson(draftJson);
			entity.setPublishStatus("MODIFIED");
			entity.setUpdateUser(userId);
			entity.setUpdateTime(now);
			propSiteConfigMapper.updateById(entity);
		}

		return toDocumentVO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public PropPublishResultVO publish() {
		String tenantId = resolveTenantId();
		PropSiteConfigEntity entity = loadTenantConfig(tenantId);
		if (entity == null || StringUtil.isBlank(entity.getDraftJson())) {
			throw new ServiceException("尚未保存任何 PROP 官网配置，无法发布");
		}

		Map<String, Map<String, Object>> locales = readLocales(entity.getDraftJson());
		int configuredLocales = 0;
		for (String lang : PropSiteConfigSupport.SUPPORTED_LANGUAGES) {
			Map<String, Object> payload = locales.get(lang);
			if (!PropSiteConfigSupport.isLocaleConfigured(payload)) {
				continue;
			}
			configuredLocales++;
			List<String> errors = PropSiteConfigSupport.validateLocalizedPayload(payload);
			if (!errors.isEmpty()) {
				throw new ServiceException(lang + " 配置未完善：" + errors.get(0));
			}
		}

		if (configuredLocales == 0) {
			throw new ServiceException("请至少完整配置一种语言的全部模块后再发布");
		}

		Date now = new Date();
		int nextVersion = (entity.getVersion() == null ? 0 : entity.getVersion()) + 1;
		entity.setVersion(nextVersion);
		entity.setPublishStatus("PUBLISHED");
		entity.setPublishedJson(entity.getDraftJson());
		entity.setPublishedAt(now);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(now);
		propSiteConfigMapper.updateById(entity);

		return new PropPublishResultVO(Instant.ofEpochMilli(now.getTime()).toString(), String.valueOf(nextVersion));
	}

	public Map<String, Object> preview(String language) {
		String resolvedLang = StringUtil.isBlank(language) ? "zh-CN" : language.trim();
		if (!PropSiteConfigSupport.isValidLanguage(resolvedLang)) {
			throw new ServiceException("不支持的语言代码：" + resolvedLang);
		}
		String tenantId = resolveTenantId();
		PropSiteConfigEntity entity = loadTenantConfig(tenantId);
		if (entity == null) {
			return PropSiteConfigSupport.createEmptyLocalizedPayload();
		}
		Map<String, Map<String, Object>> locales = readLocales(entity.getDraftJson());
		return locales.getOrDefault(resolvedLang, PropSiteConfigSupport.createEmptyLocalizedPayload());
	}

	public TranslatePropSectionResultVO translate(TranslatePropSectionRequest request) {
		if (request == null) {
			throw new ServiceException("机翻请求参数不能为空");
		}
		if (!PropSiteConfigSupport.isValidLanguage(request.getSourceLanguage())) {
			throw new ServiceException("不支持的源语言：" + request.getSourceLanguage());
		}
		if (!PropSiteConfigSupport.isValidSection(request.getSection())) {
			throw new ServiceException("不支持的配置模块：" + request.getSection());
		}
		if (request.getTargetLanguages() == null || request.getTargetLanguages().isEmpty()) {
			throw new ServiceException("请至少指定一个目标语言");
		}
		for (String target : request.getTargetLanguages()) {
			if (!PropSiteConfigSupport.isValidLanguage(target)) {
				throw new ServiceException("不支持的目标语言：" + target);
			}
		}

		Map<String, Map<String, Object>> translated = PropSiteConfigSupport.translateSectionFields(
			request.getSourceLanguage(),
			request.getTargetLanguages(),
			request.getSection(),
			request.getFields()
		);
		return new TranslatePropSectionResultVO(translated);
	}

	private PropSiteConfigEntity loadTenantConfig(String tenantId) {
		LambdaQueryWrapper<PropSiteConfigEntity> wrapper = Wrappers.<PropSiteConfigEntity>lambdaQuery()
			.eq(PropSiteConfigEntity::getTenantId, tenantId)
			.last("LIMIT 1");
		return propSiteConfigMapper.selectOne(wrapper);
	}

	private PropSiteConfigDocumentVO emptyDocument() {
		PropSiteConfigDocumentVO vo = new PropSiteConfigDocumentVO();
		vo.setVersion("0");
		vo.setPublishStatus("DRAFT");
		vo.setLocales(PropSiteConfigSupport.createEmptyLocales());
		return vo;
	}

	private PropSiteConfigDocumentVO toDocumentVO(PropSiteConfigEntity entity) {
		PropSiteConfigDocumentVO vo = new PropSiteConfigDocumentVO();
		vo.setVersion(String.valueOf(entity.getVersion() == null ? 0 : entity.getVersion()));
		vo.setPublishStatus(StringUtil.isNotBlank(entity.getPublishStatus()) ? entity.getPublishStatus() : "DRAFT");
		vo.setPublishedAt(formatIso(entity.getPublishedAt()));
		vo.setUpdatedAt(formatIso(entity.getUpdateTime()));
		vo.setLocales(readLocales(entity.getDraftJson()));
		return vo;
	}

	private Map<String, Map<String, Object>> readLocales(String json) {
		Map<String, Map<String, Object>> base = PropSiteConfigSupport.createEmptyLocales();
		if (StringUtil.isBlank(json)) {
			return base;
		}
		try {
			Map<String, Map<String, Object>> parsed = OBJECT_MAPPER.readValue(json, LOCALES_TYPE);
			if (parsed != null) {
				for (String lang : PropSiteConfigSupport.SUPPORTED_LANGUAGES) {
					if (parsed.containsKey(lang) && parsed.get(lang) != null) {
						Map<String, Object> merged = new LinkedHashMap<>(base.get(lang));
						merged.putAll(parsed.get(lang));
						base.put(lang, merged);
					}
				}
			}
		} catch (Exception ignored) {
			// Fallback to empty structured locales
		}
		return base;
	}

	private static String writeJson(Object value) {
		try {
			return OBJECT_MAPPER.writeValueAsString(value);
		} catch (Exception ex) {
			throw new ServiceException("序列化 PROP 官网配置失败");
		}
	}

	private static String resolveTenantId() {
		String tenantId = AuthUtil.getTenantId();
		if (StringUtil.isBlank(tenantId)) {
			throw new ServiceException("缺少租户上下文");
		}
		return tenantId.trim();
	}

	private static String formatIso(Date date) {
		return date == null ? null : Instant.ofEpochMilli(date.getTime()).toString();
	}
}
