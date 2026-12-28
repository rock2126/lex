import Big from 'big.js'

import type {
  GatewayAlertRuleConfig,
  GatewayHistoryOrderType,
  GatewayHistoryRecord,
  GatewayOrderType,
  GatewayPositionOrderRecord,
  GatewayRecord,
  GatewaySymbolBrowseItem,
  GatewaySymbolMapping,
  GatewayType,
  LpReportRecord,
  PositionCalcMode,
  VisibleCreateGatewayType
} from '@/services/api/tradeEngine'

export const VISIBLE_CREATE_GATEWAY_TYPES: readonly VisibleCreateGatewayType[] = ['TRADE', 'QUOTE', 'TRADE_QUOTE']

export const HIDDEN_CREATE_GATEWAY_TYPES: readonly GatewayType[] = ['SPLIT', 'DIVIDEND', 'SWAP']

export const GATEWAY_ORDER_TYPES: readonly GatewayOrderType[] = ['MARKET', 'LIMIT', 'STOP']

export const DEFAULT_ALERT_CONFIG: GatewayAlertRuleConfig = {
  monitorTimeout: true,
  monitorRejectRate: true,
  windowType: 'MINUTES',
  windowSize: 5,
  minSuccessRatePercent: '90'
}

export function isCreateGatewayTypeVisible(type: GatewayType): type is VisibleCreateGatewayType {
  return type === 'TRADE' || type === 'QUOTE' || type === 'TRADE_QUOTE'
}

export function supportsTradeOrders(type: GatewayType): boolean {
  return type === 'TRADE' || type === 'TRADE_QUOTE'
}

export function supportsSymbolSyncActions(type: GatewayType): boolean {
  // V2.1.0: hide sync actions on Trade-only gateways
  return type === 'QUOTE' || type === 'TRADE_QUOTE'
}

export interface OrderTypeResolutionResult {
  allowed: boolean
  effectiveOrderType?: GatewayOrderType
  rejectReason?: string
}

/**
 * V1.0.0 优先处理 #5:
 * 1) Gateway supports requested type -> forward directly
 * 2) Gateway doesn't support Limit/Stop but supports Market -> degrade to Market
 * 3) Gateway supports neither requested type nor Market -> reject with "不支持的订单类型"
 */
export function resolveGatewayOrderType(
  requestedType: GatewayOrderType,
  supportedTypes: readonly GatewayOrderType[]
): OrderTypeResolutionResult {
  if (supportedTypes.includes(requestedType)) {
    return { allowed: true, effectiveOrderType: requestedType }
  }
  if ((requestedType === 'LIMIT' || requestedType === 'STOP') && supportedTypes.includes('MARKET')) {
    return { allowed: true, effectiveOrderType: 'MARKET' }
  }
  return { allowed: false, rejectReason: '不支持的订单类型' }
}

export function reorderGatewayList(list: readonly GatewayRecord[], index: number, direction: 'up' | 'down'): GatewayRecord[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || index >= list.length || targetIndex < 0 || targetIndex >= list.length) {
    return [...list]
  }
  const copy = [...list]
  const current = copy[index]
  copy[index] = copy[targetIndex]
  copy[targetIndex] = current
  return copy.map((item, idx) => ({ ...item, priority: idx + 1 }))
}

export function applySymbolMapping(sourceSymbol: string, mappings: readonly GatewaySymbolMapping[]): string {
  const trimmed = sourceSymbol.trim()
  for (const m of mappings) {
    if (!m.enabled) continue
    const fullSource = `${m.sourceSymbol}${m.sourceSuffix || ''}`
    if (fullSource.toLowerCase() === trimmed.toLowerCase() || m.sourceSymbol.toLowerCase() === trimmed.toLowerCase()) {
      return `${m.targetSymbol}${m.targetSuffix || ''}`
    }
  }
  return trimmed
}

