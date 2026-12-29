import Big from 'big.js'

import { escapeCsvCell } from '../../../utils/filteredCsv'

export type OrderEntityKind = 'position' | 'order' | 'deal'

type DealIdentity = { id?: string | number; bagOrderId?: string | number }

export function dealDetailPath({ bagOrderId, id }: DealIdentity) {
  if (!/^[1-9]\d*$/.test(String(bagOrderId)) || !/^[1-9]\d*$/.test(String(id))) return undefined
  return `/order/close/view/${bagOrderId}?dealId=${id}`
}

export function selectDeal<T extends DealIdentity>(deals: readonly T[], dealId: string | null) {
  return dealId === null ? deals.at(-1) : deals.find((row) => String(row.id) === dealId)
}

export type TradeReasonCode =
  | 'PENDING_ACTIVATE'
  | 'PENDING_EXPIRE'
  | 'TP_ACTIVATE'
  | 'SL_ACTIVATE'
  | 'FORCE_CLOSE_STOP_OUT'
  | 'FORCE_CLOSE_DELIST'
  | 'FORCE_CLOSE_OFFLINE'
  | 'FORCE_CLOSE_CONTEST_END'
  | 'FORCE_CLOSE_SPLIT_ODD_LOT'
  | 'FORCE_CLOSE_SPLIT_PENDING'
  | 'FORCE_CLOSE_ACCOUNT_CLOSE'
  | 'FORCE_CLOSE_ACCOUNT_EXPIRE'
  | 'CLOSE_BY'
  | 'PARTIAL_CLOSE'
  | 'CLIENT'
  | 'MANAGER'
  | 'OTHER'

export type TradeReasonMeta = {
  code: TradeReasonCode
  labelZh: string
  labelEn: string
  category: 'trigger' | 'forced' | 'manual' | 'other'
}

export const TRADE_REASONS: readonly TradeReasonMeta[] = [
  { code: 'PENDING_ACTIVATE', labelZh: '挂单激活', labelEn: 'Pending Activated', category: 'trigger' },
  { code: 'PENDING_EXPIRE', labelZh: '挂单过期', labelEn: 'Pending Expired', category: 'trigger' },
  { code: 'TP_ACTIVATE', labelZh: '到达止盈激活', labelEn: 'Take Profit Activated', category: 'trigger' },
  { code: 'SL_ACTIVATE', labelZh: '到达止损激活', labelEn: 'Stop Loss Activated', category: 'trigger' },
  { code: 'FORCE_CLOSE_STOP_OUT', labelZh: '强制平仓 - 爆仓', labelEn: 'Forced Close - Stop Out', category: 'forced' },
  { code: 'FORCE_CLOSE_DELIST', labelZh: '强制平仓 - 品种退市', labelEn: 'Forced Close - Delisting', category: 'forced' },
  { code: 'FORCE_CLOSE_OFFLINE', labelZh: '强制平仓 - 品种下架', labelEn: 'Forced Close - Symbol Offline', category: 'forced' },
  { code: 'FORCE_CLOSE_CONTEST_END', labelZh: '强制平仓 - 比赛结束', labelEn: 'Forced Close - Contest End', category: 'forced' },
  {
    code: 'FORCE_CLOSE_SPLIT_ODD_LOT',
    labelZh: '强制平仓 - 拆合股（碎股）',
    labelEn: 'Forced Close - Split Odd Lot',
    category: 'forced'
  },
  {
    code: 'FORCE_CLOSE_SPLIT_PENDING',
    labelZh: '强制平仓 - 拆合股（挂单）',
    labelEn: 'Forced Close - Split Pending',
    category: 'forced'
  },
  {
    code: 'FORCE_CLOSE_ACCOUNT_CLOSE',
    labelZh: '强制平仓 - 账户注销',
    labelEn: 'Forced Close - Account Closed',
    category: 'forced'
  },
  {
    code: 'FORCE_CLOSE_ACCOUNT_EXPIRE',
    labelZh: '强制平仓 - 账户过期',
    labelEn: 'Forced Close - Account Expired',
    category: 'forced'
  },
  { code: 'CLOSE_BY', labelZh: 'Close By', labelEn: 'Close By', category: 'manual' },
  { code: 'PARTIAL_CLOSE', labelZh: '部分平仓', labelEn: 'Partial Close', category: 'manual' },
  { code: 'CLIENT', labelZh: 'Client', labelEn: 'Client', category: 'manual' },
  { code: 'MANAGER', labelZh: 'Manager', labelEn: 'Manager', category: 'manual' },
  { code: 'OTHER', labelZh: '其他', labelEn: 'Other', category: 'other' }
] as const

