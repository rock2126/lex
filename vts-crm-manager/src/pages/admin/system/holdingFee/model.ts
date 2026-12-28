import Big from 'big.js'

import type {
  HoldingFeeChargeEntry,
  HoldingFeeChargeMode,
  HoldingFeeRefundPreview,
  HoldingFeeRule,
  HoldingFeeSymbolItem,
  WeekdayCoefficientMap
} from '@/services/api/tradeCore/holdingFee'

export const HOLDING_FEE_MODE_LABELS: Record<HoldingFeeChargeMode, string> = {
  POINTS: '按点数',
  BASE_CURRENCY: '按基础货币',
  PROFIT_CURRENCY: '按盈亏货币',
  MARGIN_CURRENCY: '按保证金货币',
  DEPOSIT_CURRENCY: '按存款货币'
}

export const HOLDING_FEE_WEEKDAYS: Array<{ key: 0 | 1 | 2 | 3 | 4 | 5 | 6; label: string; shortLabel: string }> = [
  { key: 0, label: '周日', shortLabel: 'Sun' },
  { key: 1, label: '周一', shortLabel: 'Mon' },
  { key: 2, label: '周二', shortLabel: 'Tue' },
  { key: 3, label: '周三', shortLabel: 'Wed' },
  { key: 4, label: '周四', shortLabel: 'Thu' },
  { key: 5, label: '周五', shortLabel: 'Fri' },
  { key: 6, label: '周六', shortLabel: 'Sat' }
]

/** Default prototype values: Sun..Sat = 0, 1, 1, 3, 1, 1, 0 */
export const DEFAULT_WEEKDAY_COEFFICIENTS: WeekdayCoefficientMap = {
  0: '0',
  1: '1',
  2: '1',
  3: '3',
  4: '1',
  5: '1',
  6: '0'
}

export interface HoldingFeeScheduleSimulationDay {
  date: string
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6
  configured: boolean
  coefficient: string | null
  effectiveDayIndex: number | null
  action: 'SKIPPED_UNCONFIGURED' | 'EXEMPT' | 'CHARGE_FIRST' | 'CHARGE_RECURRING' | 'NO_CHARGE'
  multiplierApplied: string
  feeAmount: string
}

export interface HoldingFeeSimulationResult {
  days: HoldingFeeScheduleSimulationDay[]
  totalFee: string
  firstChargeDate: string | null
}

function safeBig(value?: string | number | null): Big {
  if (value === undefined || value === null || value === '') return new Big(0)
  try {
    return new Big(String(value).trim())
  } catch {
    return new Big(0)
  }
}

export function formatCoefficientsDisplay(coeffs: WeekdayCoefficientMap): string {
  return HOLDING_FEE_WEEKDAYS.map(({ key }) => {
    const val = coeffs[key]
    return val === undefined || val === null || val === '' ? '-' : val
  }).join(', ')
}

export function validateHoldingFeeRule(rule: {
  name: string
  accountGroupExpression: string
  exemptionDays: number
  chargeFrequencyDays: number
  weekdayCoefficients: WeekdayCoefficientMap
  symbols: readonly HoldingFeeSymbolItem[]
}): { valid: boolean; message?: string } {
  if (!rule.name.trim() || !rule.accountGroupExpression.trim()) {
    return { valid: false, message: '必填项不能为空' }
  }
  if (!Number.isInteger(rule.exemptionDays) || rule.exemptionDays < 0) {
    return { valid: false, message: '豁免期仅能输入 >= 0 的整数' }
  }
  if (!Number.isInteger(rule.chargeFrequencyDays) || rule.chargeFrequencyDays < 0) {
    return { valid: false, message: '收取频率仅能输入 >= 0 的整数' }
  }
  const configuredCount = HOLDING_FEE_WEEKDAYS.filter(({ key }) => {
    const v = rule.weekdayCoefficients[key]
    return v !== undefined && v !== null && String(v).trim() !== ''
  }).length
  if (configuredCount === 0) {
    return { valid: false, message: '未配置系数' }
  }
  if (rule.symbols.length === 0) {
    return { valid: false, message: '未配置交易品种' }
  }

  const seen = new Set<string>()
  for (const s of rule.symbols) {
    const key = s.symbol.trim().toUpperCase()
    if (!key) return { valid: false, message: '必填项不能为空' }
    if (seen.has(key)) return { valid: false, message: '不可添加重复的品种' }
    seen.add(key)
  }
  return { valid: true }
}

