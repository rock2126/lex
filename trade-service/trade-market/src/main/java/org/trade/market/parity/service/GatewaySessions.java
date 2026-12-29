package org.trade.market.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.constant.BladeConstant;
import org.springblade.core.tool.constant.RoleConstant;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.trade.market.entity.QuoteSourceEntity;
import org.trade.market.enums.QuoteSourceType;
import org.trade.market.enums.UsableStatus;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolMapping;
import org.trade.market.parity.entity.LpGatewayEntity;
import org.trade.market.service.IQuoteSourceMarketService;
import org.trade.market.service.IQuoteSourceService;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class GatewaySessions {
	private final IQuoteSourceService sources;

	private static final Map<String, QuoteSourceType> PROVIDERS = Map.of(
		"ONEZERO", QuoteSourceType.ONEZERO, "PRIME_XM", QuoteSourceType.PRIMEXM);

	static boolean platformOperator() {
		Long id = AuthUtil.getUserId();
		String role = AuthUtil.getUserRole();
		if (id == null || id <= 0 || role == null || !BladeConstant.ADMIN_TENANT_ID.equals(AuthUtil.getTenantId())) {
			return false;
		}
		var roles = Arrays.stream(role.split(",")).map(String::trim).toList();
		return !roles.contains("client") && !roles.contains("ordinary")
			&& (roles.contains(RoleConstant.ADMIN) || roles.contains(RoleConstant.ADMINISTRATOR));
	}

	private QuoteSourceEntity source(String code, QuoteSourceType type, boolean lock) {
		QueryWrapper<QuoteSourceEntity> query = new QueryWrapper<QuoteSourceEntity>()
			.select("id", "code", "quote_source_type", "status", "symbol_source")
			.eq("code", code).eq("is_deleted", 0);
		if (lock) query.last("FOR UPDATE NOWAIT");
		QuoteSourceEntity source = sources.getOne(query);
		if (source == null || !code.equals(source.getCode()) || source.getQuoteSourceType() != type
			|| source.getStatus() != UsableStatus.ENABLE) {
			throw new ServiceException("找不到编码和供应商匹配的已启用行情源");
		}
		return source;
	}

	private QuoteSourceEntity bind(LpGatewayEntity gateway, boolean lock) {
		if (!platformOperator()) throw new ServiceException("仅平台管理员可操作共享 LP 会话");
		if (!Integer.valueOf(1).equals(gateway.getEnabled())) throw new ServiceException("请先启用网关");
		if (!StringUtils.hasText(gateway.getCode()) || !StringUtils.hasText(gateway.getProviderType())
			|| !PROVIDERS.containsKey(gateway.getProviderType())) {
			throw new ServiceException("请选择已配置的 OneZero 或 PrimeXM 行情源");
		}
		return source(gateway.getCode(), PROVIDERS.get(gateway.getProviderType()), lock);
	}

	boolean connected(LpGatewayEntity gateway) {
		if (!StringUtils.hasText(gateway.getProviderType()) || !PROVIDERS.containsKey(gateway.getProviderType())) return false;
		try {
			return Boolean.TRUE.equals(sources.getQuoteSourceMarketService(PROVIDERS.get(gateway.getProviderType()))
				.isConnect(gateway.getCode()));
		} catch (RuntimeException unavailable) {
			return false;
		}
	}

	boolean reconnect(LpGatewayEntity gateway) {
		QuoteSourceEntity source = bind(gateway, true);
		if (!Set.of("QUOTE", "TRADE_QUOTE", "TRADE").contains(gateway.getGatewayType())
			|| Integer.valueOf(1).equals(gateway.getTradeContextBusy())) {
			throw new ServiceException("网关类型不支持重连或交易通道繁忙");
		}
		try {
			IQuoteSourceMarketService adapter = sources.getQuoteSourceMarketService(source.getQuoteSourceType());
			adapter.reConnect(source.getCode());
			return Boolean.TRUE.equals(adapter.isConnect(source.getCode()));
		} catch (RuntimeException unavailable) {
			return false;
		}
	}

	Map<String, String> symbols(LpGatewayEntity gateway) {
		QuoteSourceEntity source = bind(gateway, false);
		if (!"QUOTE".equals(gateway.getGatewayType()) && !"TRADE_QUOTE".equals(gateway.getGatewayType())) {
			throw new ServiceException("该网关不支持行情品种导入");
		}
		String key = StringUtils.hasText(source.getSymbolSource()) ? source.getSymbolSource() : source.getCode();
		if (!key.equals(source.getCode())) source(key, source.getQuoteSourceType(), false);
		List<String> symbols;
		try {
			IQuoteSourceMarketService adapter = sources.getQuoteSourceMarketService(source.getQuoteSourceType());
			symbols = Boolean.TRUE.equals(adapter.isConnect(key)) ? adapter.querySymbols(key) : null;
		} catch (RuntimeException unavailable) {
			throw new ServiceException("无法查询 LP 行情会话");
		}
		if (symbols == null || symbols.isEmpty()) throw new ServiceException("行情源未登录或尚未收到上游品种清单");

		var mappings = MarketParitySupport.fromJsonList(gateway.getSymbolMappingsJson(),
			new TypeReference<List<GatewaySymbolMapping>>() {});
		Map<String, String> aliases = new LinkedHashMap<>();
		for (GatewaySymbolMapping mapping : mappings) {
			if (mapping == null || Boolean.FALSE.equals(mapping.getEnabled())) continue;
			if (!StringUtils.hasText(mapping.getSourceSymbol()) || !StringUtils.hasText(mapping.getTargetSymbol())) {
				throw new ServiceException("请补全网关品种映射");
			}
			String base = mapping.getSourceSymbol().trim().toUpperCase(Locale.ROOT);
			String target = mapping.getTargetSymbol().trim() + suffix(mapping.getTargetSuffix());
			aliases.putIfAbsent(base, target);
			aliases.putIfAbsent(base + suffix(mapping.getSourceSuffix()).toUpperCase(Locale.ROOT), target);
		}
		Map<String, String> catalog = new LinkedHashMap<>();
		for (String symbol : symbols) {
			if (StringUtils.hasText(symbol) && symbol.length() <= 64 && symbol.equals(symbol.trim())) {
				catalog.put(symbol, aliases.getOrDefault(symbol.toUpperCase(Locale.ROOT), symbol));
			}
		}
		return catalog;
	}

	private static String suffix(String suffix) {
		return suffix == null ? "" : suffix.trim();
	}
}