export function buildBrowseSymbolItems(
  upstreamSymbols: readonly string[],
  mappings: readonly GatewaySymbolMapping[],
  previousSymbols: readonly string[] = []
): GatewaySymbolBrowseItem[] {
  const prevSet = new Set(previousSymbols.map((s) => s.trim().toUpperCase()))
  const currSet = new Set(upstreamSymbols.map((s) => s.trim().toUpperCase()))
  const items: GatewaySymbolBrowseItem[] = []

  for (const raw of upstreamSymbols) {
    const code = raw.trim()
    if (!code) continue
    const upper = code.toUpperCase()
    const mapped = applySymbolMapping(code, mappings)
    const diffStatus = prevSet.size > 0 && !prevSet.has(upper) ? 'NEW' : 'UNCHANGED'
    const category = inferSymbolCategory(code)
    items.push({
      sourceSymbol: code,
      mappedSymbol: mapped,
      category,
      diffStatus,
      digits: inferSymbolDigits(code),
      contractSize: inferDefaultContractSize(category),
      marginCurrency: code.slice(0, 3) || 'USD',
      profitCurrency: code.length >= 6 ? code.slice(3, 6) : 'USD',
      minLot: '0.01',
      maxLot: '100.00',
      lotStep: '0.01',
      tradingHoursSummary: 'Mon-Fri 00:00-24:00'
    })
  }

  for (const old of previousSymbols) {
    const code = old.trim()
    if (!code || currSet.has(code.toUpperCase())) continue
    const category = inferSymbolCategory(code)
    items.push({
      sourceSymbol: code,
      mappedSymbol: applySymbolMapping(code, mappings),
      category,
      diffStatus: 'REMOVED',
      digits: inferSymbolDigits(code),
      contractSize: inferDefaultContractSize(category),
      marginCurrency: code.slice(0, 3) || 'USD',
      profitCurrency: code.length >= 6 ? code.slice(3, 6) : 'USD',
      minLot: '0.01',
      maxLot: '100.00',
      lotStep: '0.01',
      tradingHoursSummary: 'Mon-Fri 00:00-24:00'
    })
  }

  return items
}

function inferSymbolCategory(code: string): string {
  const upper = code.toUpperCase()
  if (upper.startsWith('XAU') || upper.startsWith('XAG')) return 'Metals'
  if (upper.startsWith('BTC') || upper.startsWith('ETH') || upper.startsWith('SOL')) return 'Cryptos'
  if (upper.includes('WTI') || upper.includes('BRENT') || upper.includes('OIL')) return 'Energy'
  if (upper.includes('US500') || upper.includes('NAS100') || upper.includes('US30')) return 'Indices'
  return 'Forex'
}

function inferSymbolDigits(code: string): number {
  const upper = code.toUpperCase()
  if (upper.includes('JPY') || upper.startsWith('XAU') || upper.startsWith('BTC')) return 2
  return 5
}

function inferDefaultContractSize(category: string): string {
  if (category === 'Forex') return '100000'
  if (category === 'Metals') return '100'
  if (category === 'Energy') return '1000'
  return '1'
}

// ============================================================
// V2.1.0 持仓数据 — big.js Precision Calculations
// ============================================================

function toBig(value: string | number | undefined | null, fallback = '0'): Big {
  if (value === undefined || value === null) return new Big(fallback)
  const str = String(value).trim()
  if (!str) return new Big(fallback)
  try {
    return new Big(str)
  } catch {
    return new Big(fallback)
  }
}

/**
 * V2.1.0 持仓数据 USD value formulas:
 * 1. FOREX / FOREX_NO_LEVERAGE: Lots * ContractSize * Rate
 * 2. CFD / CFD_INDEX / CFD_LEVERAGE: Lots * ContractSize * MarketPrice * Rate
 * 3. FUTURES: Lots * MarketPrice * TickPrice / TickSize * Rate
 * Signed lots: buy positive, sell negative -> USD value preserves sign.
 */