/**
 * Simulates holding-fee exemption period, unconfigured-weekday skipping, cumulative first charge,
 * and recurring charge frequency per 20250723/20250724 spec:
 * - Unconfigured weekday (`null`/`undefined`) is skipped and pushes exemption/frequency forward.
 * - Configured weekday with `0` counts toward exemption/frequency days, with daily fee = 0.
 * - `exemptionDays = N`: first N counted settlement days are exempt; on counted day N+1, first charge triggers.
 *   - `cumulative = false`: charges only day N+1's coefficient.
 *   - `cumulative = true`: charges sum of coefficients from day 1..N+1 on first charge.
 * - `chargeFrequencyDays = F`: after first charge (day N+1), charges every F counted days (0 = no recurring charges after first).
 */
export function simulateHoldingFeeSchedule(params: {
  openDate: string // YYYY-MM-DD
  horizonDays: number
  exemptionDays: number
  chargeFrequencyDays: number
  cumulative: boolean
  weekdayCoefficients: WeekdayCoefficientMap
  dailyUnitFee: string // base fee per 1.0 coefficient (can be negative or positive)
}): HoldingFeeSimulationResult {
  const baseFee = safeBig(params.dailyUnitFee)
  const start = new Date(`${params.openDate}T00:00:00Z`)
  const days: HoldingFeeScheduleSimulationDay[] = []

  let countedDay = 0
  let exemptCoeffSum = new Big(0)
  let firstChargeCountedDay: number | null = null
  let firstChargeDate: string | null = null
  let totalFee = new Big(0)

  for (let offset = 0; offset < params.horizonDays; offset++) {
    const cur = new Date(start)
    cur.setUTCDate(start.getUTCDate() + offset)
    const dateStr = cur.toISOString().slice(0, 10)
    const weekday = cur.getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6

    const rawCoeff = params.weekdayCoefficients[weekday]
    const configured = rawCoeff !== undefined && rawCoeff !== null && String(rawCoeff).trim() !== ''

    if (!configured) {
      days.push({
        date: dateStr,
        weekday,
        configured: false,
        coefficient: null,
        effectiveDayIndex: null,
        action: 'SKIPPED_UNCONFIGURED',
        multiplierApplied: '0',
        feeAmount: '0.00'
      })
      continue
    }

    countedDay += 1
    const coeff = safeBig(rawCoeff)

    if (countedDay <= params.exemptionDays) {
      exemptCoeffSum = exemptCoeffSum.plus(coeff)
      days.push({
        date: dateStr,
        weekday,
        configured: true,
        coefficient: coeff.toFixed(2),
        effectiveDayIndex: countedDay,
        action: 'EXEMPT',
        multiplierApplied: '0',
        feeAmount: '0.00'
      })
      continue
    }

    if (firstChargeCountedDay === null) {
      firstChargeCountedDay = countedDay
      firstChargeDate = dateStr
      const appliedMult = params.cumulative ? exemptCoeffSum.plus(coeff) : coeff
      const fee = baseFee.times(appliedMult)
      totalFee = totalFee.plus(fee)
      days.push({
        date: dateStr,
        weekday,
        configured: true,
        coefficient: coeff.toFixed(2),
        effectiveDayIndex: countedDay,
        action: 'CHARGE_FIRST',
        multiplierApplied: appliedMult.toFixed(2),
        feeAmount: fee.toFixed(2)
      })
      continue
    }

    const daysSinceFirst = countedDay - firstChargeCountedDay
    const shouldCharge = params.chargeFrequencyDays > 0 && daysSinceFirst % params.chargeFrequencyDays === 0
    if (shouldCharge) {
      const fee = baseFee.times(coeff)
      totalFee = totalFee.plus(fee)
      days.push({
        date: dateStr,
        weekday,
        configured: true,
        coefficient: coeff.toFixed(2),
        effectiveDayIndex: countedDay,
        action: 'CHARGE_RECURRING',
        multiplierApplied: coeff.toFixed(2),
        feeAmount: fee.toFixed(2)
      })
    } else {
      days.push({
        date: dateStr,
        weekday,
        configured: true,
        coefficient: coeff.toFixed(2),
        effectiveDayIndex: countedDay,
        action: 'NO_CHARGE',
        multiplierApplied: '0',
        feeAmount: '0.00'
      })
    }
  }

  return {
    days,
    totalFee: totalFee.toFixed(2),
    firstChargeDate
  }
}

/**
 * Computes reverse `Balance:Charge` refund preview when a market order is CANCELED/REMOVED.
 * Per spec: sum all charged holding fees for that exact orderId (#0 and #1 after partial close are independent),
 * negate the sum, and generate remark `Remove Holding Fees (#<orderId>)`.
 */
