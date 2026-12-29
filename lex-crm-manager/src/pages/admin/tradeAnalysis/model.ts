import Big from 'big.js'

import type { AccountRankRecord, DailyTradeTrendRow, PositionOrderRecord, TradeGranularity } from '@/services/api/tradeAnalysis'

export interface PositionSummaryRow {
  symbol: string
  buyCount: number
  sellCount: number
  buyVolume: string
  sellVolume: string
  avgBuyPrice: string
  avgSellPrice: string
  netVolume: string
  totalVolume: string
  totalProfit: string
  notionalUsd: string
}

export interface CurrencyExposureRow {
  asset: string
  netVolume: string
  usdRate: string
  valueUsd: string
  positionCount: number
}

export interface SentimentSnapshot {
  buyCount: number
  sellCount: number
  buyVolume: string
  sellVolume: string
  buyCountRatioPct: string
  sellCountRatioPct: string
  buyVolumeRatioPct: string
  sellVolumeRatioPct: string
}

export interface HistoryPerformanceMetrics {
  totalTrades: number
  winTrades: number
  lossTrades: number
  winRatePct: string
  payoffRatio: string
  totalVolume: string
  totalProfit: string
  totalFees: string
  totalSwap: string
  netPnl: string
  avgTradesPerDay: string
}

function safeBig(value?: string | number | null): Big {
  if (value === undefined || value === null || value === '') return new Big(0)
  try {
    return new Big(String(value).trim())
  } catch {
    return new Big(0)
  }
}

export function aggregatePositionSummary(positions: readonly PositionOrderRecord[]): PositionSummaryRow[] {
  const map = new Map<
    string,
    {
      buyCount: number
      sellCount: number
      buyVol: Big
      sellVol: Big
      buyWeightedPrice: Big
      sellWeightedPrice: Big
      profit: Big
      notionalUsd: Big
    }
  >()

  for (const pos of positions) {
    const entry = map.get(pos.symbol) || {
      buyCount: 0,
      sellCount: 0,
      buyVol: new Big(0),
      sellVol: new Big(0),
      buyWeightedPrice: new Big(0),
      sellWeightedPrice: new Big(0),
      profit: new Big(0),
      notionalUsd: new Big(0)
    }

    const vol = safeBig(pos.volume).abs()
    const openPrice = safeBig(pos.openPrice)
    const contractSize = safeBig(pos.contractSize || '100000')
    const usdRate = safeBig(pos.usdRate || '1')

    if (pos.buySell === 'BUY') {
      entry.buyCount += 1
      entry.buyVol = entry.buyVol.plus(vol)
      entry.buyWeightedPrice = entry.buyWeightedPrice.plus(vol.times(openPrice))
    } else {
      entry.sellCount += 1
      entry.sellVol = entry.sellVol.plus(vol)
      entry.sellWeightedPrice = entry.sellWeightedPrice.plus(vol.times(openPrice))
    }

    entry.profit = entry.profit.plus(safeBig(pos.profit))
    entry.notionalUsd = entry.notionalUsd.plus(vol.times(contractSize).times(usdRate))
    map.set(pos.symbol, entry)
  }

  return Array.from(map.entries())
    .map(([symbol, agg]) => {
      const avgBuy = agg.buyVol.gt(0) ? agg.buyWeightedPrice.div(agg.buyVol).toFixed(5) : '0.00000'
      const avgSell = agg.sellVol.gt(0) ? agg.sellWeightedPrice.div(agg.sellVol).toFixed(5) : '0.00000'
      const netVol = agg.buyVol.minus(agg.sellVol)
      const totalVol = agg.buyVol.plus(agg.sellVol)
      return {
        symbol,
        buyCount: agg.buyCount,
        sellCount: agg.sellCount,
        buyVolume: agg.buyVol.toFixed(2),
        sellVolume: agg.sellVol.toFixed(2),
        avgBuyPrice: avgBuy,
        avgSellPrice: avgSell,
        netVolume: netVol.toFixed(2),
        totalVolume: totalVol.toFixed(2),
        totalProfit: agg.profit.toFixed(2),
        notionalUsd: agg.notionalUsd.toFixed(2)
      }
    })
    .sort((a, b) => safeBig(b.totalVolume).cmp(safeBig(a.totalVolume)))
}

