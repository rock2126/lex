package org.trade.market.util;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;

import java.math.BigDecimal;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 账户组点差计算（与 MarketServiceImpl.priceBookSpread 顶档公式完全一致）。
 */
public final class SpreadQuoteCalculator {

	public record ParsedSpread(String type, BigDecimal buySpread) {
	}

	private static final int MAX_CACHE_SIZE = 1024;
	private static final ParsedSpread INVALID = new ParsedSpread("", null);
	private static final ConcurrentHashMap<String, ParsedSpread> SPREAD_CACHE = new ConcurrentHashMap<>();

	private SpreadQuoteCalculator() {
	}

	public static ParsedSpread parse(String spreadConfStr) {
		if (spreadConfStr == null || spreadConfStr.isEmpty()) {
			return null;
		}
		ParsedSpread cached = SPREAD_CACHE.get(spreadConfStr);
		if (cached != null) {
			return cached == INVALID ? null : cached;
		}
		ParsedSpread parsed = parseUncached(spreadConfStr);
		if (SPREAD_CACHE.size() >= MAX_CACHE_SIZE) {
			SPREAD_CACHE.clear();
		}
		SPREAD_CACHE.put(spreadConfStr, parsed != null ? parsed : INVALID);
		return parsed;
	}

	private static ParsedSpread parseUncached(String spreadConfStr) {
		if (!JSON.isValidObject(spreadConfStr)) {
			return null;
		}
		JSONObject spreadJson = JSON.parseObject(spreadConfStr);
		if (spreadJson == null || !spreadJson.containsKey("type")) {
			return null;
		}
		String spreadType = spreadJson.getString("type");
		if (!"fixed".equals(spreadType) && !"float".equals(spreadType)) {
			return null;
		}
		JSONObject valueJson = spreadJson.getJSONObject(spreadType);
		if (valueJson == null) {
			return null;
		}
		BigDecimal buySpread = valueJson.getBigDecimal("buy");
		if (buySpread == null) {
			return null;
		}
		return new ParsedSpread(spreadType, buySpread);
	}

	/**
	 * 返回调整后的 top-of-book [bid, ask]，配置无效或价格非法时返回 null。
	 */
	public static BigDecimal[] applyTopOfBookSpread(String spreadConfStr, BigDecimal rawBid, BigDecimal rawAsk, BigDecimal symbolDecimal) {
		return applyTopOfBookSpread(parse(spreadConfStr), rawBid, rawAsk, symbolDecimal);
	}

	public static BigDecimal[] applyTopOfBookSpread(ParsedSpread parsed, BigDecimal rawBid, BigDecimal rawAsk, BigDecimal symbolDecimal) {
		if (parsed == null || rawBid == null || rawAsk == null || symbolDecimal == null
			|| rawBid.compareTo(BigDecimal.ZERO) <= 0 || rawAsk.compareTo(rawBid) < 0) {
			return null;
		}
		BigDecimal adjustedAsk;
		if ("fixed".equals(parsed.type())) {
			adjustedAsk = rawBid.add(parsed.buySpread().multiply(symbolDecimal));
		} else if ("float".equals(parsed.type())) {
			adjustedAsk = rawAsk.add(parsed.buySpread().multiply(symbolDecimal));
		} else {
			return null;
		}
		if (adjustedAsk.compareTo(rawBid) < 0) {
			return null;
		}
		return new BigDecimal[]{rawBid, adjustedAsk};
	}
}
