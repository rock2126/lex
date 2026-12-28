import Big from 'big.js'

import type { PriceAdjustmentBasis } from '@/services/api/market/priceStats'

export interface DailyPriceBar {
  date: string // YYYY-MM-DD
  open: string
  high: string
  low: string
  close: string
  volume?: string
  ticks?: string
  settlement?: string
}

export interface MaxDrawdownResult {
  maxDrawdownPct: string // non-positive or magnitude; expressed as negative percent string e.g. '-25.00'
  peakPrice: string
  troughPrice: string
  peakDate: string
  troughDate: string
}

export interface ComputedPriceStatsSummary {
  todayChange: string
  todayChangePct: string
  todayAmplitudePct: string
  high52W: string
  low52W: string
  allTimeHigh: string
  allTimeLow: string
  return5D: string
  return1M: string
  return6M: string
  return1Y: string
  return5Y: string
  returnSinceListing: string
  returnYTD: string
  maxDrawdown: MaxDrawdownResult
}

function safeBig(value?: string | number | null): Big | null {
  if (value === undefined || value === null || value === '') return null
  try {
    return new Big(String(value).trim())
  } catch {
    return null
  }
}

/**
 * Prototype rule: Prefer FORWARD adjusted price -> BACKWARD adjusted price -> UNADJUSTED price.
 */
export function selectAdjustmentBasis(available: { hasForwardAdjusted: boolean; hasBackwardAdjusted: boolean }): PriceAdjustmentBasis {
  if (available.hasForwardAdjusted) return 'FORWARD'
  if (available.hasBackwardAdjusted) return 'BACKWARD'
  return 'UNADJUSTED'
}

export function calculateReturnPct(currentPrice: string, referencePrice: string, decimals = 2): string {
  const cur = safeBig(currentPrice)
  const ref = safeBig(referencePrice)
  if (!cur || !ref || ref.eq(0)) return '0.00'
  return cur.minus(ref).times(100).div(ref).toFixed(decimals)
}

export function calculateAmplitudePct(high: string, low: string, prevClose: string, decimals = 2): string {
  const h = safeBig(high)
  const l = safeBig(low)
  const prev = safeBig(prevClose)
  if (!h || !l || !prev || prev.eq(0)) return '0.00'
  return h.minus(l).times(100).div(prev).toFixed(decimals)
}

/**
 * Computes maximum drawdown from chronologically ordered daily bars using big.js.
 * Uses bar highs as running peaks and bar lows (or close when low omitted) as troughs.
 */
export function calculateMaxDrawdown(bars: readonly DailyPriceBar[], decimals = 2): MaxDrawdownResult {
  if (bars.length === 0) {
    return {
      maxDrawdownPct: '0.00',
      peakPrice: '0',
      troughPrice: '0',
      peakDate: '',
      troughDate: ''
    }
  }

  const sorted = [...bars].sort((a, b) => a.date.localeCompare(b.date))
  let runningPeak = safeBig(sorted[0].high) || safeBig(sorted[0].close) || new Big(0)
  let runningPeakDate = sorted[0].date

  let bestDrawdown = new Big(0) // <= 0
  let bestPeak = runningPeak
  let bestTrough = safeBig(sorted[0].low) || safeBig(sorted[0].close) || new Big(0)
  let bestPeakDate = sorted[0].date
  let bestTroughDate = sorted[0].date

  for (const bar of sorted) {
    const high = safeBig(bar.high) || safeBig(bar.close) || new Big(0)
    const low = safeBig(bar.low) || safeBig(bar.close) || new Big(0)

    if (high.gt(runningPeak)) {
      runningPeak = high
      runningPeakDate = bar.date
    }

    if (runningPeak.gt(0)) {
      const dd = low.minus(runningPeak).times(100).div(runningPeak)
      if (dd.lt(bestDrawdown)) {
        bestDrawdown = dd
        bestPeak = runningPeak
        bestTrough = low
        bestPeakDate = runningPeakDate
        bestTroughDate = bar.date
      }
    }
  }

  return {
    maxDrawdownPct: bestDrawdown.toFixed(decimals),
    peakPrice: bestPeak.toFixed(),
    troughPrice: bestTrough.toFixed(),
    peakDate: bestPeakDate,
    troughDate: bestTroughDate
  }
}

