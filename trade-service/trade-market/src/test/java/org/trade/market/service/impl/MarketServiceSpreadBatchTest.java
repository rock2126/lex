package org.trade.market.service.impl;

import com.alibaba.fastjson.JSON;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springblade.common.constant.RedisKey;
import org.springblade.common.dto.DepthDataDTO;
import org.springblade.common.dto.SymbolDepthDTO;
import org.springblade.common.dto.SymbolPriceDTO;
import org.springblade.core.redis.cache.BladeRedis;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.ListOperations;
import org.trade.market.conf.StaticCacheInfo;
import org.trade.market.job.BatchSavePriceCron;
import org.trade.market.mq.MarketQuotePublisher;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class MarketServiceSpreadBatchTest {

	@Test
	@SuppressWarnings("unchecked")
	void batchesPerGroupRedisHashWritesPreservesExactSpreadPrecisionAndThrottlesSpreadDepthWrites() throws Exception {
		String symbol = "SPR" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
		String source = "mt5test";
		String key = source + "-" + symbol;

		MarketServiceImpl service = new MarketServiceImpl();
		BladeRedis redis = mock(BladeRedis.class);
		HashOperations<String, Object, Object> hashOps = mock(HashOperations.class);
		ListOperations<String, Object> listOps = mock(ListOperations.class);
		when(redis.getHashOps()).thenReturn(hashOps);
		when(redis.getListOps()).thenReturn(listOps);
		MarketQuotePublisher publisher = mock(MarketQuotePublisher.class);

		inject(service, "bladeRedis", redis);
		inject(service, "marketQuotePublisher", publisher);

		StaticCacheInfo.quoteSourcePriorityMap.put(source, 1);
		StaticCacheInfo.subscribeSymbolMap.put(key, List.of(symbol));
		StaticCacheInfo.priceTimeOnOffMap.put(symbol, true);
		StaticCacheInfo.tradeSymbolConfMap.put(symbol,
			"{\"symbolDecimal\":0.01,\"accountGroupIds\":[1,2,3]}");
		// Group 1: fixed buy=25 => ask0 = 100.00 + 0.25 = 100.25, ask1 = 100.25 + (100.15 - 100.10) = 100.30
		StaticCacheInfo.tradeAccountGroupConfMap.put(symbol + "-1",
			"{\"spreadConf\":{\"type\":\"fixed\",\"fixed\":{\"buy\":25,\"sell\":0}}}");
		// Group 2: float buy=12 => ask0 = 100.10 + 0.12 = 100.22, ask1 = 100.15 + 0.12 = 100.27
		StaticCacheInfo.tradeAccountGroupConfMap.put(symbol + "-2",
			"{\"spreadConf\":{\"type\":\"float\",\"float\":{\"buy\":12,\"sell\":0}}}");
		// Group 3: malformed spreadConf must be safely ignored without aborting groups 1 & 2
		StaticCacheInfo.tradeAccountGroupConfMap.put(symbol + "-3",
			"{\"spreadConf\":\"not-json\"}");

		try {
			List<DepthDataDTO> rawAsks = new ArrayList<>(List.of(
				new DepthDataDTO(new BigDecimal("100.10"), new BigDecimal("5")),
				new DepthDataDTO(new BigDecimal("100.15"), new BigDecimal("8"))
			));
			List<DepthDataDTO> rawBids = new ArrayList<>(List.of(
				new DepthDataDTO(new BigDecimal("100.00"), new BigDecimal("4"))
			));
			SymbolDepthDTO tick1 = new SymbolDepthDTO(1_700_000_000_000L, key, symbol, null, rawAsks, rawBids);

			service.sendPriceBook(tick1);

			// Batched putAll once for MARKET_SPREAD_PRICE and once for MARKET_SPREAD_DEPTH; zero per-group put() calls.
			verify(hashOps, never()).put(eq(RedisKey.MARKET_SPREAD_PRICE), any(), any());
			verify(hashOps, never()).put(eq(RedisKey.MARKET_SPREAD_DEPTH), any(), any());

			ArgumentCaptor<Map<Object, Object>> priceBatchCap = ArgumentCaptor.forClass(Map.class);
			verify(hashOps, times(1)).putAll(eq(RedisKey.MARKET_SPREAD_PRICE), priceBatchCap.capture());
			Map<Object, Object> priceBatch = priceBatchCap.getValue();
			assertEquals(2, priceBatch.size());

			SymbolPriceDTO g1Price = JSON.parseObject((String) priceBatch.get(symbol + "-1"), SymbolPriceDTO.class);
			SymbolPriceDTO g2Price = JSON.parseObject((String) priceBatch.get(symbol + "-2"), SymbolPriceDTO.class);
			assertEquals(0, new BigDecimal("100.00").compareTo(g1Price.getPriceData().getBuy()));
			assertEquals(0, new BigDecimal("100.25").compareTo(g1Price.getPriceData().getSell()));
			assertEquals(0, new BigDecimal("100.00").compareTo(g2Price.getPriceData().getBuy()));
			assertEquals(0, new BigDecimal("100.22").compareTo(g2Price.getPriceData().getSell()));

			ArgumentCaptor<Map<Object, Object>> depthBatchCap = ArgumentCaptor.forClass(Map.class);
			verify(hashOps, times(1)).putAll(eq(RedisKey.MARKET_SPREAD_DEPTH), depthBatchCap.capture());
			Map<Object, Object> depthBatch = depthBatchCap.getValue();
			assertEquals(2, depthBatch.size());

			SymbolDepthDTO g1Depth = JSON.parseObject((String) depthBatch.get(symbol + "-1"), SymbolDepthDTO.class);
			SymbolDepthDTO g2Depth = JSON.parseObject((String) depthBatch.get(symbol + "-2"), SymbolDepthDTO.class);
			assertEquals(0, new BigDecimal("100.25").compareTo(g1Depth.getAsks().get(0).getPrice()));
			assertEquals(0, new BigDecimal("100.30").compareTo(g1Depth.getAsks().get(1).getPrice()));
			assertEquals(0, new BigDecimal("100.22").compareTo(g2Depth.getAsks().get(0).getPrice()));
			assertEquals(0, new BigDecimal("100.27").compareTo(g2Depth.getAsks().get(1).getPrice()));

			// Base DTO asks must not be mutated across groups.
			assertEquals(0, new BigDecimal("100.10").compareTo(rawAsks.get(0).getPrice()));
			assertEquals(0, new BigDecimal("100.15").compareTo(rawAsks.get(1).getPrice()));

			verify(publisher, times(2)).price(any(SymbolPriceDTO.class));
			verify(publisher, times(2)).depth(any(SymbolDepthDTO.class));

			// Immediate second tick within 200ms DEPTH_THROTTLE_MS: updates spread price batch, skips depth Redis & MQ.
			// Also update group 2 spread config to verify cache invalidation on config change.
			StaticCacheInfo.tradeAccountGroupConfMap.put(symbol + "-2",
				"{\"spreadConf\":{\"type\":\"float\",\"float\":{\"buy\":20,\"sell\":0}}}");
			SymbolDepthDTO tick2 = new SymbolDepthDTO(1_700_000_000_050L, key, symbol, null,
				List.of(new DepthDataDTO(new BigDecimal("100.20"), new BigDecimal("5"))),
				List.of(new DepthDataDTO(new BigDecimal("100.05"), new BigDecimal("4"))));

			service.sendPriceBook(tick2);

			verify(hashOps, times(2)).putAll(eq(RedisKey.MARKET_SPREAD_PRICE), priceBatchCap.capture());
			verify(hashOps, times(1)).putAll(eq(RedisKey.MARKET_SPREAD_DEPTH), anyMap());
			verify(publisher, times(2)).depth(any(SymbolDepthDTO.class));

			SymbolPriceDTO g2Updated = JSON.parseObject((String) priceBatchCap.getValue().get(symbol + "-2"), SymbolPriceDTO.class);
			assertEquals(0, new BigDecimal("100.40").compareTo(g2Updated.getPriceData().getSell()));
		} finally {
			StaticCacheInfo.quoteSourcePriorityMap.remove(source);
			StaticCacheInfo.subscribeSymbolMap.remove(key);
			StaticCacheInfo.priceTimeOnOffMap.remove(symbol);
			StaticCacheInfo.tradeSymbolConfMap.remove(symbol);
			StaticCacheInfo.tradeAccountGroupConfMap.remove(symbol + "-1");
			StaticCacheInfo.tradeAccountGroupConfMap.remove(symbol + "-2");
			StaticCacheInfo.tradeAccountGroupConfMap.remove(symbol + "-3");
			StaticCacheInfo.latestQuoteSourcePriceMap.remove(key);
			StaticCacheInfo.lastSymbolTimeMap.remove(symbol);
			StaticCacheInfo.lastSymbolSaveMap.remove(symbol);
			StaticCacheInfo.symbolQuoteSourcePriorityMap.remove(symbol);
			StaticCacheInfo.filterLastSymbolBidMap.remove(symbol);
			StaticCacheInfo.filterSymbolBidNumMap.remove(symbol);
			BatchSavePriceCron.savePriceMap.keySet().removeIf(k -> k.startsWith(symbol + "-"));
		}
	}

	private static void inject(Object target, String name, Object value) throws Exception {
		Field field = target.getClass().getDeclaredField(name);
		field.setAccessible(true);
		field.set(target, value);
	}
}
