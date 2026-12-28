package org.trade.market.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class PriceStatsDTOs {

	private PriceStatsDTOs() {
	}

	@Data
	public static class PriceStatsItem implements Serializable {
		private String id;
		private String symbol;
		private String symbolGroup;
		private String assetClass;
		private Integer digits;
		private String adjustmentBasis;
		private String todayOpen;
		private String prevClose;
		private String lastPrice;
		private String todayHigh;
		private String todayLow;
		private String todayVolume;
		private String todayTicks;
		private String todayChange;
		private String todayChangePct;
		private String todayAmplitudePct;
		private String prevSettlement;
		private String high52W;
		private String low52W;
		private String allTimeHigh;
		private String allTimeLow;
		private String return5D;
		private String return1M;
		private String return6M;
		private String return1Y;
		private String return5Y;
		private String returnSinceListing;
		private String returnYTD;
		private String maxDrawdownPct;
		private String maxDrawdownPeakDate;
		private String maxDrawdownTroughDate;
		private String updatedAt;
	}

	@Data
	public static class PriceStatsListParams implements Serializable {
		private String keyword;
		private String assetClass;
		private String adjustmentBasis;
		private Integer current = 1;
		private Integer size = 20;
	}

	@Data
	public static class RecalculateRequest implements Serializable {
		private List<String> symbols;
	}

	@Data
	public static class DailyBar implements Serializable {
		private LocalDate date;
		private BigDecimal open;
		private BigDecimal high;
		private BigDecimal low;
		private BigDecimal close;
		private BigDecimal volume;
		private Long ticks;

		public DailyBar() {
		}

		public DailyBar(LocalDate date, BigDecimal open, BigDecimal high, BigDecimal low, BigDecimal close) {
			this.date = date;
			this.open = open;
			this.high = high;
			this.low = low;
			this.close = close;
			this.volume = BigDecimal.ZERO;
			this.ticks = 0L;
		}
	}
}
