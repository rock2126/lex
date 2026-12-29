package org.trade.market.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.market.entity.SymbolKlineEntity;
import org.trade.market.parity.dto.PriceStatsDTOs.DailyBar;
import org.trade.market.parity.dto.PriceStatsDTOs.PriceStatsItem;
import org.trade.market.parity.dto.PriceStatsDTOs.PriceStatsListParams;
import org.trade.market.parity.entity.PriceStatsEntity;
import org.trade.market.parity.mapper.PriceStatsMapper;
import org.trade.market.parity.mapper.PriceStatsMapper.Instrument;
import org.trade.market.utils.BrokerZone;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class PriceStatsParityService {

	private final PriceStatsMapper priceStatsMapper;

	public IPage<PriceStatsItem> list(PriceStatsListParams params) {
		String tenantId = MarketParitySupport.requireTenantId();
		int current = params != null && params.getCurrent() != null && params.getCurrent() > 0 ? params.getCurrent() : 1;
		int size = params != null && params.getSize() != null && params.getSize() > 0 ? Math.min(params.getSize(), 200) : 20;

		LambdaQueryWrapper<PriceStatsEntity> wrapper = new LambdaQueryWrapper<PriceStatsEntity>()
			.eq(PriceStatsEntity::getTenantId, tenantId)
			.eq(PriceStatsEntity::getIsDeleted, 0)
			.orderByAsc(PriceStatsEntity::getSymbol)
			.orderByAsc(PriceStatsEntity::getId);

		if (params != null) {
			if (StringUtils.hasText(params.getKeyword())) {
				String kw = params.getKeyword().trim();
				wrapper.and(w -> w.like(PriceStatsEntity::getSymbol, kw)
					.or().like(PriceStatsEntity::getSymbolGroup, kw));
			}
			if (StringUtils.hasText(params.getAssetClass())) {
				wrapper.eq(PriceStatsEntity::getAssetClass, params.getAssetClass().trim().toUpperCase(Locale.ROOT));
			}
			if (StringUtils.hasText(params.getAdjustmentBasis())) {
				wrapper.eq(PriceStatsEntity::getAdjustmentBasis, params.getAdjustmentBasis().trim().toUpperCase(Locale.ROOT));
			}
		}

		Page<PriceStatsEntity> page = priceStatsMapper.selectPage(new Page<>(current, size), wrapper);
		Page<PriceStatsItem> voPage = new Page<>(page.getCurrent(), page.getSize(), page.getTotal());
		voPage.setRecords(page.getRecords().stream().map(this::toDTO).toList());
		return voPage;
	}

	@Transactional(rollbackFor = Exception.class)
	public int recalculate(List<String> symbols) {
		String tenantId = MarketParitySupport.requireTenantId();
		Long userId = AuthUtil.getUserId();
		LocalDateTime now = LocalDateTime.now();
		long cutoff = System.currentTimeMillis();
		int written = 0;
		String after = null;
		while (true) {
			List<Instrument> batch = priceStatsMapper.instruments(symbols, after);
			if (batch.isEmpty()) break;
			List<String> codes = batch.stream().map(Instrument::symbol).toList();
			after = codes.get(codes.size() - 1);
			Map<String, List<SymbolKlineEntity>> bars = priceStatsMapper.dailyBars(codes, cutoff).stream()
				.collect(Collectors.groupingBy(SymbolKlineEntity::getSymbol));
			if (bars.isEmpty()) continue;
			Map<String, PriceStatsEntity> existing = priceStatsMapper.selectList(new LambdaQueryWrapper<PriceStatsEntity>()
				.eq(PriceStatsEntity::getTenantId, tenantId)
				.eq(PriceStatsEntity::getIsDeleted, 0)
				.eq(PriceStatsEntity::getAdjustmentBasis, "UNADJUSTED")
				.in(PriceStatsEntity::getSymbol, codes)
				.last("FOR UPDATE")).stream().collect(Collectors.toMap(PriceStatsEntity::getSymbol, Function.identity()));

			for (Instrument instrument : batch) {
				List<SymbolKlineEntity> series = bars.get(instrument.symbol());
				if (series == null) continue;
				if (instrument.digits() == null || instrument.digits() < 0 || instrument.digits() > 8) {
					throw new ServiceException("价格统计仅支持 0 到 8 位小数，请检查品种精度");
				}
				var zone = BrokerZone.resolve(instrument.zone());
				List<DailyBar> daily = series.stream().map(k -> new DailyBar(
					Instant.ofEpochMilli(k.getKlineTime()).atZone(zone).toLocalDate(),
					k.getOpen(), k.getHigh(), k.getLow(), k.getClose())).toList();
				PriceStatsEntity stats = PriceStatsCalculator.compute(instrument.symbol(), instrument.digits(), "UNADJUSTED", daily);
				stats.setTenantId(tenantId);
				stats.setSymbolGroup(instrument.symbolGroup());
				stats.setAssetClass(instrument.assetClass());
				stats.setUpdateTime(now);
				stats.setUpdateUser(userId);
				PriceStatsEntity prior = existing.get(instrument.symbol());
				if (prior == null) {
					stats.setCreateUser(userId);
					stats.setCreateTime(now);
					stats.setIsDeleted(0);
				} else {
					stats.setId(prior.getId());
				}
				int changed = prior == null ? priceStatsMapper.insert(stats) : priceStatsMapper.updateById(stats);
				if (changed != 1) throw new ServiceException("价格统计保存失败");
				written++;
			}
		}
		if (written == 0) throw new ServiceException("没有可重算的有效日 K 线，未更新价格统计");
		return written;
	}

	public PriceStatsItem calculateFromBars(String symbol, int digits, String adjustmentBasis, List<DailyBar> bars) {
		PriceStatsEntity computed = PriceStatsCalculator.compute(symbol, digits, adjustmentBasis, bars);
		computed.setUpdateTime(LocalDateTime.now());
		return toDTO(computed);
	}

	private PriceStatsItem toDTO(PriceStatsEntity e) {
		int digits = e.getDigits() != null ? e.getDigits() : 5;
		PriceStatsItem dto = new PriceStatsItem();
		dto.setId(e.getId() != null ? String.valueOf(e.getId()) : null);
		dto.setSymbol(e.getSymbol());
		dto.setSymbolGroup(e.getSymbolGroup());
		dto.setAssetClass(e.getAssetClass());
		dto.setDigits(digits);
		dto.setAdjustmentBasis(e.getAdjustmentBasis() != null ? e.getAdjustmentBasis() : "UNADJUSTED");
		dto.setTodayOpen(MarketParitySupport.formatDecimal(e.getTodayOpen(), digits));
		dto.setPrevClose(MarketParitySupport.formatDecimal(e.getPrevClose(), digits));
		dto.setLastPrice(MarketParitySupport.formatDecimal(e.getLastPrice(), digits));
		dto.setTodayHigh(MarketParitySupport.formatDecimal(e.getTodayHigh(), digits));
		dto.setTodayLow(MarketParitySupport.formatDecimal(e.getTodayLow(), digits));
		dto.setTodayVolume(e.getTodayVolume() != null ? e.getTodayVolume().stripTrailingZeros().toPlainString() : "0");
		dto.setTodayTicks(String.valueOf(e.getTodayTicks() != null ? e.getTodayTicks() : 0L));
		dto.setTodayChange(MarketParitySupport.formatDecimal(e.getTodayChange(), digits));
		dto.setTodayChangePct(MarketParitySupport.formatDecimal(e.getTodayChangePct(), 4));
		dto.setTodayAmplitudePct(MarketParitySupport.formatDecimal(e.getTodayAmplitudePct(), 4));
		dto.setPrevSettlement(e.getPrevSettlement() != null ? MarketParitySupport.formatDecimal(e.getPrevSettlement(), digits) : null);
		dto.setHigh52W(MarketParitySupport.formatDecimal(e.getHigh52w(), digits));
		dto.setLow52W(MarketParitySupport.formatDecimal(e.getLow52w(), digits));
		dto.setAllTimeHigh(MarketParitySupport.formatDecimal(e.getAllTimeHigh(), digits));
		dto.setAllTimeLow(MarketParitySupport.formatDecimal(e.getAllTimeLow(), digits));
		dto.setReturn5D(MarketParitySupport.formatDecimal(e.getReturn5d(), 4));
		dto.setReturn1M(MarketParitySupport.formatDecimal(e.getReturn1m(), 4));
		dto.setReturn6M(MarketParitySupport.formatDecimal(e.getReturn6m(), 4));
		dto.setReturn1Y(MarketParitySupport.formatDecimal(e.getReturn1y(), 4));
		dto.setReturn5Y(MarketParitySupport.formatDecimal(e.getReturn5y(), 4));
		dto.setReturnSinceListing(MarketParitySupport.formatDecimal(e.getReturnSinceListing(), 4));
		dto.setReturnYTD(MarketParitySupport.formatDecimal(e.getReturnYtd(), 4));
		dto.setMaxDrawdownPct(MarketParitySupport.formatDecimal(e.getMaxDrawdownPct(), 4));
		dto.setMaxDrawdownPeakDate(e.getMaxDrawdownPeakDate());
		dto.setMaxDrawdownTroughDate(e.getMaxDrawdownTroughDate());
		dto.setUpdatedAt(MarketParitySupport.formatDateTime(e.getUpdateTime()));
		return dto;
	}
}
