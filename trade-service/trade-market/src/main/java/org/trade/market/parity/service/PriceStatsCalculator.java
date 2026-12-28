package org.trade.market.parity.service;

import org.trade.market.parity.dto.PriceStatsDTOs.DailyBar;
import org.trade.market.parity.entity.PriceStatsEntity;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Pure BigDecimal price statistics calculator for 52W/ATH/ATL, period returns,
 * intraday metrics, and peak-to-trough maximum drawdown.
 */
public final class PriceStatsCalculator {

	private static final BigDecimal HUNDRED = new BigDecimal("100");
	private static final int PCT_SCALE = 4;
	private static final int CALC_SCALE = 12;

	private PriceStatsCalculator() {
	}

	public static PriceStatsEntity compute(String symbol, int digits, String adjustmentBasis, List<DailyBar> rawBars) {
		PriceStatsEntity stats = new PriceStatsEntity();
		stats.setSymbol(symbol);
		stats.setDigits(digits);
		stats.setAdjustmentBasis(adjustmentBasis != null ? adjustmentBasis : "UNADJUSTED");

		if (rawBars == null || rawBars.isEmpty()) {
			zeroFill(stats);
			return stats;
		}

		List<DailyBar> bars = new ArrayList<>(rawBars);
		bars.sort(Comparator.comparing(DailyBar::getDate));

		DailyBar latest = bars.get(bars.size() - 1);
		DailyBar prev = bars.size() >= 2 ? bars.get(bars.size() - 2) : latest;
		LocalDate latestDate = latest.getDate();

		BigDecimal todayOpen = nz(latest.getOpen());
		BigDecimal prevClose = nz(prev.getClose());
		BigDecimal lastPrice = nz(latest.getClose());
		BigDecimal todayHigh = nz(latest.getHigh());
		BigDecimal todayLow = nz(latest.getLow());
		BigDecimal todayVolume = nz(latest.getVolume());
		long todayTicks = latest.getTicks() != null ? latest.getTicks() : 0L;

		BigDecimal todayChange = lastPrice.subtract(prevClose).setScale(digits, RoundingMode.HALF_UP);
		BigDecimal todayChangePct = percentChange(lastPrice, prevClose);
		BigDecimal todayAmplitudePct = prevClose.compareTo(BigDecimal.ZERO) > 0
			? todayHigh.subtract(todayLow).multiply(HUNDRED).divide(prevClose, PCT_SCALE, RoundingMode.HALF_UP)
			: BigDecimal.ZERO.setScale(PCT_SCALE, RoundingMode.HALF_UP);

		LocalDate cutoff52W = latestDate.minusDays(365);
		BigDecimal high52W = null;
		BigDecimal low52W = null;
		BigDecimal ath = null;
		BigDecimal atl = null;

		BigDecimal runningPeak = null;
		LocalDate runningPeakDate = null;
		BigDecimal maxDrawdown = BigDecimal.ZERO;
		LocalDate mddPeakDate = null;
		LocalDate mddTroughDate = null;

		for (DailyBar bar : bars) {
			BigDecimal high = bar.getHigh() != null ? bar.getHigh() : nz(bar.getClose());
			BigDecimal low = bar.getLow() != null ? bar.getLow() : nz(bar.getClose());

			if (ath == null || high.compareTo(ath) > 0) {
				ath = high;
			}
			if (atl == null || low.compareTo(atl) < 0) {
				atl = low;
			}
			if (!bar.getDate().isBefore(cutoff52W)) {
				if (high52W == null || high.compareTo(high52W) > 0) {
					high52W = high;
				}
				if (low52W == null || low.compareTo(low52W) < 0) {
					low52W = low;
				}
			}

			if (runningPeak == null || high.compareTo(runningPeak) > 0) {
				runningPeak = high;
				runningPeakDate = bar.getDate();
			}
			if (runningPeak.compareTo(BigDecimal.ZERO) > 0) {
				BigDecimal dd = low.subtract(runningPeak)
					.multiply(HUNDRED)
					.divide(runningPeak, CALC_SCALE, RoundingMode.HALF_UP);
				if (dd.compareTo(maxDrawdown) < 0) {
					maxDrawdown = dd;
					mddPeakDate = runningPeakDate;
					mddTroughDate = bar.getDate();
				}
			}
		}

		stats.setTodayOpen(todayOpen.setScale(digits, RoundingMode.HALF_UP));
		stats.setPrevClose(prevClose.setScale(digits, RoundingMode.HALF_UP));
		stats.setLastPrice(lastPrice.setScale(digits, RoundingMode.HALF_UP));
		stats.setTodayHigh(todayHigh.setScale(digits, RoundingMode.HALF_UP));
		stats.setTodayLow(todayLow.setScale(digits, RoundingMode.HALF_UP));
		stats.setTodayVolume(todayVolume);
		stats.setTodayTicks(todayTicks);
		stats.setTodayChange(todayChange);
		stats.setTodayChangePct(todayChangePct);
		stats.setTodayAmplitudePct(todayAmplitudePct);

		stats.setHigh52w(nz(high52W).setScale(digits, RoundingMode.HALF_UP));
		stats.setLow52w(nz(low52W).setScale(digits, RoundingMode.HALF_UP));
		stats.setAllTimeHigh(nz(ath).setScale(digits, RoundingMode.HALF_UP));
		stats.setAllTimeLow(nz(atl).setScale(digits, RoundingMode.HALF_UP));

		stats.setReturn5d(percentChange(lastPrice, findBaseClose(bars, latestDate.minusDays(5))));
		stats.setReturn1m(percentChange(lastPrice, findBaseClose(bars, latestDate.minusMonths(1))));
		stats.setReturn6m(percentChange(lastPrice, findBaseClose(bars, latestDate.minusMonths(6))));
		stats.setReturn1y(percentChange(lastPrice, findBaseClose(bars, latestDate.minusYears(1))));
		stats.setReturn5y(percentChange(lastPrice, findBaseClose(bars, latestDate.minusYears(5))));
		stats.setReturnSinceListing(percentChange(lastPrice, nz(bars.get(0).getClose())));
		stats.setReturnYtd(percentChange(lastPrice, findYtdBaseClose(bars, latestDate.getYear())));

		stats.setMaxDrawdownPct(maxDrawdown.setScale(PCT_SCALE, RoundingMode.HALF_UP));
		stats.setMaxDrawdownPeakDate(mddPeakDate != null ? mddPeakDate.toString() : null);
		stats.setMaxDrawdownTroughDate(mddTroughDate != null ? mddTroughDate.toString() : null);
		return stats;
	}