export function buildHoldingFeeRefundPreview(
  orderId: string,
  charges: readonly HoldingFeeChargeEntry[],
  currency = 'USD'
): HoldingFeeRefundPreview {
  const matched = charges.filter((c) => c.orderId === orderId)
  let total = new Big(0)
  let resolvedCurrency = currency

  for (const item of matched) {
    total = total.plus(safeBig(item.amount))
    if (item.currency) resolvedCurrency = item.currency
  }

  const refund = total.times(-1)
  return {
    orderId,
    totalCharged: total.toFixed(2),
    refundAmount: refund.eq(0) ? '0.00' : refund.toFixed(2),
    balanceOrderType: 'Balance:Charge',
    refundRemark: `Remove Holding Fees (#${orderId})`,
    chargeCount: matched.length,
    currency: resolvedCurrency
  }
}

/**
 * Parses CSV import for holding fee symbol table (full replacement).
 * Expected English headers: Symbol,Buy Holding Fee,Sell Holding Fee
 */
export function parseHoldingFeeSymbolsCsv(csvText: string): {
  items: HoldingFeeSymbolItem[]
  errors: string[]
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  if (lines.length === 0) {
    return { items: [], errors: ['CSV 内容为空'] }
  }

  const startIdx = lines[0].toLowerCase().includes('symbol') ? 1 : 0
  const items: HoldingFeeSymbolItem[] = []
  const errors: string[] = []
  const seen = new Set<string>()

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    if (cols.length < 3) {
      errors.push(`第 ${i + 1} 行列数不足（需要 Symbol,Buy Holding Fee,Sell Holding Fee）`)
      continue
    }
    const [symbol, buyFee, sellFee] = cols
    if (!symbol) {
      errors.push(`第 ${i + 1} 行品种代码为空`)
      continue
    }
    const key = symbol.toUpperCase()
    if (seen.has(key)) {
      errors.push(`第 ${i + 1} 行品种 ${symbol} 重复（不可添加重复的品种）`)
      continue
    }
    try {
      new Big(buyFee)
      new Big(sellFee)
    } catch {
      errors.push(`第 ${i + 1} 行品种 ${symbol} 费用格式无效`)
      continue
    }
    seen.add(key)
    items.push({ symbol, buyFee, sellFee })
  }

  return { items, errors }
}

/**
 * Generates full-English CSV export matching spec filename: Holding Fees_MMDDHHmmss.csv
 */
export function exportHoldingFeeSymbolsCsv(items: readonly HoldingFeeSymbolItem[]): string {
  const header = 'Symbol,Buy Holding Fee,Sell Holding Fee'
  const rows = items.map((item) => `${item.symbol},${item.buyFee},${item.sellFee}`)
  return [header, ...rows].join('\n')
}

export function buildHoldingFeeExportFilename(now: Date = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const hh = String(now.getHours()).padStart(2, '0')
  const min = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  return `Holding Fees_${mm}${dd}${hh}${min}${ss}.csv`
}

/**
 * Resolves overlapping enabled rules for an account + symbol:
 * - Only ENABLED rules participate.
 * - Account eligibility = (group matches OR in includeAccounts) AND NOT in excludeAccounts.
 * - If multiple enabled rules match the same account & symbol, the BOTTOM-MOST (last) rule wins.
 */
export function resolveEffectiveHoldingFeeRule(
  rules: readonly HoldingFeeRule[],
  accountId: string,
  accountGroupPath: string,
  symbol: string
): HoldingFeeRule | null {
  const normSymbol = symbol.trim().toUpperCase()
  const normAccount = accountId.trim()
  const normGroup = accountGroupPath.replace(/\\/g, '/').toUpperCase()

  const parseCsvSet = (raw: string) =>
    new Set(
      raw
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )

  const matchGroupExpr = (expr: string): boolean => {
    const tokens = expr
      .split(/[\n,;]+/)
      .map((t) => t.trim())
      .filter(Boolean)
    let matched = false
    for (const token of tokens) {
      const negated = token.startsWith('!')
      const rawPattern = (negated ? token.slice(1) : token).replace(/\\/g, '/').toUpperCase()
      const regex = new RegExp(`^${rawPattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`)
      if (regex.test(normGroup)) {
        matched = !negated
      }
    }
    return matched
  }

  let winner: HoldingFeeRule | null = null
  for (const rule of rules) {
    if (rule.status !== 'ENABLED') continue
    const excluded = parseCsvSet(rule.excludeAccounts)
    if (excluded.has(normAccount)) continue
    const included = parseCsvSet(rule.includeAccounts)
    const accountEligible = included.has(normAccount) || matchGroupExpr(rule.accountGroupExpression)
    if (!accountEligible) continue

    const hasSymbol = rule.symbols.some((s) => s.symbol.trim().toUpperCase() === normSymbol)
    if (hasSymbol) {
      winner = rule
    }
  }
  return winner
}
