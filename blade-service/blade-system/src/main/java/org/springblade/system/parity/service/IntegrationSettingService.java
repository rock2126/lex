package org.springblade.system.parity.service;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.system.parity.dto.IntegrationSettings.*;
import org.springblade.system.parity.entity.IntegrationSetting;
import org.springblade.system.parity.entity.ManagerApiKeyEntity;
import org.springblade.system.parity.mapper.IntegrationSettingMapper;
import org.springblade.system.parity.mapper.ManagerApiKeyMapper;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.util.*;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
public class IntegrationSettingService {
	private final IntegrationSettingMapper mapper;
	private final ManagerApiKeyMapper keys;
	private final ObjectMapper json;

	private static String tenant() {
		String tenant = AuthUtil.getTenantId();
		if (tenant == null || tenant.isBlank() || AuthUtil.getUserId() == null || AuthUtil.getUserId() <= 0) {
			throw new ServiceException("缺少用户或租户信息");
		}
		return tenant;
	}

	private static long id(String value) {
		try {
			long id = Long.parseLong(value);
			if (id > 0) return id;
		} catch (NumberFormatException ex) {
			throw new ServiceException("编号无效");
		}
		throw new ServiceException("编号无效");
	}

	public List<ManagerKey> managerKeys() {
		return keys.selectList(Wrappers.<ManagerApiKeyEntity>lambdaQuery()
			.select(ManagerApiKeyEntity::getId, ManagerApiKeyEntity::getName,
				ManagerApiKeyEntity::getMaskedKey, ManagerApiKeyEntity::getAllowTradeRequest)
			.eq(ManagerApiKeyEntity::getTenantId, tenant())
			.eq(ManagerApiKeyEntity::getKeyType, "MANAGER")
			.eq(ManagerApiKeyEntity::getKeyStatus, "ENABLED")
			.orderByAsc(ManagerApiKeyEntity::getName))
			.stream().map(k -> new ManagerKey(k.getId().toString(), k.getName(), k.getMaskedKey(),
				Boolean.TRUE.equals(k.getAllowTradeRequest()))).toList();
	}

	public List<Saved<Broker>> brokers() {
		return list(Kind.BROKER, Broker.class);
	}

	public List<Saved<Cluster>> clusters() {
		return list(Kind.CLUSTER, Cluster.class);
	}