const LEGACY_REASON_MAP: Record<string, TradeReasonCode> = {
  USER: 'CLIENT',
  CLIENT: 'CLIENT',
  MANAGER: 'MANAGER',
  ADMIN: 'MANAGER',
  SYSTEM: 'OTHER',
  STOP_PROFIT: 'TP_ACTIVATE',
  TAKE_PROFIT: 'TP_ACTIVATE',
  STOP_LOSS: 'SL_ACTIVATE',
  MARGIN_CALL: 'FORCE_CLOSE_STOP_OUT',
  STOP_OUT: 'FORCE_CLOSE_STOP_OUT',
  FORCE_CLOSE: 'FORCE_CLOSE_STOP_OUT',
  EXPIRED: 'PENDING_EXPIRE',
  PENDING: 'PENDING_ACTIVATE'
}

export const TRADE_SOURCES: readonly { code: string; labelZh: string; labelEn: string }[] = [
  { code: 'SYSTEM', labelZh: 'System', labelEn: 'System' },
  { code: 'PC', labelZh: 'PC', labelEn: 'PC' },
  { code: 'ANDROID', labelZh: 'APP (Android)', labelEn: 'APP (Android)' },
  { code: 'IOS', labelZh: 'APP (iOS)', labelEn: 'APP (iOS)' },
  { code: 'WEB', labelZh: 'WEB', labelEn: 'WEB' },
  { code: 'H5', labelZh: 'H5', labelEn: 'H5' },
  { code: 'MANAGER_CLIENT', labelZh: 'Manager Client', labelEn: 'Manager Client' },
  { code: 'MANAGER_API', labelZh: 'Manager API', labelEn: 'Manager API' },
  { code: 'COPY_TRADING', labelZh: 'CopyTrading', labelEn: 'CopyTrading' },
  { code: 'GATEWAY_API', labelZh: 'GatewayAPI', labelEn: 'GatewayAPI' },
  { code: 'QUANT_API', labelZh: 'Quant API', labelEn: 'Quant API' }
] as const

export function resolveTradeReasonLabel(rawCode: string | undefined | null, zh = true): string {
  if (!rawCode) return '--'
  const normalized = String(rawCode).trim().toUpperCase()
  const mappedCode = LEGACY_REASON_MAP[normalized] || (normalized as TradeReasonCode)
  const found = TRADE_REASONS.find((item) => item.code === mappedCode)
  if (found) {
    return zh ? found.labelZh : found.labelEn
  }
  return String(rawCode)
}

export function resolveSourceLabel(rawCode: string | undefined | null, zh = true): string {
  if (!rawCode) return '--'
  const normalized = String(rawCode).trim().toUpperCase().replace(/\s+/g, '_')
  const found = TRADE_SOURCES.find((item) => item.code === normalized)
  if (found) {
    return zh ? found.labelZh : found.labelEn
  }
  return String(rawCode)
}

function toBigSafe(value: string | number | null | undefined): Big | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  try {
    return new Big(text)
  } catch {
    return null
  }
}

/**
 * Format a timestamp (epoch ms, numeric string, or ISO/SQL datetime) to YYYY-MM-DD HH:mm:ss.SSS.
 */