function findBarAtOrBefore(sortedBars: readonly DailyPriceBar[], targetDateStr: string): DailyPriceBar | null {
  let candidate: DailyPriceBar | null = null
  for (const bar of sortedBars) {
    if (bar.date <= targetDateStr) {
      candidate = bar
    } else {
      break
    }
  }
  return candidate || sortedBars[0] || null
}

function shiftDate(isoDate: string, delta: { days?: number; months?: number; years?: number }): string {
  const d = new Date(`${isoDate}T00:00:00Z`)
  if (delta.years) d.setUTCFullYear(d.getUTCFullYear() + delta.years)
  if (delta.months) d.setUTCMonth(d.getUTCMonth() + delta.months)
  if (delta.days) d.setUTCDate(d.getUTCDate() + delta.days)
  return d.toISOString().slice(0, 10)
}

export function computePriceStatisticsFromBars(bars: readonly DailyPriceBar[], digits = 2): ComputedPriceStatsSummary {
  const sorted = [...bars].sort((a, b) => a.date.localeCompare(b.date))
  if (sorted.length === 0) {
    return {
      todayChange: '0.00',
      todayChangePct: '0.00',
      todayAmplitudePct: '0.00',
      high52W: '0',
      low52W: '0',
      allTimeHigh: '0',
      allTimeLow: '0',
      return5D: '0.00',
      return1M: '0.00',
      return6M: '0.00',
      return1Y: '0.00',
      return5Y: '0.00',
      returnSinceListing: '0.00',
      returnYTD: '0.00',
      maxDrawdown: calculateMaxDrawdown([])
    }
  }

  const latest = sorted[sorted.length - 1]
  const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : latest
  const latestClose = safeBig(latest.close) || new Big(0)
  const prevClose = safeBig(prev.close) || new Big(0)

  const todayChange = latestClose.minus(prevClose).toFixed(digits)
  const todayChangePct = calculateReturnPct(latest.close, prev.close, 2)
  const todayAmplitudePct = calculateAmplitudePct(latest.high, latest.low, prev.close, 2)

  // 52 weeks = 364 days window
  const cutoff52W = shiftDate(latest.date, { days: -364 })
  const bars52W = sorted.filter((b) => b.date >= cutoff52W)
  const scanRange = (list: readonly DailyPriceBar[]) => {
    let hi = safeBig(list[0].high) || new Big(0)
    let lo = safeBig(list[0].low) || new Big(0)
    for (const b of list) {
      const h = safeBig(b.high) || new Big(0)
      const l = safeBig(b.low) || new Big(0)
      if (h.gt(hi)) hi = h
      if (l.lt(lo)) lo = l
    }
    return { hi: hi.toFixed(digits), lo: lo.toFixed(digits) }
  }

  const range52W = scanRange(bars52W.length > 0 ? bars52W : sorted)
  const rangeAll = scanRange(sorted)

  const ref5D = sorted.length > 5 ? sorted[sorted.length - 6] : sorted[0]
  const ref1M = findBarAtOrBefore(sorted, shiftDate(latest.date, { months: -1 })) || sorted[0]
  const ref6M = findBarAtOrBefore(sorted, shiftDate(latest.date, { months: -6 })) || sorted[0]
  const ref1Y = findBarAtOrBefore(sorted, shiftDate(latest.date, { years: -1 })) || sorted[0]
  const ref5Y = findBarAtOrBefore(sorted, shiftDate(latest.date, { years: -5 })) || sorted[0]
  const firstBar = sorted[0]
  const prevYearEnd = `${Number(latest.date.slice(0, 4)) - 1}-12-31`
  const refYTD = findBarAtOrBefore(sorted, prevYearEnd) || sorted[0]

  return {
    todayChange,
    todayChangePct,
    todayAmplitudePct,
    high52W: range52W.hi,
    low52W: range52W.lo,
    allTimeHigh: rangeAll.hi,
    allTimeLow: rangeAll.lo,
    return5D: calculateReturnPct(latest.close, ref5D.close, 2),
    return1M: calculateReturnPct(latest.close, ref1M.close, 2),
    return6M: calculateReturnPct(latest.close, ref6M.close, 2),
    return1Y: calculateReturnPct(latest.close, ref1Y.close, 2),
    return5Y: calculateReturnPct(latest.close, ref5Y.close, 2),
    returnSinceListing: calculateReturnPct(latest.close, firstBar.close, 2),
    returnYTD: calculateReturnPct(latest.close, refYTD.close, 2),
    maxDrawdown: calculateMaxDrawdown(sorted, 2)
  }
}
