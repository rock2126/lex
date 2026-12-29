package org.trade.core.serviceUtils.impl;

import com.alibaba.fastjson.JSON;
import org.springblade.core.log.exception.ServiceException;
import org.springframework.util.PatternMatchUtils;
import org.springframework.util.StringUtils;
import org.trade.core.entity.SymbolConfEntity;
import org.trade.core.enums.SymbolCalculationType;
import org.trade.core.enums.TradeDirection;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageActiveSchedule;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageSymbolRule;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageTier;
import org.trade.core.parity.mapper.LeverageRuleSetMapper.Assignment;
import org.trade.core.parity.service.LeverageRuleParityService;
import org.trade.core.service.ISymbolsService;
import org.trade.core.serviceUtils.IExchangeSettlementService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import static java.math.BigDecimal.ZERO;

final class FloatingLeverage {
	private final List<List<LeverageSymbolRule>> sets = new ArrayList<>();
	private final Map<String, Optional<LeverageSymbolRule>> matches = new HashMap<>();
	private final Map<String, EnumMap<TradeDirection, Exposure>> bySymbol = new HashMap<>();
	private final ISymbolsService symbols;
	private final IExchangeSettlementService exchange;
	private final String currency;
	private final int decimals;

	FloatingLeverage(List<Assignment> assignments, LocalDateTime now, ISymbolsService symbols,
					 IExchangeSettlementService exchange, String currency) {
		this.symbols = symbols;
		this.exchange = exchange;
		this.currency = currency;
		this.decimals = assignments.isEmpty() || assignments.get(0).decimals() == null ? 2 : assignments.get(0).decimals();
		for (Assignment row : assignments) {
			if (!matches(row.assignedGroups(), row.groupPath())) continue;
			var rules = JSON.parseArray(row.rulesJson(), LeverageSymbolRule.class);
			LeverageRuleParityService.validateSymbolRules(rules);
			var activeRules = rules.stream().filter(rule -> active(rule.getSchedules(), now)).toList();
			if (!activeRules.isEmpty()) sets.add(activeRules);
		}
	}

	boolean configured() {
		return !sets.isEmpty();
	}

	boolean applies(String symbol) {
		return configured() && matches.computeIfAbsent(symbol, this::select).isPresent();
	}

	private Optional<LeverageSymbolRule> select(String symbol) {
		var info = symbols.getSymbol(symbol);
		String category = info != null && StringUtils.hasText(info.getClassify()) ? info.getClassify() : "Forex";
		for (var rules : sets) {
			for (int i = rules.size() - 1; i >= 0; i--) {
				var rule = rules.get(i);
				if (matches(rule.getSymbolExpression(), category + "/" + symbol)) return Optional.of(rule);
			}
		}
		return Optional.empty();
	}

	private static boolean matches(String expression, String path) {
		if (!StringUtils.hasText(expression)) return false;
		String full = path.replace('\\', '/').toUpperCase(Locale.ROOT);
		boolean match = expression.trim().startsWith("!");
		for (String item : expression.toUpperCase(Locale.ROOT).replace('\\', '/').split("[,;\\r\\n]+")) {
			String pattern = item.trim();
			boolean exclude = pattern.startsWith("!");
			if (exclude) pattern = pattern.substring(1).trim();
			if (pattern.isEmpty()) {
				if (exclude) return false;
				continue;
			}
			String target = pattern.contains("/") ? full : full.substring(full.lastIndexOf('/') + 1);
			if (PatternMatchUtils.simpleMatch(pattern, full) || PatternMatchUtils.simpleMatch(pattern, target)) match = !exclude;
		}
		return match;
	}

	static boolean active(List<LeverageActiveSchedule> schedules, LocalDateTime now) {
		if (schedules == null) return true;
		boolean restricted = false;
		LocalDate date = now.toLocalDate();
		LocalTime time = now.toLocalTime().withNano(0);
		for (var s : schedules) {
			if (s == null || !Boolean.TRUE.equals(s.getEnabled())) continue;
			restricted = true;
			if (StringUtils.hasText(s.getDateFrom()) && date.isBefore(LocalDate.parse(s.getDateFrom().trim()))) continue;
			if (StringUtils.hasText(s.getDateTo()) && date.isAfter(LocalDate.parse(s.getDateTo().trim()))) continue;
			if (!includes(s.getMonths(), date.getMonthValue()) || !includes(s.getDates(), date.getDayOfMonth())
				|| !includes(s.getWeekdays(), date.getDayOfWeek().getValue() % 7)) continue;
			if (s.getTimeWindows() != null && s.getTimeWindows().stream().anyMatch(w ->
				!time.isBefore(LocalTime.parse(w.getStart())) && !time.isAfter(LocalTime.parse(w.getEnd())))) return true;
		}
		return !restricted;
	}