export function calculateSignedUsdValue(params: {
  signedLots: string
  calcMode: PositionCalcMode
  contractSize: string
  marketPrice: string
  usdRate: string
  tickPrice?: string
  tickSize?: string
}): Big {
  const lots = toBig(params.signedLots)
  const rate = toBig(params.usdRate, '1')

  if (params.calcMode === 'FOREX' || params.calcMode === 'FOREX_NO_LEVERAGE') {
    const contractSize = toBig(params.contractSize, '100000')
    return lots.times(contractSize).times(rate)
  }

  if (params.calcMode === 'FUTURES') {
    const price = toBig(params.marketPrice)
    const tickPrice = toBig(params.tickPrice, '1')
    const tickSize = toBig(params.tickSize, '1')
    if (tickSize.eq(0)) return new Big(0)
    return lots.times(price).times(tickPrice).div(tickSize).times(rate)
  }

  // CFD / CFD_INDEX / CFD_LEVERAGE
  const contractSize = toBig(params.contractSize, '1')
  const price = toBig(params.marketPrice)
  return lots.times(contractSize).times(price).times(rate)
}

export interface FilledPositionSummaryRow {
  symbol: string
  digits: number
  buyLots: string
  buyAvgPrice: string
  sellLots: string
  sellAvgPrice: string
  totalLots: string
  netLots: string
  netAvgPrice: string
  buyCount: number
  sellCount: number
  totalCount: number
  buyUsd: string
  sellUsd: string
  netUsd: string
  totalUsd: string
}

export interface FilledPositionTotals {
  buyLots: string
  sellLots: string
  totalLots: string
  netLots: string
  buyCount: number
  sellCount: number
  totalCount: number
  buyUsd: string
  sellUsd: string
  netUsd: string
  totalUsd: string
}

export interface FilledPositionAggregation {
  rows: FilledPositionSummaryRow[]
  totals: FilledPositionTotals
}

export interface UnfilledPositionSummaryRow {
  symbol: string
  buyLots: string
  sellLots: string
  buylimitLots: string
  selllimitLots: string
  buystopLots: string
  sellstopLots: string
  buyCount: number
  sellCount: number
  buylimitCount: number
  selllimitCount: number
  buystopCount: number
  sellstopCount: number
  buyUsd: string
  sellUsd: string
  buylimitUsd: string
  selllimitUsd: string
  buystopUsd: string
  sellstopUsd: string
}

export interface UnfilledPositionTotals {
  buyLots: string
  sellLots: string
  buylimitLots: string
  selllimitLots: string
  buystopLots: string
  sellstopLots: string
  buyCount: number
  sellCount: number
  buylimitCount: number
  selllimitCount: number
  buystopCount: number
  sellstopCount: number
  buyUsd: string
  sellUsd: string
  buylimitUsd: string
  selllimitUsd: string
  buystopUsd: string
  sellstopUsd: string
}

export interface UnfilledPositionAggregation {
  rows: UnfilledPositionSummaryRow[]
  totals: UnfilledPositionTotals
}