export function aggregatePositionExposure(positions: readonly PositionOrderRecord[]): CurrencyExposureRow[] {
  const map = new Map<string, { netVol: Big; usdRate: Big; valueUsd: Big; count: number }>()

  for (const pos of positions) {
    const asset = pos.baseCurrency || (pos.symbol.length >= 6 ? pos.symbol.slice(0, 3) : pos.symbol)
    const entry = map.get(asset) || { netVol: new Big(0), usdRate: safeBig(pos.usdRate || '1'), valueUsd: new Big(0), count: 0 }
    const vol = safeBig(pos.volume).abs()
    const signedVol = pos.buySell === 'BUY' ? vol : vol.times(-1)
    const contractSize = safeBig(pos.contractSize || '100000')
    const usdRate = safeBig(pos.usdRate || '1')

    entry.netVol = entry.netVol.plus(signedVol)
    entry.usdRate = usdRate
    entry.valueUsd = entry.valueUsd.plus(signedVol.times(contractSize).times(usdRate))
    entry.count += 1
    map.set(asset, entry)
  }

  return Array.from(map.entries())
    .map(([asset, item]) => ({
      asset,
      netVolume: item.netVol.toFixed(2),
      usdRate: item.usdRate.toFixed(4),
      valueUsd: item.valueUsd.toFixed(2),
      positionCount: item.count
    }))
    .sort((a, b) => safeBig(b.valueUsd).abs().cmp(safeBig(a.valueUsd).abs()))
}

export function computePositionSentiment(positions: readonly PositionOrderRecord[]): SentimentSnapshot {
  let buyCount = 0
  let sellCount = 0
  let buyVol = new Big(0)
  let sellVol = new Big(0)

  for (const pos of positions) {
    const vol = safeBig(pos.volume).abs()
    if (pos.buySell === 'BUY') {
      buyCount += 1
      buyVol = buyVol.plus(vol)
    } else {
      sellCount += 1
      sellVol = sellVol.plus(vol)
    }
  }

  const totalCount = buyCount + sellCount
  const totalVol = buyVol.plus(sellVol)

  const buyCountRatio = totalCount > 0 ? new Big(buyCount).times(100).div(totalCount).toFixed(2) : '0.00'
  const sellCountRatio = totalCount > 0 ? new Big(sellCount).times(100).div(totalCount).toFixed(2) : '0.00'
  const buyVolRatio = totalVol.gt(0) ? buyVol.times(100).div(totalVol).toFixed(2) : '0.00'
  const sellVolRatio = totalVol.gt(0) ? sellVol.times(100).div(totalVol).toFixed(2) : '0.00'

  return {
    buyCount,
    sellCount,
    buyVolume: buyVol.toFixed(2),
    sellVolume: sellVol.toFixed(2),
    buyCountRatioPct: buyCountRatio,
    sellCountRatioPct: sellCountRatio,
    buyVolumeRatioPct: buyVolRatio,
    sellVolumeRatioPct: sellVolRatio
  }
}

