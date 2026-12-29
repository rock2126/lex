import Big from 'big.js'

import { collectCsvRows } from '@/utils/filteredCsv'
import { request } from '@/utils/request'

import { type Deal, summarizeDeals } from './history'
import { getPendingOrdersPage } from './pending'
import type { DailyTradeTrendRow, PositionOrderRecord, TradeAnalysisQueryParams } from './types'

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

export async function getAccountCount(params: TradeAnalysisQueryParams) {
  return request<API.Response<API.PageResult<RawRecord>>>('/api/trade-core/coreApi/account/list', {
    method: 'GET',
    params: { current: 1, size: 1, accountGroupId: params.accountGroupId, isSimulate: params.isSimulate },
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
      ...params,
      startTime: params?.startTime?.slice(0, 10),
      endTime: params?.endTime?.slice(0, 10)
    },
    skipErrorHandler: true
  })

  const records = res?.data?.records || []
  const normalized: DailyTradeTrendRow[] = records.map((item) => ({
    date: toStr(item.showDateStr || item.statDate || item.createTime || item.startDate || item.date || item.endDate, ''),
    tradeCount: toNum(item.tradeCount ?? item.orderCount),
    tradingVolume: toStr(item.tradingVolume ?? item.volume),
    profit: toStr(item.profit ?? item.closeProfit),
    handlingFees: toStr(item.handlingFees),
    interestFees: toStr(item.interestFees),
    netDeposit: new Big(toStr(item.totalAmount ?? item.netDeposit ?? item.depositAmount)).minus(toStr(item.totalWithdraw)).toFixed(),
    netEquity: toStr(item.netValue ?? item.netEquity ?? item.equity),
    totalPnl: toStr(item.totalProfit ?? item.profit)
  }))

  return {
    ...res,
    data: normalized
  }
}

async function allRows<T extends { id: string }>(endpoint: string, params: TradeAnalysisQueryParams & { status?: string }) {
  const seen = new Set<string>()
  return collectCsvRows<T>(
    ({ current, pageSize }) =>
      request<API.Response<API.PageResult<T>>>('/api/trade-core/coreApi/orders/' + endpoint, {
        method: 'GET',
        params: { ...params, current, size: pageSize },
        skipErrorHandler: true
      }),
    (rows) => {
      for (const row of rows) {
        const id = String(row.id ?? '')
        if (!id || seen.has(id)) throw new Error('Inconsistent trade snapshot')
        seen.add(id)
      }
      return rows
    }
  )
}

export async function getDealSummary(params: TradeAnalysisQueryParams) {
  return summarizeDeals(await allRows<Deal>('tradeRecordsPage', params))
}

export async function getOpenPositionsSnapshot(params?: TradeAnalysisQueryParams) {
  const records = await allRows<RawRecord & { id: string }>('bgaOrderPage', {
    accountGroupId: params?.accountGroupId,
    ...(params?.isSimulate === undefined ? {} : { isSimulate: params.isSimulate }),
    status: 'BAG'
  })
  if (records.some((r) => r.status !== 'BAG')) throw new Error('Unexpected position status')
  const normalized: PositionOrderRecord[] = records.map((item) => {
    const rawSide = String(item.buySell ?? item.direction ?? 'BUY').toUpperCase()
    const buySell: 'BUY' | 'SELL' = rawSide.includes('SELL') || rawSide === '2' ? 'SELL' : 'BUY'
    return {
      id: toStr(item.id, ''),
      accountId: toStr(item.tradeAccountId ?? item.accountId, ''),
      accountGroupId: item.accountGroupId !== undefined ? String(item.accountGroupId) : undefined,
      accountGroupCode: toStr(item.groupCode ?? item.accountGroupCode, ''),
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
    success: true,
    data: {
      records: normalized,
      total: normalized.length
    }
  }
}

export async function getPendingOrdersCount(params?: TradeAnalysisQueryParams) {
  const res = await getPendingOrdersPage({ ...params, current: 1, size: 1 })
  return {
    ...res,
    total: toNum(res?.data?.total, 0)
  }
}