export function aggregateFilledPositions(orders: readonly GatewayPositionOrderRecord[]): FilledPositionAggregation {
  interface Bucket {
    symbol: string
    digits: number
    buyLots: Big
    buyPriceVolume: Big
    sellLotsAbs: Big
    sellPriceVolume: Big
    buyCount: number
    sellCount: number
    buyUsd: Big
    sellUsdSigned: Big
  }

  const buckets = new Map<string, Bucket>()

  for (const order of orders) {
    if (order.status !== 'FILLED') continue
    const absLots = toBig(order.lots).abs()
    if (absLots.eq(0)) continue
    const price = toBig(order.price)
    const key = order.symbol.trim()
    if (!key) continue

    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        symbol: key,
        digits: Number.isInteger(order.digits) && order.digits >= 0 ? order.digits : 2,
        buyLots: new Big(0),
        buyPriceVolume: new Big(0),
        sellLotsAbs: new Big(0),
        sellPriceVolume: new Big(0),
        buyCount: 0,
        sellCount: 0,
        buyUsd: new Big(0),
        sellUsdSigned: new Big(0)
      }
      buckets.set(key, bucket)
    }

    const signedLots = order.side === 'BUY' ? absLots : absLots.neg()
    const signedUsd = calculateSignedUsdValue({
      signedLots: signedLots.toString(),
      calcMode: order.calcMode,
      contractSize: order.contractSize,
      marketPrice: order.price,
      usdRate: order.usdRate,
      tickPrice: order.tickPrice,
      tickSize: order.tickSize
    })

    if (order.side === 'BUY') {
      bucket.buyLots = bucket.buyLots.plus(absLots)
      bucket.buyPriceVolume = bucket.buyPriceVolume.plus(price.times(absLots))
      bucket.buyCount += 1
      bucket.buyUsd = bucket.buyUsd.plus(signedUsd)
    } else {
      bucket.sellLotsAbs = bucket.sellLotsAbs.plus(absLots)
      bucket.sellPriceVolume = bucket.sellPriceVolume.plus(price.times(absLots))
      bucket.sellCount += 1
      bucket.sellUsdSigned = bucket.sellUsdSigned.plus(signedUsd)
    }
  }

  let sumBuyLots = new Big(0)
  let sumSellLotsSigned = new Big(0)
  let sumTotalLots = new Big(0)
  let sumNetLots = new Big(0)
  let sumBuyCount = 0
  let sumSellCount = 0
  let sumTotalCount = 0
  let sumBuyUsd = new Big(0)
  let sumSellUsdSigned = new Big(0)
  let sumNetUsd = new Big(0)
  let sumTotalUsd = new Big(0)

  const rows: FilledPositionSummaryRow[] = []

  for (const b of buckets.values()) {
    const sellLotsSigned = b.sellLotsAbs.neg()
    const totalLots = b.buyLots.plus(b.sellLotsAbs)
    const netLots = b.buyLots.plus(sellLotsSigned)
    const totalCount = b.buyCount + b.sellCount

    const buyAvg = b.buyLots.gt(0)
      ? b.buyPriceVolume.div(b.buyLots).round(b.digits).toFixed(b.digits)
      : '0'.padEnd(b.digits > 0 ? b.digits + 2 : 1, '0')
    const sellAvg = b.sellLotsAbs.gt(0)
      ? b.sellPriceVolume.div(b.sellLotsAbs).round(b.digits).toFixed(b.digits)
      : '0'.padEnd(b.digits > 0 ? b.digits + 2 : 1, '0')

    // Weighted avg of net lots: |(buyPriceVol - sellPriceVol) / (buyLots - sellLotsAbs)|
    let netAvg = '0'
    if (!netLots.eq(0)) {
      const netNumerator = b.buyPriceVolume.minus(b.sellPriceVolume)
      netAvg = netNumerator.div(netLots).abs().round(b.digits).toFixed(b.digits)
    } else {
      netAvg = Number(0).toFixed(b.digits)
    }

    const netUsd = b.buyUsd.plus(b.sellUsdSigned)
    const totalUsd = b.buyUsd.abs().plus(b.sellUsdSigned.abs())

    sumBuyLots = sumBuyLots.plus(b.buyLots)
    sumSellLotsSigned = sumSellLotsSigned.plus(sellLotsSigned)
    sumTotalLots = sumTotalLots.plus(totalLots)
    sumNetLots = sumNetLots.plus(netLots)
    sumBuyCount += b.buyCount
    sumSellCount += b.sellCount
    sumTotalCount += totalCount
    sumBuyUsd = sumBuyUsd.plus(b.buyUsd)
    sumSellUsdSigned = sumSellUsdSigned.plus(b.sellUsdSigned)
    sumNetUsd = sumNetUsd.plus(netUsd)
    sumTotalUsd = sumTotalUsd.plus(totalUsd)

    rows.push({
      symbol: b.symbol,
      digits: b.digits,
      buyLots: b.buyLots.toFixed(2),
      buyAvgPrice: b.buyLots.gt(0) ? buyAvg : '-',
      sellLots: sellLotsSigned.toFixed(2),
      sellAvgPrice: b.sellLotsAbs.gt(0) ? sellAvg : '-',
      totalLots: totalLots.toFixed(2),
      netLots: netLots.toFixed(2),
      netAvgPrice: netLots.eq(0) ? '-' : netAvg,
      buyCount: b.buyCount,
      sellCount: b.sellCount,
      totalCount,
      buyUsd: b.buyUsd.round(2).toFixed(2),
      sellUsd: b.sellUsdSigned.round(2).toFixed(2),
      netUsd: netUsd.round(2).toFixed(2),
      totalUsd: totalUsd.round(2).toFixed(2)
    })
  }

  return {
    rows,
    totals: {
      buyLots: sumBuyLots.toFixed(2),
      sellLots: sumSellLotsSigned.toFixed(2),
      totalLots: sumTotalLots.toFixed(2),
      netLots: sumNetLots.toFixed(2),
      buyCount: sumBuyCount,
      sellCount: sumSellCount,
      totalCount: sumTotalCount,
      buyUsd: sumBuyUsd.round(2).toFixed(2),
      sellUsd: sumSellUsdSigned.round(2).toFixed(2),
      netUsd: sumNetUsd.round(2).toFixed(2),
      totalUsd: sumTotalUsd.round(2).toFixed(2)
    }
  }
}

