package org.trade.market.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import lombok.RequiredArgsConstructor;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.market.parity.dto.PriceStatsDTOs.DailyBar;
import org.trade.market.parity.dto.PriceStatsDTOs.PriceStatsItem;
import org.trade.market.parity.dto.PriceStatsDTOs.PriceStatsListParams;
import org.trade.market.parity.entity.PriceStatsEntity;
import org.trade.market.parity.mapper.PriceStatsMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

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
	public void recalculate(List<String> symbols) {
		String tenantId = MarketParitySupport.requireTenantId();
		LambdaQueryWrapper<PriceStatsEntity> wrapper = new LambdaQueryWrapper<PriceStatsEntity>()
			.eq(PriceStatsEntity::getTenantId, tenantId)
			.eq(PriceStatsEntity::getIsDeleted, 0);
		if (symbols != null && !symbols.isEmpty()) {
			wrapper.in(PriceStatsEntity::getSymbol, symbols);
		}
		List<PriceStatsEntity> existing = priceStatsMapper.selectList(wrapper);
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		for (PriceStatsEntity e : existing) {
			int digits = e.getDigits() != null ? e.getDigits() : 5;
			BigDecimal last = e.getLastPrice() != null ? e.getLastPrice() : BigDecimal.ZERO;
			BigDecimal prev = e.getPrevClose() != null ? e.getPrevClose() : BigDecimal.ZERO;
			BigDecimal high = e.getTodayHigh() != null ? e.getTodayHigh() : last;
			BigDecimal low = e.getTodayLow() != null ? e.getTodayLow() : last;

			e.setTodayChange(last.subtract(prev).setScale(digits, RoundingMode.HALF_UP));
			e.setTodayChangePct(PriceStatsCalculator.percentChange(last, prev));
			e.setTodayAmplitudePct(prev.compareTo(BigDecimal.ZERO) > 0
				? high.subtract(low).multiply(new BigDecimal("100")).divide(prev, 4, RoundingMode.HALF_UP)
				: BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP));
			if (e.getAllTimeHigh() == null || high.compareTo(e.getAllTimeHigh()) > 0) {
				e.setAllTimeHigh(high.setScale(digits, RoundingMode.HALF_UP));
			}
			if (e.getAllTimeLow() == null || (low.compareTo(BigDecimal.ZERO) > 0 && low.compareTo(e.getAllTimeLow()) < 0)) {
				e.setAllTimeLow(low.setScale(digits, RoundingMode.HALF_UP));
			}
			e.setUpdateUser(userId);
			e.setUpdateTime(now);
			priceStatsMapper.updateById(e);
		}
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