export function formatMsTimestamp(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return '--'

  let date: Date | null = null
  if (value instanceof Date) {
    date = value
  } else if (typeof value === 'number' && Number.isFinite(value)) {
    date = new Date(value)
  } else {
    const raw = String(value).trim()
    if (!raw) return '--'
    if (/^\d{10,13}$/.test(raw)) {
      const numeric = Number(raw)
      date = new Date(raw.length === 10 ? numeric * 1000 : numeric)
    } else {
      const normalized = raw.replace(/\//g, '-').replace(' ', 'T')
      const parsed = new Date(normalized)
      if (!Number.isNaN(parsed.getTime())) {
        date = parsed
      } else {
        const match = raw.match(/^(\d{4})[-/](\d{2})[-/](\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:[.:](\d{1,3}))?$/)
        if (match) {
          const ms = (match[7] || '0').padEnd(3, '0')
          return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:${match[6]}.${ms}`
        }
        return raw
      }
    }
  }

  if (!date || Number.isNaN(date.getTime())) return '--'
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const pad3 = (n: number) => String(n).padStart(3, '0')
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(
    date.getMinutes()
  )}:${pad2(date.getSeconds())}.${pad3(date.getMilliseconds())}`
}

export type SortDirection = 'ascend' | 'descend'

function isEmptySortValue(value: unknown): boolean {
  return value === null || value === undefined || String(value).trim() === '' || value === '--'
}

/**
 * Custom null sort per prototype 20250508:
 * - Null/empty values go to the END on descend, and to the START on ascend.
 * - Numeric values are compared numerically via Big.js; strings lexicographically.
 * - Ties break by createTime (opening time).
 */
export function compareWithNullPosition<T extends { createTime?: string | number | null }>(
  a: T,
  b: T,
  getter: (row: T) => string | number | null | undefined,
  direction: SortDirection = 'descend',
  numeric = false
): number {
  const va = getter(a)
  const vb = getter(b)
  const aEmpty = isEmptySortValue(va)
  const bEmpty = isEmptySortValue(vb)

  if (aEmpty && bEmpty) {
    return compareTieBreaker(a.createTime, b.createTime, direction)
  }
  if (aEmpty) {
    return direction === 'ascend' ? -1 : 1
  }
  if (bEmpty) {
    return direction === 'ascend' ? 1 : -1
  }

  let cmp = 0
  if (numeric) {
    const ba = toBigSafe(va)
    const bb = toBigSafe(vb)
    if (ba && bb) {
      cmp = ba.cmp(bb)
    } else {
      cmp = String(va).localeCompare(String(vb))
    }
  } else {
    cmp = String(va).localeCompare(String(vb))
  }

  if (cmp === 0) {
    return compareTieBreaker(a.createTime, b.createTime, direction)
  }
  return direction === 'ascend' ? cmp : -cmp
}

function compareTieBreaker(
  ta: string | number | null | undefined,
  tb: string | number | null | undefined,
  direction: SortDirection
): number {
  const sa = ta ? String(ta) : ''
  const sb = tb ? String(tb) : ''
  const cmp = sa.localeCompare(sb)
  return direction === 'ascend' ? cmp : -cmp
}

/**
 * Total PnL = trading PnL + commission + swap (exact Big.js arithmetic).
 */
export function calculateTotalPnl(
  pnl: string | number | null | undefined,
  commission: string | number | null | undefined,
  swap: string | number | null | undefined,
  precision = 2
): string {
  const bPnl = toBigSafe(pnl) || new Big(0)
  const bComm = toBigSafe(commission) || new Big(0)
  const bSwap = toBigSafe(swap) || new Big(0)
  return bPnl.plus(bComm).plus(bSwap).toFixed(precision, Big.roundHalfUp)
}

export type PnlCalculationType = 'FOREX' | 'CFD' | 'FUTURES' | 'BOND'

export type OrderPnlInput = {
  calculationType: PnlCalculationType
  side: 'BUY' | 'SELL'
  openPrice: string | number
  closePrice: string | number
  lots: string | number
  contractSize?: string | number
  tickPrice?: string | number
  tickSize?: string | number
  faceValue?: string | number
  accruedInterest?: string | number
  conversionRate?: string | number
  conversionMode?: 'multiply' | 'divide'
  profitDecimals?: number
}

/**
 * 4-type PnL calculation using Big.js.
 * Fixes Prototype Conflict #6: FX sell base PnL uses (openPrice - closePrice) * contractSize * lots.
 */
export function calculateOrderPnl(input: OrderPnlInput): string {
  const open = new Big(String(input.openPrice))
  const close = new Big(String(input.closePrice))
  const lots = new Big(String(input.lots))
  const contractSize = new Big(String(input.contractSize ?? 1))
  const decimals = input.profitDecimals ?? 2

  let basePnl: Big

  if (input.calculationType === 'FOREX' || input.calculationType === 'CFD') {
    const priceDiff = input.side === 'BUY' ? close.minus(open) : open.minus(close)
    basePnl = priceDiff.times(contractSize).times(lots)
  } else if (input.calculationType === 'FUTURES') {
    const tickPrice = new Big(String(input.tickPrice ?? 1))
    const tickSize = new Big(String(input.tickSize ?? 1))
    const priceDiff = input.side === 'BUY' ? close.minus(open) : open.minus(close)
    basePnl = priceDiff.times(lots).times(tickPrice).div(tickSize)
  } else {
    const faceValue = new Big(String(input.faceValue ?? 100))
    const accruedInterest = new Big(String(input.accruedInterest ?? 0))
    basePnl = close.div(100).times(faceValue).times(lots).times(contractSize).plus(accruedInterest.times(lots).times(contractSize))
  }

  let depositPnl = basePnl
  if (input.conversionRate !== undefined && input.conversionRate !== null && String(input.conversionRate).trim() !== '') {
    const rate = new Big(String(input.conversionRate))
    if (!rate.eq(0)) {
      depositPnl = input.conversionMode === 'divide' ? basePnl.div(rate) : basePnl.times(rate)
    }
  }

  return depositPnl.toFixed(decimals, Big.roundHalfUp)
}

export function symbolDigits(digits?: number | null) {
  return typeof digits === 'number' && Number.isInteger(digits) && digits >= 0 && digits <= 16 ? digits : undefined
}

/**
 * Slippage in points per prototype:
 * - Buy:  (requestPrice - fillPrice) / 10^(-digits)
 * - Sell: (fillPrice - requestPrice) / 10^(-digits)
 */
export function calculateSlippagePoints(
  side: 'BUY' | 'SELL' | string | undefined,
  requestPrice: string | number | null | undefined,
  fillPrice: string | number | null | undefined,
  symbolDecimals?: number | null
): string | null {
  const digits = symbolDigits(symbolDecimals)
  const req = toBigSafe(requestPrice)
  const fill = toBigSafe(fillPrice)
  if (digits === undefined || !req?.gt(0) || !fill?.gt(0)) return null

  const normalizedSide = side?.toUpperCase()
  if (normalizedSide !== 'BUY' && normalizedSide !== 'SELL') return null
  const point = new Big(10).pow(-digits)
  const diff = normalizedSide === 'SELL' ? fill.minus(req) : req.minus(fill)
  const points = diff.div(point)
  const rounded = points.round(2, Big.roundHalfUp)
  const text = rounded.toString()
  if (rounded.gt(0)) return `+${text}`
  return text
}

/**
 * Pending volume display: shows "filled / total" when filled > 0, otherwise "total".
 */
export function formatPendingVolume(
  filledVolume: string | number | null | undefined,
  totalVolume: string | number | null | undefined,
  decimals = 2
): string {
  const total = toBigSafe(totalVolume)
  const filled = toBigSafe(filledVolume)
  if (!total) return '--'
  const totalStr = total.toFixed(decimals, Big.roundHalfUp)
  if (filled && filled.gt(0)) {
    return `${filled.toFixed(decimals, Big.roundHalfUp)} / ${totalStr}`
  }
  return totalStr
}

export type NormalizedPendingStatus =
  | 'Started'
  | 'Placed'
  | 'Partial'
  | 'Filled'
  | 'PartialCancel'
  | 'Canceled'
  | 'Rejected'
  | 'Expired'
  | 'Unknown'

export function normalizePendingStatus(status: string | undefined | null): NormalizedPendingStatus {
  if (!status) return 'Unknown'
  const s = String(status)
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_')
  if (s === 'STARTED') return 'Started'
  if (s === 'PENDING' || s === 'PLACED' || s === 'ENTRUST') return 'Placed'
  if (s === 'PARTIAL' || s === 'PARTIAL_FILLED' || s === 'PARTIALLY_FILLED') return 'Partial'
  if (s === 'FILLED' || s === 'FINISH') return 'Filled'
  if (s === 'PARTIAL_FILLED_PARTIAL_CANCEL' || s === 'PARTIAL_CANCEL') return 'PartialCancel'
  if (s === 'CANCEL' || s === 'CANCELED' || s === 'CANCELLED') return 'Canceled'
  if (s === 'REJECTED' || s === 'FAIL') return 'Rejected'
  if (s === 'EXPIRED') return 'Expired'
  return 'Unknown'
}

export type PendingOrderGuardResult = {
  normalizedStatus: NormalizedPendingStatus
  canModify: boolean
  canCancel: boolean
  reasonZh?: string
  reasonEn?: string
}

export function isMarketOrderType(orderType: string | undefined | null): boolean {
  if (!orderType) return false
  const t = String(orderType).trim().toUpperCase()
  return t === 'MARKET_ORDER' || t === 'MARKET' || t === 'BUY' || t === 'SELL'
}

/**
 * Pending order edit/cancel guards per prototype `挂单` & V1.0.0:
 * - Started: cannot modify or cancel
 * - Partial / Partial Filled: cannot modify or cancel
 * - Placed Market order: cannot modify or cancel
 * - Placed Limit/Stop pending order: can modify & cancel
 */
export function getPendingOrderGuards(status: string | undefined | null, orderType: string | undefined | null): PendingOrderGuardResult {
  const normalizedStatus = normalizePendingStatus(status)
  if (normalizedStatus === 'Started') {
    return {
      normalizedStatus,
      canModify: false,
      canCancel: false,
      reasonZh: 'Started 状态（已提交未回报）不允许修改或撤销',
      reasonEn: 'Started orders awaiting execution response cannot be modified or canceled'
    }
  }
  if (normalizedStatus === 'Partial') {
    return {
      normalizedStatus,
      canModify: false,
      canCancel: false,
      reasonZh: 'Partial（部分成交）状态不允许修改或撤销',
      reasonEn: 'Partially filled orders cannot be modified or canceled'
    }
  }
  if (normalizedStatus === 'Placed') {
    if (isMarketOrderType(orderType)) {
      return {
        normalizedStatus,
        canModify: false,
        canCancel: false,
        reasonZh: '市价单 Placed 状态不允许修改或撤销',
        reasonEn: 'Placed market orders cannot be modified or canceled'
      }
    }
    return {
      normalizedStatus,
      canModify: true,
      canCancel: true
    }
  }
  return {
    normalizedStatus,
    canModify: false,
    canCancel: false,
    reasonZh: `当前状态 (${normalizedStatus}) 不支持修改或撤销`,
    reasonEn: `Status (${normalizedStatus}) does not allow modify or cancel`
  }
}

export const ORDER_EDIT_TYPE_OPTIONS = {
  deal: ['buy', 'sell'] as const,
  order: ['buy', 'sell', 'buylimit', 'buystop', 'selllimit', 'sellstop'] as const,
  position: ['buy', 'sell'] as const
}

export type OrderEditableFieldKey =
  | 'orderType'
  | 'requestPrice'
  | 'openPrice'
  | 'volume'
  | 'outVolume'
  | 'stopLoss'
  | 'takeProfit'
  | 'remark'
  | 'commission'
  | 'swap'
  | 'cancelTime'
  | 'cancelPrice'
  | 'marginRate'
  | 'profitRate'

export type OrderEditableValues = Partial<Record<OrderEditableFieldKey, string | number | null | undefined>>

export type OrderFieldDiff = {
  field: OrderEditableFieldKey
  labelZh: string
  labelEn: string
  previousValue: string
  newValue: string
}

export const ORDER_EDITABLE_FIELD_LABELS: Record<OrderEditableFieldKey, { zh: string; en: string; numeric: boolean }> = {
  orderType: { zh: '订单类型', en: 'Order Type', numeric: false },
  requestPrice: { zh: '请求价', en: 'Request Price', numeric: true },
  openPrice: { zh: '开仓价', en: 'Open Price', numeric: true },
  volume: { zh: '成交手数', en: 'Volume', numeric: true },
  outVolume: { zh: 'Out 手数', en: 'Out Volume', numeric: true },
  stopLoss: { zh: '止损', en: 'Stop Loss', numeric: true },
  takeProfit: { zh: '止盈', en: 'Take Profit', numeric: true },
  remark: { zh: '订单备注', en: 'Order Remark', numeric: false },
  commission: { zh: '手续费', en: 'Commission', numeric: true },
  swap: { zh: '隔夜利息', en: 'Swap', numeric: true },
  cancelTime: { zh: '取消时间', en: 'Cancel Time', numeric: false },
  cancelPrice: { zh: '取消价格', en: 'Cancel Price', numeric: true },
  marginRate: { zh: '保证金汇率', en: 'Margin Rate', numeric: true },
  profitRate: { zh: '盈亏汇率', en: 'Profit Rate', numeric: true }
}

export type FieldDiffBuildOptions = {
  entityId: string
  entityKind: OrderEntityKind
  dealDirection?: 'IN' | 'OUT' | 'IN_OUT'
  operationRemark?: string
}

export type FieldDiffResult = {
  changed: boolean
  diffs: OrderFieldDiff[]
  auditLines: string[]
  validationErrors: string[]
}

function normalizeEditableText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

function areFieldValuesEqual(a: string, b: string, numeric: boolean): boolean {
  if (a === b) return true
  if (!numeric) return false
  const ba = toBigSafe(a)
  const bb = toBigSafe(b)
  if (ba && bb) {
    return ba.eq(bb)
  }
  return false
}

/**
 * Pure V2.1.0 inline order/position/deal field-diff builder & validator.
 */
export function buildOrderFieldDiffs(
  before: OrderEditableValues,
  after: OrderEditableValues,
  options: FieldDiffBuildOptions
): FieldDiffResult {
  const diffs: OrderFieldDiff[] = []
  const validationErrors: string[] = []
  const keys = Object.keys(ORDER_EDITABLE_FIELD_LABELS) as OrderEditableFieldKey[]

  for (const key of keys) {
    if (!(key in after)) continue
    const meta =
      key === 'openPrice' && options.entityKind === 'deal'
        ? { zh: '成交价', en: 'Deal Price', numeric: true }
        : ORDER_EDITABLE_FIELD_LABELS[key]
    const prevText = normalizeEditableText(before[key])
    const nextText = normalizeEditableText(after[key])

    if (areFieldValuesEqual(prevText, nextText, meta.numeric)) {
      continue
    }

    // V2.1.0 entity-specific constraints
    if (options.entityKind === 'deal') {
      if (key === 'marginRate') {
        validationErrors.push('Deal marginRate is not editable')
        continue
      }
      if (key === 'profitRate' && options.dealDirection === 'IN') {
        validationErrors.push('Open (IN) deal profitRate is locked to 0')
        continue
      }
      if (key === 'orderType' && nextText) {
        const lower = nextText.toLowerCase()
        if (lower !== 'buy' && lower !== 'sell') {
          validationErrors.push(`Deal orderType must be buy or sell, got "${nextText}"`)
          continue
        }
      }
    }

    if (options.entityKind === 'order' && key === 'orderType' && nextText) {
      const lower = nextText.toLowerCase()
      const allowed: readonly string[] = ORDER_EDIT_TYPE_OPTIONS.order
      if (!allowed.includes(lower)) {
        validationErrors.push(`Order orderType "${nextText}" is not supported`)
        continue
      }
    }

    diffs.push({
      field: key,
      labelZh: meta.zh,
      labelEn: meta.en,
      previousValue: prevText || '--',
      newValue: nextText || '--'
    })
  }

  const remarkSuffix = options.operationRemark?.trim() ? `, operation remarks: ${options.operationRemark.trim()}` : ''
  const auditLines = diffs.map(
    (d) => `#${options.entityId}, field: ${d.field}, previous value: ${d.previousValue}, new value: ${d.newValue}${remarkSuffix}`
  )

  return {
    changed: diffs.length > 0,
    diffs,
    auditLines,
    validationErrors
  }
}

export type DisplayedColumnDescriptor<T> = {
  key: string
  title: string
  accessor: (row: T) => string | number | null | undefined
}

export function buildDisplayedColumnsCsv<T>(rows: readonly T[], columns: readonly DisplayedColumnDescriptor<T>[]): string {
  const header = columns.map((c) => escapeCsvCell(c.title)).join(',')
  const body = rows.map((row) => columns.map((c) => escapeCsvCell(c.accessor(row))).join(','))
  return [header, ...body].join('\n')
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