export function aggregateUnfilledPositions(orders: readonly GatewayPositionOrderRecord[]): UnfilledPositionAggregation {
  type SlotKey = GatewayHistoryOrderType

  interface UnfilledBucket {
    symbol: string
    lots: Record<SlotKey, Big>
    counts: Record<SlotKey, number>
    usd: Record<SlotKey, Big>
  }

  const createEmptyLots = (): Record<SlotKey, Big> => ({
    buy: new Big(0),
    sell: new Big(0),
    buylimit: new Big(0),
    selllimit: new Big(0),
    buystop: new Big(0),
    sellstop: new Big(0)
  })

  const createEmptyCounts = (): Record<SlotKey, number> => ({
    buy: 0,
    sell: 0,
    buylimit: 0,
    selllimit: 0,
    buystop: 0,
    sellstop: 0
  })

  const buckets = new Map<string, UnfilledBucket>()

  for (const order of orders) {
    if (order.status !== 'UNFILLED') continue
    const absLots = toBig(order.lots).abs()
    if (absLots.eq(0)) continue
    const key = order.symbol.trim()
    if (!key) continue

    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        symbol: key,
        lots: createEmptyLots(),
        counts: createEmptyCounts(),
        usd: createEmptyLots()
      }
      buckets.set(key, bucket)
    }

    const slot: SlotKey = order.orderType
    const usdAbs = calculateSignedUsdValue({
      signedLots: absLots.toString(),
      calcMode: order.calcMode,
      contractSize: order.contractSize,
      marketPrice: order.price,
      usdRate: order.usdRate,
      tickPrice: order.tickPrice,
      tickSize: order.tickSize
    }).abs()

    bucket.lots[slot] = bucket.lots[slot].plus(absLots)
    bucket.counts[slot] += 1
    bucket.usd[slot] = bucket.usd[slot].plus(usdAbs)
  }

  const totalLots = createEmptyLots()
  const totalCounts = createEmptyCounts()
  const totalUsd = createEmptyLots()

  const rows: UnfilledPositionSummaryRow[] = []
  const slots: SlotKey[] = ['buy', 'sell', 'buylimit', 'selllimit', 'buystop', 'sellstop']

  for (const b of buckets.values()) {
    for (const s of slots) {
      totalLots[s] = totalLots[s].plus(b.lots[s])
      totalCounts[s] += b.counts[s]
      totalUsd[s] = totalUsd[s].plus(b.usd[s])
    }

    rows.push({
      symbol: b.symbol,
      buyLots: b.lots.buy.toFixed(2),
      sellLots: b.lots.sell.toFixed(2),
      buylimitLots: b.lots.buylimit.toFixed(2),
      selllimitLots: b.lots.selllimit.toFixed(2),
      buystopLots: b.lots.buystop.toFixed(2),
      sellstopLots: b.lots.sellstop.toFixed(2),
      buyCount: b.counts.buy,
      sellCount: b.counts.sell,
      buylimitCount: b.counts.buylimit,
      selllimitCount: b.counts.selllimit,
      buystopCount: b.counts.buystop,
      sellstopCount: b.counts.sellstop,
      buyUsd: b.usd.buy.round(2).toFixed(2),
      sellUsd: b.usd.sell.round(2).toFixed(2),
      buylimitUsd: b.usd.buylimit.round(2).toFixed(2),
      selllimitUsd: b.usd.selllimit.round(2).toFixed(2),
      buystopUsd: b.usd.buystop.round(2).toFixed(2),
      sellstopUsd: b.usd.sellstop.round(2).toFixed(2)
    })
  }

  return {
    rows,
    totals: {
      buyLots: totalLots.buy.toFixed(2),
      sellLots: totalLots.sell.toFixed(2),
      buylimitLots: totalLots.buylimit.toFixed(2),
      selllimitLots: totalLots.selllimit.toFixed(2),
      buystopLots: totalLots.buystop.toFixed(2),
      sellstopLots: totalLots.sellstop.toFixed(2),
      buyCount: totalCounts.buy,
      sellCount: totalCounts.sell,
      buylimitCount: totalCounts.buylimit,
      selllimitCount: totalCounts.selllimit,
      buystopCount: totalCounts.buystop,
      sellstopCount: totalCounts.sellstop,
      buyUsd: totalUsd.buy.round(2).toFixed(2),
      sellUsd: totalUsd.sell.round(2).toFixed(2),
      buylimitUsd: totalUsd.buylimit.round(2).toFixed(2),
      selllimitUsd: totalUsd.selllimit.round(2).toFixed(2),
      buystopUsd: totalUsd.buystop.round(2).toFixed(2),
      sellstopUsd: totalUsd.sellstop.round(2).toFixed(2)
    }
  }
}