export function computeHistoryMetrics(
  trends: readonly DailyTradeTrendRow[],
  accountRanks: readonly AccountRankRecord[]
): HistoryPerformanceMetrics {
  let totalTrades = 0
  let totalVolume = new Big(0)
  let totalProfit = new Big(0)
  let totalFees = new Big(0)
  let totalSwap = new Big(0)

  for (const row of trends) {
    totalTrades += row.tradeCount
    totalVolume = totalVolume.plus(safeBig(row.tradingVolume))
    totalProfit = totalProfit.plus(safeBig(row.profit))
    totalFees = totalFees.plus(safeBig(row.handlingFees))
    totalSwap = totalSwap.plus(safeBig(row.interestFees))
  }

  let winTrades = 0
  let lossTrades = 0
  let grossWinProfit = new Big(0)
  let grossLossAbs = new Big(0)

  for (const acc of accountRanks) {
    const p = safeBig(acc.profit)
    if (acc.winCount !== undefined || acc.lossCount !== undefined) {
      winTrades += acc.winCount || 0
      lossTrades += acc.lossCount || 0
    } else if (p.gt(0)) {
      winTrades += acc.tradeCount || 1
    } else if (p.lt(0)) {
      lossTrades += acc.tradeCount || 1
    }

    if (acc.grossWin !== undefined && acc.grossLoss !== undefined) {
      grossWinProfit = grossWinProfit.plus(acc.grossWin)
      grossLossAbs = grossLossAbs.plus(acc.grossLoss)
    } else if (p.gt(0)) {
      grossWinProfit = grossWinProfit.plus(p)
    } else if (p.lt(0)) {
      grossLossAbs = grossLossAbs.plus(p.abs())
    }
  }

  const judged = winTrades + lossTrades
  const winRatePct = judged > 0 ? new Big(winTrades).times(100).div(judged).toFixed(2) : '0.00'
  const avgWin = winTrades > 0 ? grossWinProfit.div(winTrades) : new Big(0)
  const avgLoss = lossTrades > 0 ? grossLossAbs.div(lossTrades) : new Big(0)
  const payoffRatio = avgLoss.gt(0) ? avgWin.div(avgLoss).toFixed(2) : avgWin.gt(0) ? '∞' : '0.00'

  const netPnl = totalProfit.plus(totalFees).plus(totalSwap)
  const avgTradesPerDay = trends.length > 0 ? new Big(totalTrades).div(trends.length).toFixed(2) : '0.00'

  return {
    totalTrades,
    winTrades,
    lossTrades,
    winRatePct,
    payoffRatio,
    totalVolume: totalVolume.toFixed(2),
    totalProfit: totalProfit.toFixed(2),
    totalFees: totalFees.toFixed(2),
    totalSwap: totalSwap.toFixed(2),
    netPnl: netPnl.toFixed(2),
    avgTradesPerDay
  }
}

export function bucketTrendsByGranularity(rows: readonly DailyTradeTrendRow[], granularity: TradeGranularity): DailyTradeTrendRow[] {
  if (granularity === 'DAY') return [...rows]

  const map = new Map<
    string,
    {
      tradeCount: number
      tradingVolume: Big
      profit: Big
      handlingFees: Big
      interestFees: Big
      netDeposit: Big
      netEquity: Big
      totalPnl: Big
    }
  >()

  for (const row of rows) {
    const raw = (row.date || '').slice(0, 10)
    const d = new Date(`${raw}T00:00:00Z`)
    let bucketKey = raw
    if (!Number.isNaN(d.getTime())) {
      const y = d.getUTCFullYear()
      const m = d.getUTCMonth() + 1
      if (granularity === 'MONTH') {
        bucketKey = `${y}-${String(m).padStart(2, '0')}`
      } else if (granularity === 'QUARTER') {
        const q = Math.floor((m - 1) / 3) + 1
        bucketKey = `${y}-Q${q}`
      } else if (granularity === 'WEEK') {
        // Sunday-Saturday week per 数据统计说明
        const sun = new Date(d)
        sun.setUTCDate(d.getUTCDate() - d.getUTCDay())
        bucketKey = `W:${sun.toISOString().slice(0, 10)}`
      }
    }

    const acc = map.get(bucketKey) || {
      tradeCount: 0,
      tradingVolume: new Big(0),
      profit: new Big(0),
      handlingFees: new Big(0),
      interestFees: new Big(0),
      netDeposit: new Big(0),
      netEquity: new Big(0),
      totalPnl: new Big(0)
    }

    acc.tradeCount += row.tradeCount
    acc.tradingVolume = acc.tradingVolume.plus(safeBig(row.tradingVolume))
    acc.profit = acc.profit.plus(safeBig(row.profit))
    acc.handlingFees = acc.handlingFees.plus(safeBig(row.handlingFees))
    acc.interestFees = acc.interestFees.plus(safeBig(row.interestFees))
    acc.netDeposit = acc.netDeposit.plus(safeBig(row.netDeposit))
    acc.netEquity = safeBig(row.netEquity)
    acc.totalPnl = acc.totalPnl.plus(safeBig(row.totalPnl))
    map.set(bucketKey, acc)
  }

  return Array.from(map.entries()).map(([date, acc]) => ({
    date,
    tradeCount: acc.tradeCount,
    tradingVolume: acc.tradingVolume.toFixed(2),
    profit: acc.profit.toFixed(2),
    handlingFees: acc.handlingFees.toFixed(2),
    interestFees: acc.interestFees.toFixed(2),
    netDeposit: acc.netDeposit.toFixed(2),
    netEquity: acc.netEquity.toFixed(2),
    totalPnl: acc.totalPnl.toFixed(2)
  }))
}
