package org.trade.core.parity.service;

import com.alibaba.fastjson2.JSON;
import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.BeanPropertyRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.Assert;
import org.springframework.util.PatternMatchUtils;
import org.springframework.util.StringUtils;
import org.trade.core.entity.BagOrderEntity;
import org.trade.core.entity.SymbolConfEntity;
import org.trade.core.enums.TradeDirection;
import org.trade.core.enums.BagOrderStatus;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeRule;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeSymbolItem;
import org.trade.core.parity.entity.HoldingFeeRuleEntity;
import org.trade.core.service.ISymbolsService;
import org.trade.core.service.InventoryFeeSettlementService;
import org.trade.core.serviceUtils.IExchangeSettlementService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class HoldingFeeExecutionService {
	public static final long RETRY_SECONDS = 300;

	public static Instant latestCutoff(Instant now, ZoneId zone, LocalTime time) {
		var date = now.atZone(zone).toLocalDate();
		var cutoff = date.atTime(time).atZone(zone).toInstant();
		return now.isBefore(cutoff) ? date.minusDays(1).atTime(time).atZone(zone).toInstant() : cutoff;
	}

	public enum Result { UNMATCHED, SKIPPED, SETTLED }

	private record Account(String tenant, String group, String currency, BigDecimal available) {}
	private final JdbcTemplate jdbc;
	private final InventoryFeeSettlementService settlement;
	private final ISymbolsService symbols;
	private final IExchangeSettlementService exchange;

	@Transactional(rollbackFor = Exception.class)
	public Result accrue(BagOrderEntity position, Instant now) {
		var account = jdbc.queryForObject("""
			SELECT u.tenant_id, g.group_code, g.is_simulate, a.currency_unit, a.money-a.margin-a.isolated_margin AS available
			FROM trade_account a JOIN blade_user u ON u.id=a.client_id AND u.is_deleted=0
			JOIN trade_account_group g ON g.id=a.account_group_id AND g.is_deleted=0
			WHERE a.id=? AND a.client_id=? AND a.is_deleted=0 FOR UPDATE
			""", (rs, i) -> new Account(rs.getString("tenant_id"),
				groupPath(rs.getString("group_code"), rs.getBoolean("is_simulate")),
				rs.getString("currency_unit"), rs.getBigDecimal("available")), position.getTradeAccountId(), position.getUserId());
		var rules = jdbc.query("""
			SELECT * FROM trade_holding_fee_rule WHERE tenant_id=? AND status='ENABLED' AND is_deleted=0
			ORDER BY sort_order DESC, id DESC
			""", BeanPropertyRowMapper.newInstance(HoldingFeeRuleEntity.class), account.tenant());
		for (var entity : rules) {
			HoldingFeeRule rule = HoldingFeeRuleParityService.toDTO(entity);
			if (!eligible(rule, position.getTradeAccountId().toString(), account.group())) continue;
			for (var item : rule.getSymbols()) {
				if (!position.getSymbol().equalsIgnoreCase(item.getSymbol().trim())) continue;
				HoldingFeeRuleParityService.validateRule(rule);
				return apply(position, now, account, rule, item);
			}
		}
		return Result.UNMATCHED;
	}

	private Result apply(BagOrderEntity position, Instant now, Account account, HoldingFeeRule rule, HoldingFeeSymbolItem item) {
		var zone = StringUtils.hasText(rule.getServerTimeZone()) ? ZoneId.of(rule.getServerTimeZone()) : ZoneId.of("UTC");
		var time = LocalTime.parse(rule.getChargeTime());
		var cutoff = latestCutoff(now, zone, time);
		var date = cutoff.atZone(zone).toLocalDate();
		var opened = position.getCreateTime().toInstant();
		if (!opened.isBefore(cutoff) || !now.isBefore(cutoff.plusSeconds(RETRY_SECONDS))) return Result.SKIPPED;
		var first = opened.atZone(zone).toLocalDate();
		if (!opened.isBefore(first.atTime(time).atZone(zone).toInstant())) first = first.plusDays(1);
		BigDecimal multiplier = coefficient(rule, first, date);
		if (multiplier.signum() == 0) return Result.SKIPPED;

		var settlementDate = cutoff.atZone(ZoneId.of("Asia/Shanghai")).toLocalDate();
		if (jdbc.queryForObject("SELECT COUNT(*) FROM trade_inventory_fee_settlement WHERE bag_order_id=? AND settlement_date=?",
			Integer.class, position.getId(), settlementDate) > 0) return Result.SETTLED;
		if (jdbc.queryForObject("SELECT COUNT(*) FROM trade_holding_fee_charge WHERE tenant_id=? AND order_id=? AND charge_date=?",
			Integer.class, account.tenant(), position.getId().toString(), date.toString()) > 0) return Result.SKIPPED;

		Assert.isTrue(position.getBuySell() == TradeDirection.BUY || position.getBuySell() == TradeDirection.SELL, "Invalid position direction");
		var rate = new BigDecimal((position.getBuySell() == TradeDirection.BUY ? item.getBuyFee() : item.getSellFee()).trim());
		SymbolConfEntity conf = JSON.parseObject(position.getConf(), SymbolConfEntity.class);
		if ("POINTS".equals(rule.getChargeMode())) {
			var sym = symbols.getSymbol(position.getSymbol());
			Assert.notNull(sym, "Missing symbol");
			int decimals = sym.getSymbolDecimal();
			Assert.isTrue(decimals >= 0 && conf.getContractSize() > 0, "Invalid point value");
			rate = rate.multiply(BigDecimal.valueOf(conf.getContractSize())).movePointLeft(decimals);
		}
		String source = switch (rule.getChargeMode()) {
			case "POINTS", "PROFIT_CURRENCY" -> conf.getProfitCurrency();
			case "BASE_CURRENCY" -> conf.getBaseCurrency();
			case "MARGIN_CURRENCY" -> conf.getPrepaymentCurrency();
			case "DEPOSIT_CURRENCY" -> account.currency();
			default -> throw new IllegalArgumentException("Unsupported holding fee mode");
		};
		Assert.hasText(source, "Missing fee currency");
		Assert.hasText(account.currency(), "Missing settlement currency");
		BigDecimal nativeFee = HoldingFeeRuleParityService.calculateHoldingFee(rate, position.getOrderVolume(), multiplier, 8);
		if (nativeFee.signum() == 0) return Result.SKIPPED;
		BigDecimal fee = exchange.exchangeSettlementUsd(source, nativeFee, account.currency(), null).setScale(8, RoundingMode.HALF_UP);
		if (fee.signum() == 0) return Result.SKIPPED;
		Assert.isTrue(fee.signum() == nativeFee.signum(), "Invalid fee conversion");
		if (!rule.getSkipBalanceCheck() && fee.signum() < 0) {
			var accrued = jdbc.queryForObject("""
				SELECT COALESCE(SUM(interest_fees),0) FROM trade_bag_order
				WHERE trade_account_id=? AND status=? AND interest_fees<0
				""", BigDecimal.class, position.getTradeAccountId(), BagOrderStatus.BAG.getCode());
			if (account.available().add(accrued).add(fee).signum() < 0) return Result.SKIPPED;
		}
		if (!settlement.record(position, settlementDate, source, nativeFee, fee)) return Result.SKIPPED;
		int saved = jdbc.update("""
			INSERT INTO trade_holding_fee_charge(id,tenant_id,rule_id,order_id,charge_date,amount,currency,remark)
			VALUES(?,?,?,?,?,?,?,?)
			""", IdWorker.getId(), account.tenant(), Long.parseLong(rule.getId()), position.getId().toString(),
			date.toString(), fee, account.currency(), rule.getName());
		Assert.state(saved == 1, "Holding fee ledger write failed");
		return Result.SETTLED;
	}

	static BigDecimal coefficient(HoldingFeeRule rule, LocalDate first, LocalDate date) {
		int counted = 0;
		BigDecimal total = BigDecimal.ZERO;
		for (var day = first; !day.isAfter(date); day = day.plusDays(1)) {
			String value = rule.getWeekdayCoefficients().get(String.valueOf(day.getDayOfWeek().getValue() % 7));
			if (!StringUtils.hasText(value)) continue;
			BigDecimal coefficient = new BigDecimal(value.trim());
			counted++;
			total = total.add(coefficient);
			if (!day.equals(date)) continue;
			int afterFirst = counted - rule.getExemptionDays() - 1;
			if (afterFirst == 0) return rule.getCumulative() ? total : coefficient;
			int frequency = rule.getChargeFrequencyDays();
			if (afterFirst > 0 && frequency > 0 && afterFirst % frequency == 0) return coefficient;
		}
		return BigDecimal.ZERO;
	}

	static String groupPath(String code, boolean demo) {
		String path = normalize(code);
		return path.contains("/") ? path : (demo ? "DEMO/" : "REAL/") + path;
	}

	static boolean eligible(HoldingFeeRule rule, String id, String group) {
		if (contains(rule.getExcludeAccounts(), id)) return false;
		if (contains(rule.getIncludeAccounts(), id)) return true;
		boolean matched = false;
		for (String token : rule.getAccountGroupExpression().split("[,;\\n]")) {
			String pattern = token.trim();
			boolean exclude = pattern.startsWith("!");
			if (PatternMatchUtils.simpleMatch(normalize(exclude ? pattern.substring(1) : pattern), group)) matched = !exclude;
		}
		return matched;
	}

	private static boolean contains(String csv, String id) {
		return Arrays.stream(csv.split("[,;\\n]")).map(String::trim).anyMatch(id::equals);
	}

	private static String normalize(String path) {
		return path.replace('\\', '/').replaceFirst("^/+", "").toUpperCase(Locale.ROOT);
	}
}