export function mapLpReportToPositionOrders(reports: readonly LpReportRecord[]): GatewayPositionOrderRecord[] {
  const mapped: GatewayPositionOrderRecord[] = []
  for (const r of reports) {
    const statusUpper = String(r.lpStatus || '').toUpperCase()
    if (statusUpper.includes('REJECT') || statusUpper.includes('FAIL') || statusUpper.includes('CANCEL')) {
      continue
    }
    const isFilled = statusUpper.includes('FILL') || statusUpper === 'SUCCESS' || statusUpper === 'DONE' || Boolean(r.lpExecPrice)
    const side = r.buySell === 'SELL' ? 'SELL' : 'BUY'
    const orderType = normalizeLpOrderType(r.type, side)
    const category = inferSymbolCategory(r.symbol || '')
    const calcMode: PositionCalcMode = category === 'Forex' ? 'FOREX' : 'CFD'
    mapped.push({
      id: String(r.id),
      gatewayCode: String(r.lpName || 'DEFAULT_LP'),
      gatewayName: String(r.lpName || 'DEFAULT_LP'),
      symbol: String(r.symbol || ''),
      side,
      orderType,
      status: isFilled ? 'FILLED' : 'UNFILLED',
      lots: String(r.orderVolume || '0'),
      price: String(isFilled ? r.lpExecPrice || r.tradePrice || '0' : r.tradePrice || '0'),
      digits: inferSymbolDigits(r.symbol || ''),
      calcMode,
      contractSize: inferDefaultContractSize(category),
      usdRate: '1',
      tradeTime: String(r.createTime || '')
    })
  }
  return mapped
}