	public static BigDecimal percentChange(BigDecimal current, BigDecimal base) {
		if (current == null || base == null || base.compareTo(BigDecimal.ZERO) <= 0) {
			return BigDecimal.ZERO.setScale(PCT_SCALE, RoundingMode.HALF_UP);
		}
		return current.subtract(base)
			.multiply(HUNDRED)
			.divide(base, PCT_SCALE, RoundingMode.HALF_UP);
	}

	private static BigDecimal findBaseClose(List<DailyBar> sortedBars, LocalDate targetDate) {
		DailyBar candidate = null;
		for (DailyBar bar : sortedBars) {
			if (!bar.getDate().isAfter(targetDate)) {
				candidate = bar;
			} else {
				break;
			}
		}
		if (candidate == null) {
			candidate = sortedBars.get(0);
		}
		return nz(candidate.getClose());
	}

	private static BigDecimal findYtdBaseClose(List<DailyBar> sortedBars, int year) {
		LocalDate jan1 = LocalDate.of(year, 1, 1);
		DailyBar lastPriorYear = null;
		DailyBar firstCurrentYear = null;
		for (DailyBar bar : sortedBars) {
			if (bar.getDate().isBefore(jan1)) {
				lastPriorYear = bar;
			} else if (firstCurrentYear == null) {
				firstCurrentYear = bar;
			}
		}
		if (lastPriorYear != null) {
			return nz(lastPriorYear.getClose());
		}
		return firstCurrentYear != null ? nz(firstCurrentYear.getClose()) : nz(sortedBars.get(0).getClose());
	}

	private static void zeroFill(PriceStatsEntity s) {
		BigDecimal z = BigDecimal.ZERO;
		s.setTodayOpen(z);
		s.setPrevClose(z);
		s.setLastPrice(z);
		s.setTodayHigh(z);
		s.setTodayLow(z);
		s.setTodayVolume(z);
		s.setTodayTicks(0L);
		s.setTodayChange(z);
		s.setTodayChangePct(z);
		s.setTodayAmplitudePct(z);
		s.setHigh52w(z);
		s.setLow52w(z);
		s.setAllTimeHigh(z);
		s.setAllTimeLow(z);
		s.setReturn5d(z);
		s.setReturn1m(z);
		s.setReturn6m(z);
		s.setReturn1y(z);
		s.setReturn5y(z);
		s.setReturnSinceListing(z);
		s.setReturnYtd(z);
		s.setMaxDrawdownPct(z);
	}

	private static BigDecimal nz(BigDecimal v) {
		return v != null ? v : BigDecimal.ZERO;
	}
}