	private static boolean includes(List<Integer> values, int value) {
		return values == null || values.isEmpty() || values.contains(value);
	}

	void add(String symbol, TradeDirection direction, boolean position, BigDecimal lots,
			 BigDecimal price, String config, BigDecimal base) {
		if (lots.signum() == 0) return;
		var rule = matches.get(symbol).orElseThrow();
		BigDecimal units = lots;
		if ("notional".equals(rule.getScope()) || "symbol_notional".equals(rule.getScope())) {
			var conf = JSON.parseObject(config, SymbolConfEntity.class);
			units = lots.multiply(BigDecimal.valueOf(conf.getContractSize()));
			if (conf.getCalculationType() != SymbolCalculationType.FOREIGN_CURRENCY) units = units.multiply(price);
			String target = StringUtils.hasText(rule.getCurrency()) ? rule.getCurrency().trim() : currency;
			String source = conf.getBaseCurrency();
			if (!StringUtils.hasText(source)) throw new ServiceException("浮动杠杆缺少基础货币");
			if (!source.equalsIgnoreCase(target)) units = exchange.exchangeSettlementUsd(source, units, target, null);
		}
		if (units.signum() <= 0) throw new ServiceException("浮动杠杆分层单位必须大于零");
		var side = bySymbol.computeIfAbsent(symbol, key -> new EnumMap<>(TradeDirection.class))
			.computeIfAbsent(direction, key -> new Exposure());
		(position ? side.positions : side.requests).add(units, base);
	}

	private record Pool(LeverageSymbolRule rule, String symbol) {}

	BigDecimal margin() {
		Map<Pool, Exposure> pools = new HashMap<>();
		bySymbol.forEach((symbol, sides) -> {
			var rule = matches.get(symbol).orElseThrow();
			var buy = sides.get(TradeDirection.BUY);
			var sell = sides.get(TradeDirection.SELL);
			var selected = sell == null || (buy != null && buy.base().compareTo(sell.base()) >= 0) ? buy : sell;
			boolean separate = "symbol_volume".equals(rule.getScope()) || "symbol_notional".equals(rule.getScope());
			var pool = pools.computeIfAbsent(new Pool(rule, separate ? symbol : ""), key -> new Exposure());
			pool.positions.add(selected.positions.units, selected.positions.base);
			pool.requests.add(selected.requests.units, selected.requests.base);
		});
		BigDecimal total = ZERO;
		for (var entry : pools.entrySet()) {
			var tiers = entry.getKey().rule().getTiers();
			var exposure = entry.getValue();
			total = total.add(exposure.positions.charge(tiers, ZERO, true, decimals))
				.add(exposure.requests.charge(tiers, exposure.positions.units, false, decimals));
		}
		return total;
	}

	private static final class Exposure {
		final Portion positions = new Portion();
		final Portion requests = new Portion();

		BigDecimal base() {
			return positions.base.add(requests.base);
		}
	}

	private static final class Portion {
		BigDecimal units = ZERO;
		BigDecimal base = ZERO;

		void add(BigDecimal quantity, BigDecimal amount) {
			units = units.add(quantity);
			base = base.add(amount);
		}

		BigDecimal charge(List<LeverageTier> tiers, BigDecimal cursor, boolean maintenance, int decimals) {
			BigDecimal remaining = units;
			BigDecimal amount = ZERO;
			for (var tier : tiers) {
				if (remaining.signum() == 0) break;
				String bound = tier.getTo().trim();
				BigDecimal take = "INFINITY".equalsIgnoreCase(bound) ? remaining : new BigDecimal(bound).subtract(cursor).min(remaining);
				if (take.signum() <= 0) continue;
				String rate = maintenance ? tier.getMaintenanceMarginRate() : tier.getInitialMarginRate();
				if (StringUtils.hasText(rate)) {
					amount = amount.add(base.multiply(take).multiply(new BigDecimal(rate.trim())).divide(units, decimals, RoundingMode.HALF_UP));
				}
				remaining = remaining.subtract(take);
				cursor = cursor.add(take);
			}
			if (remaining.signum() > 0) amount = amount.add(base.multiply(remaining).divide(units, decimals, RoundingMode.HALF_UP));
			return amount;
		}
	}
}