	private <T> List<Saved<T>> list(Kind kind, Class<T> type) {
		return mapper.selectList(Wrappers.<IntegrationSetting>lambdaQuery()
			.eq(IntegrationSetting::getTenantId, tenant()).eq(IntegrationSetting::getKind, kind.name())
			.orderByDesc(IntegrationSetting::getUpdateTime).orderByDesc(IntegrationSetting::getId))
			.stream().map(row -> saved(row, type)).toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public Saved<Broker> saveBroker(Save<Broker> request) {
		Broker b = request.value();
		checkUrls(b.logoUrl(), b.websiteUrl(), b.openAccountUrl(), b.clientCenterUrl(),
			b.depositUrl(), b.withdrawalUrl(), b.helpUrl());
		if (b.copyTrading() && !b.trading()) throw new ServiceException("跟单需要开启交易");
		ManagerApiKeyEntity key = keys.selectOne(Wrappers.<ManagerApiKeyEntity>lambdaQuery()
			.select(ManagerApiKeyEntity::getId, ManagerApiKeyEntity::getAllowTradeRequest)
			.eq(ManagerApiKeyEntity::getId, id(b.managerKeyId()))
			.eq(ManagerApiKeyEntity::getTenantId, tenant())
			.eq(ManagerApiKeyEntity::getKeyType, "MANAGER")
			.eq(ManagerApiKeyEntity::getKeyStatus, "ENABLED").last("FOR UPDATE"));
		if (key == null) throw new ServiceException("请选择本租户已启用的 Manager 密钥");
		if (b.trading() && !Boolean.TRUE.equals(key.getAllowTradeRequest())) throw new ServiceException("该密钥不允许交易");
		return save(Kind.BROKER, b.name().trim(), request);
	}

	@Transactional(rollbackFor = Exception.class)
	public Saved<Cluster> saveCluster(Save<Cluster> request) {
		Cluster c = request.value();
		Set<String> names = new HashSet<>();
		Set<String> addresses = new HashSet<>();
		for (Node node : c.nodes()) {
			URI uri = parseUrl(node.url(), true);
			String canonical = uri.getScheme().toLowerCase(Locale.ROOT) + "://" + uri.getHost().toLowerCase(Locale.ROOT)
				+ ":" + (uri.getPort() == -1 ? 443 : uri.getPort()) + (uri.getRawPath().isEmpty() ? "/" : uri.getRawPath());
			if (!names.add(node.name().trim().toLowerCase(Locale.ROOT)) || !addresses.add(canonical)) {
				throw new ServiceException("节点名称和地址不能重复");
			}
		}
		if (c.enabled() && c.nodes().stream().noneMatch(Node::enabled)) {
			throw new ServiceException("请至少启用一个节点");
		}
		return save(Kind.CLUSTER, c.name().trim(), request);
	}

	private static void checkUrls(String... urls) {
		for (String url : urls) {
			if (url != null && !url.isEmpty()) parseUrl(url, false);
		}
	}

	private static URI parseUrl(String input, boolean node) {
		try {
			URI uri = URI.create(input).normalize();
			boolean validScheme = "https".equalsIgnoreCase(uri.getScheme()) || node && "wss".equalsIgnoreCase(uri.getScheme());
			if (input.length() <= 1024 && validScheme && uri.getHost() != null && uri.getUserInfo() == null
				&& uri.getPort() != 0 && uri.getPort() <= 65535
				&& (!node || uri.getQuery() == null && uri.getFragment() == null)) return uri;
		} catch (IllegalArgumentException e) {
			throw new ServiceException("地址格式错误");
		}
		throw new ServiceException(node ? "节点地址须为 HTTPS 或 WSS，不能包含凭据、查询或片段" : "请输入不含凭据的 HTTPS 地址");
	}

	private void validateCatalog(Personalization value) {
		checkUrls(value.logoUrl(), value.iconUrl(), value.websiteUrl());
		if (value.defaultGroupId() != null && mapper.countActiveGroup(id(value.defaultGroupId())) != 1) {
			throw new ServiceException("默认组不存在或已停用");
		}
		Set<String> symbols = new HashSet<>(value.defaultSymbols());
		if (symbols.size() != value.defaultSymbols().size()) throw new ServiceException("默认品种不能重复");
		Charts charts = value.charts();
		Stream.of(charts.pc(), charts.app(), charts.web()).flatMap(List::stream).map(Chart::symbol).forEach(symbols::add);
		if (!symbols.isEmpty() && mapper.countActiveSymbols(symbols) != symbols.size()) {
			throw new ServiceException("存在已停用或无效的品种");
		}
	}

	public Editions personalization() {
		IntegrationSetting row = mapper.selectOne(Wrappers.<IntegrationSetting>lambdaQuery()
			.eq(IntegrationSetting::getTenantId, tenant()).eq(IntegrationSetting::getKind, Kind.PERSONALIZATION.name()));
		if (row == null) return new Editions(null, null);
		Saved<Personalization> published = row.getPublishedRevision() == null ? null :
			new Saved<>(row.getId().toString(), row.getPublishedRevision(),
				decode(row.getPublishedPayload(), Personalization.class), row.getPublishedAt().toInstant().toString());
		return new Editions(saved(row, Personalization.class), published);
	}

	@Transactional(rollbackFor = Exception.class)
	public Saved<Personalization> savePersonalization(Save<Personalization> request) {
		validateCatalog(request.value());
		return save(Kind.PERSONALIZATION, "default", request);
	}

	@Transactional(rollbackFor = Exception.class)
	public Saved<Personalization> publish(Target target) {
		Editions editions = personalization();
		Saved<Personalization> draft = editions.draft();
		if (draft == null || !draft.id().equals(target.id()) || target.revision() != draft.revision()) throw stale();
		if (editions.published() != null && editions.published().revision() == draft.revision()) return editions.published();
		validateCatalog(draft.value());
		Date now = new Date();
		int changed = mapper.update(null, match(Kind.PERSONALIZATION, target)
			.set(IntegrationSetting::getPublishedPayload, encode(draft.value()))
			.set(IntegrationSetting::getPublishedAt, now)
			.set(IntegrationSetting::getPublishedRevision, draft.revision()));
		if (changed != 1) throw stale();
		return new Saved<>(draft.id(), draft.revision(), draft.value(), now.toInstant().toString());
	}

	private static LambdaUpdateWrapper<IntegrationSetting> match(Kind kind, Target target) {
		return Wrappers.<IntegrationSetting>lambdaUpdate()
			.eq(IntegrationSetting::getTenantId, tenant()).eq(IntegrationSetting::getKind, kind.name())
			.eq(IntegrationSetting::getId, id(target.id())).eq(IntegrationSetting::getRevision, target.revision())
			.set(IntegrationSetting::getUpdateUser, AuthUtil.getUserId());
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean remove(Kind kind, Target target) {
		if (kind == Kind.PERSONALIZATION) throw new ServiceException("不能删除个性化配置");
		if (mapper.update(null, match(kind, target).set(IntegrationSetting::getIsDeleted, 1)) != 1) throw stale();
		return true;
	}

	private <T> Saved<T> save(Kind kind, String name, Save<T> request) {
		String payload = encode(request.value());
		Date now = new Date();
		String id = request.id();
		int next = request.revision() + 1;
		try {
			if (id == null) {
				if (request.revision() != 0) throw stale();
				IntegrationSetting row = new IntegrationSetting();
				row.setTenantId(tenant());
				row.setKind(kind.name());
				row.setName(name);
				row.setPayload(payload);
				row.setRevision(next);
				row.setCreateUser(AuthUtil.getUserId());
				row.setUpdateUser(AuthUtil.getUserId());
				row.setCreateTime(now);
				row.setUpdateTime(now);
				if (mapper.insert(row) != 1) throw stale();
				id = row.getId().toString();
			} else {
				int changed = mapper.update(null, match(kind, new Target(id, request.revision()))
					.set(IntegrationSetting::getName, name).set(IntegrationSetting::getPayload, payload)
					.set(IntegrationSetting::getRevision, next).set(IntegrationSetting::getUpdateTime, now));
				if (changed != 1) throw stale();
			}
		} catch (DuplicateKeyException ex) {
			throw new ServiceException("配置已存在，请刷新或更换名称");
		}
		return new Saved<>(id, next, request.value(), now.toInstant().toString());
	}

	private static ServiceException stale() {
		return new ServiceException("配置不存在或已被修改，请刷新重试");
	}

	private <T> Saved<T> saved(IntegrationSetting row, Class<T> type) {
		return new Saved<>(row.getId().toString(), row.getRevision(), decode(row.getPayload(), type),
			row.getUpdateTime().toInstant().toString());
	}

	private <T> T decode(String payload, Class<T> type) {
		try {
			return json.readValue(payload, type);
		} catch (JsonProcessingException e) {
			throw new ServiceException("配置数据格式错误");
		}
	}

	private String encode(Object value) {
		try {
			return json.writeValueAsString(value);
		} catch (JsonProcessingException e) {
			throw new ServiceException("无法保存配置");
		}
	}
}
