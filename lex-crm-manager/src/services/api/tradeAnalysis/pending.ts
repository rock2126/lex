import Big from 'big.js'

import { request } from '@/utils/request'

import type { TradeAnalysisQueryParams } from './types'

const pendingTypes = {
  LIMIT_BUY_ORDER: { side: 'BUY', kind: 'limit', label: 'Buy Limit' },
  LIMIT_SELL_ORDER: { side: 'SELL', kind: 'limit', label: 'Sell Limit' },
  STOP_LOSS_MARKET_BUY_ORDER: { side: 'BUY', kind: 'stop', label: 'Buy Stop' },
  STOP_LOSS_MARKET_SELL_ORDER: { side: 'SELL', kind: 'stop', label: 'Sell Stop' },
  STOP_LOSS_LIMIT_BUY_ORDER: { side: 'BUY', kind: 'stop', label: 'Buy Stop Limit' },
  STOP_LOSS_LIMIT_SELL_ORDER: { side: 'SELL', kind: 'stop', label: 'Sell Stop Limit' }
} as const satisfies Partial<Record<API.OrderType, { side: API.TradeBuySell; kind: 'limit' | 'stop'; label: string }>>

type PendingType = keyof typeof pendingTypes
type RawOrder = Record<string, unknown>

export type PendingOrder = (typeof pendingTypes)[PendingType] & {
  id: string
  symbol: string
  price: string
  remaining: string
  filled: string
  createTime: string
  expirationTime: string
}

function isPendingType(type: unknown): type is PendingType {
  return typeof type === 'string' && Object.prototype.hasOwnProperty.call(pendingTypes, type)
}

function decimal(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return
  const text = String(value)
  if (/^\d+(\.\d+)?$/.test(text)) return new Big(text)
}

function parseOrder(row: RawOrder, id: string): PendingOrder | undefined {
  const { status, type, symbol, buySell } = row
  if (status !== 'ENTRUST' || !isPendingType(type) || typeof symbol !== 'string' || !symbol.trim()) return
  if (buySell !== pendingTypes[type].side) return
  const price = decimal(row.limitPrice)
  const volume = decimal(row.orderVolume)
  const filled = decimal(row.tradingVolume ?? '0')
  if (!price?.gt(0) || !volume || !filled || volume.lte(filled)) return
  return {
    ...pendingTypes[type],
    id,
    symbol: symbol.trim(),
    price: price.toFixed(),
    remaining: volume.minus(filled).toFixed(),
    filled: filled.toFixed(),
    createTime: typeof row.createTime === 'string' ? row.createTime : '-',
    expirationTime: typeof row.expirationTime === 'string' ? row.expirationTime : '-'
  }
}

export function getPendingOrdersPage(params: TradeAnalysisQueryParams & { isSimulate?: boolean }, signal?: AbortSignal) {
  return request<API.Response<API.PageResult<RawOrder>>>('/api/trade-core/coreApi/orders/orderPage', {
    method: 'GET',
    params: { ...params, status: 'ENTRUST', type: Object.keys(pendingTypes).join(',') },
    skipErrorHandler: true,
    signal
  })
}

export async function getPendingOrdersSnapshot(isSimulate: boolean, signal: AbortSignal) {
  const orders: PendingOrder[] = []
  const ids = new Set<string>()
  let total: number | undefined
  for (let current = 1; ; current++) {
    const { success, data } = await getPendingOrdersPage({ current, size: 200, isSimulate }, signal)
    if (signal.aborted || !success || !Array.isArray(data?.records)) throw new Error('挂单请求失败')
    if (!/^\d+$/.test(String(data.total))) throw new Error('挂单总数无效')
    const count = Number(data.total)
    if (!Number.isSafeInteger(count) || (total !== undefined && count !== total)) throw new Error('挂单总数变化')
    total = count
    for (const row of data.records) {
      const id = String(row?.id ?? '')
      if (!id || (typeof row.id !== 'string' && !Number.isSafeInteger(row.id)) || ids.has(id)) throw new Error('挂单分页异常')
      ids.add(id)
      const order = parseOrder(row, id)
      if (order) orders.push(order)
    }
    if (ids.size === total) return { orders, excluded: total - orders.length }
    if (!data.records.length || ids.size > total) throw new Error('挂单分页不完整')
  }
}