function normalizeLpOrderType(rawType: string | undefined, side: 'BUY' | 'SELL'): GatewayHistoryOrderType {
  const lower = String(rawType || '').toLowerCase()
  if (lower.includes('limit')) return side === 'BUY' ? 'buylimit' : 'selllimit'
  if (lower.includes('stop')) return side === 'BUY' ? 'buystop' : 'sellstop'
  return side === 'BUY' ? 'buy' : 'sell'
}

// ============================================================
// V2.1.0 历史记录 — Timeout & Reject-Rate Alert Evaluation
// ============================================================

export interface SymbolSuccessRateMetric {
  symbol: string
  totalRequests: number
  rejectedCount: number
  successRatePercent: string
  breached: boolean
}

export interface GatewayAlertEvaluation {
  hasTimeoutAlert: boolean
  timeoutCount: number
  timeoutOrderIds: string[]
  hasRejectRateAlert: boolean
  breachedSymbols: SymbolSuccessRateMetric[]
  allSymbolMetrics: SymbolSuccessRateMetric[]
}

/**
 * V2.1.0 历史记录预警逻辑：
 * 1) 监控 timeout 订单：只要存在 status === 'timeout' 即触发 timeout 预警
 * 2) 短时间大量单被拒：
 *    - windowType === 'MINUTES'：取最近 X 分钟内的请求（按 nowMs - windowSize*60000 过滤）
 *    - windowType === 'REQUESTS'：每个品种按请求时间倒序取最近 X 个请求
 *    - 交易成功率 = (总请求数 - rejected 数量) / 总请求数 * 100%，低于 minSuccessRatePercent 触发预警
 */
export function evaluateGatewayHistoryAlerts(
  records: readonly GatewayHistoryRecord[],
  config: GatewayAlertRuleConfig,
  nowMs: number = Date.now()
): GatewayAlertEvaluation {
  const timeoutOrders = records.filter((item) => item.status === 'timeout')
  const hasTimeoutAlert = config.monitorTimeout && timeoutOrders.length > 0

  const threshold = toBig(config.minSuccessRatePercent, '90')
  const windowSize = Math.max(1, Math.floor(config.windowSize || 1))

  const bySymbol = new Map<string, GatewayHistoryRecord[]>()
  for (const rec of records) {
    const sym = rec.symbol.trim()
    if (!sym) continue
    const list = bySymbol.get(sym) || []
    list.push(rec)
    bySymbol.set(sym, list)
  }

  const allSymbolMetrics: SymbolSuccessRateMetric[] = []
  const breachedSymbols: SymbolSuccessRateMetric[] = []
  const cutoffMs = nowMs - windowSize * 60 * 1000

  for (const [symbol, list] of bySymbol.entries()) {
    const sorted = [...list].sort((a, b) => Date.parse(b.requestTime) - Date.parse(a.requestTime))
    let scoped: GatewayHistoryRecord[]
    if (config.windowType === 'MINUTES') {
      scoped = sorted.filter((item) => {
        const ts = Date.parse(item.requestTime)
        return Number.isNaN(ts) ? true : ts >= cutoffMs && ts <= nowMs
      })
    } else {
      scoped = sorted.slice(0, windowSize)
    }

    if (scoped.length === 0) continue
    const rejectedCount = scoped.filter((item) => item.status === 'rejected').length
    const successCount = scoped.length - rejectedCount
    const rate = new Big(successCount).times(100).div(scoped.length).round(2)
    const breached = config.monitorRejectRate && rate.lt(threshold)

    const metric: SymbolSuccessRateMetric = {
      symbol,
      totalRequests: scoped.length,
      rejectedCount,
      successRatePercent: rate.toFixed(2),
      breached
    }
    allSymbolMetrics.push(metric)
    if (breached) {
      breachedSymbols.push(metric)
    }
  }

  return {
    hasTimeoutAlert,
    timeoutCount: timeoutOrders.length,
    timeoutOrderIds: timeoutOrders.map((item) => item.orderId),
    hasRejectRateAlert: breachedSymbols.length > 0,
    breachedSymbols,
    allSymbolMetrics
  }
}
