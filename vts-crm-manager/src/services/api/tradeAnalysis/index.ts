import { request } from '@/utils/request'

import type {
  AccountRankRecord,
  DailyTradeTrendRow,
  PlatformProfitSummary,
  PositionOrderRecord,
  SymbolTradeStatRow,
  TradeAnalysisQueryParams
} from './types'

export type * from './types'

interface RawRecord {
  [key: string]: unknown
}

function toStr(value: unknown, fallback = '0'): string {
  if (value === undefined || value === null || value === '') return fallback
  return String(value)
}

function toNum(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

export async function getPlatformProfitOverview(params?: TradeAnalysisQueryParams) {
  return request<API.Response<PlatformProfitSummary>>('/api/trade-operation/operationApi/profit/count/platformProfit', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function getSymbolProfitMap(params?: TradeAnalysisQueryParams) {
  return request<API.Response<Record<string, string | number>>>('/api/trade-operation/operationApi/profit/count/symbolProfitMap', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function getTradeStatisticsTrend(params?: TradeAnalysisQueryParams & { type?: 10 | 20 }) {
  const res = await request<API.Response<API.PageResult<RawRecord>>>('/api/trade-operation/operationApi/trading/statisticsDay', {
    method: 'GET',
    params: {
      current: 1,
      size: 180,
      type: 10,
      ...params
    },
    skipErrorHandler: true
  })

  const records = res?.data?.records || []
  const normalized: DailyTradeTrendRow[] = records.map((item) => ({
    date: toStr(item.createTime || item.startDate || item.date || item.endDate, ''),
    tradeCount: toNum(item.tradeCount ?? item.orderCount),
    tradingVolume: toStr(item.tradingVolume ?? item.volume),
    profit: toStr(item.profit ?? item.closeProfit),
    handlingFees: toStr(item.handlingFees),
    interestFees: toStr(item.interestFees),
    netDeposit: toStr(item.netDeposit ?? item.depositAmount),
    netEquity: toStr(item.netEquity ?? item.equity),
    totalPnl: toStr(item.totalProfit ?? item.profit)
  }))

  return {
    ...res,
    data: normalized
  }
}

export async function getTradeSymbolStats(params?: TradeAnalysisQueryParams) {
  const res = await request<API.Response<RawRecord[]>>('/api/trade-operation/operationApi/trading/symbol', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })

  const list = Array.isArray(res?.data) ? res.data : []
  const normalized: SymbolTradeStatRow[] = list.map((item) => ({
    symbol: toStr(item.symbol, ''),
    personCount: toNum(item.personCount),
    tradeCount: toNum(item.tradeCount),
    tradingVolume: toStr(item.tradingVolume),
    profit: toStr(item.profit),
    imgUrl: item.imgUrl ? String(item.imgUrl) : undefined
  }))

  return {
    ...res,
    data: normalized
  }
}

export async function getTopProfitSymbols(params?: TradeAnalysisQueryParams) {
  const res = await request<API.Response<RawRecord[]>>('/api/trade-operation/operationApi/trading/profit', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
  const list = Array.isArray(res?.data) ? res.data : []
  return {
    ...res,
    data: list.map(
      (item): SymbolTradeStatRow => ({
        symbol: toStr(item.symbol, ''),
        personCount: toNum(item.personCount),
        tradeCount: toNum(item.tradeCount),
        tradingVolume: toStr(item.tradingVolume),
        profit: toStr(item.profit)
      })
    )
  }
}

export async function getTopLossSymbols(params?: TradeAnalysisQueryParams) {
  const res = await request<API.Response<RawRecord[]>>('/api/trade-operation/operationApi/trading/loss', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
  const list = Array.isArray(res?.data) ? res.data : []
  return {
    ...res,
    data: list.map(
      (item): SymbolTradeStatRow => ({
        symbol: toStr(item.symbol, ''),
        personCount: toNum(item.personCount),
        tradeCount: toNum(item.tradeCount),
        tradingVolume: toStr(item.tradingVolume),
        profit: toStr(item.profit)
      })
    )
  }
}

export async function getTradingAccountRank(params?: TradeAnalysisQueryParams) {
  const res = await request<API.Response<API.PageResult<RawRecord>>>('/api/trade-operation/operationApi/trading/user', {
    method: 'GET',
    params: {
      current: 1,
      size: 50,
      ...params
    },
    skipErrorHandler: true
  })
  const records = res?.data?.records || []
  const normalized: AccountRankRecord[] = records.map((item) => ({
    accountId: toStr(item.tradeAccountId ?? item.accountId ?? item.id, ''),
    accountGroupCode: item.accountGroupCode ? String(item.accountGroupCode) : undefined,
    tradeCount: toNum(item.tradeCount ?? item.orderCount),
    winCount: item.winCount !== undefined ? toNum(item.winCount) : undefined,
    lossCount: item.lossCount !== undefined ? toNum(item.lossCount) : undefined,
    tradingVolume: toStr(item.tradingVolume ?? item.volume),
    profit: toStr(item.profit ?? item.totalProfit),
    handlingFees: item.handlingFees !== undefined ? toStr(item.handlingFees) : undefined,
    interestFees: item.interestFees !== undefined ? toStr(item.interestFees) : undefined
  }))
  return {
    ...res,
    data: {
      records: normalized,
      total: toNum(res?.data?.total, normalized.length)
    }
  }
}

export async function getOpenPositionsSnapshot(params?: TradeAnalysisQueryParams) {
  const res = await request<API.Response<API.PageResult<RawRecord>>>('/api/trade-core/coreApi/orders/bgaOrderPage', {
    method: 'GET',
    params: {
      current: 1,
      size: 200,
      ...params
    },
    skipErrorHandler: true
  })
  const records = res?.data?.records || []
  const normalized: PositionOrderRecord[] = records.map((item) => {
    const rawSide = String(item.buySell ?? item.direction ?? 'BUY').toUpperCase()
    const buySell: 'BUY' | 'SELL' = rawSide.includes('SELL') || rawSide === '2' ? 'SELL' : 'BUY'
    return {
      id: toStr(item.id, ''),
      accountId: toStr(item.tradeAccountId ?? item.accountId, ''),
      accountGroupId: item.accountGroupId !== undefined ? String(item.accountGroupId) : undefined,
      accountGroupCode: item.accountGroupCode ? String(item.accountGroupCode) : undefined,
      symbol: toStr(item.symbol, ''),
      buySell,
      volume: toStr(item.orderVolume ?? item.volume),
      openPrice: toStr(item.startPrice ?? item.openPrice),
      currentPrice: item.currentQuote !== undefined ? toStr(item.currentQuote) : undefined,
      profit: toStr(item.profit),
      handlingFees: item.handlingFees !== undefined ? toStr(item.handlingFees) : undefined,
      interestFees: item.interestFees !== undefined ? toStr(item.interestFees) : undefined,
      contractSize: item.contractSize !== undefined ? toStr(item.contractSize) : '100000',
      baseCurrency: item.baseCurrency ? String(item.baseCurrency) : undefined,
      usdRate: item.usdRate !== undefined ? toStr(item.usdRate) : '1'
    }
  })

  return {
    ...res,
    data: {
      records: normalized,
      total: toNum(res?.data?.total, normalized.length)
    }
  }
}

export async function getPendingOrdersCount(params?: TradeAnalysisQueryParams) {
  const res = await request<API.Response<API.PageResult<RawRecord>>>('/api/trade-core/coreApi/orders/orderPage', {
    method: 'GET',
    params: {
      current: 1,
      size: 1,
      ...params
    },
    skipErrorHandler: true
  })
  return {
    ...res,
    total: toNum(res?.data?.total, 0)
  }
}

export async function getHistoryDealsCount(params?: TradeAnalysisQueryParams) {
  const res = await request<API.Response<API.PageResult<RawRecord>>>('/api/trade-core/coreApi/orders/tradeRecordsPage', {
    method: 'GET',
    params: {
      current: 1,
      size: 1,
      ...params
    },
    skipErrorHandler: true
  })
  return {
    ...res,
    total: toNum(res?.data?.total, 0)
  }
}
