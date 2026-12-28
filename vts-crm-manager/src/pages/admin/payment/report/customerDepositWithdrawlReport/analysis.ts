import Big from 'big.js'
import dayjs, { Dayjs } from 'dayjs'

import type { Direction, FundingQuery, FundingReport, Period } from '@/services/api/payment/report/funding'

function periodStart(date: Dayjs, period: Period) {
  switch (period) {
    case 'WEEK':
      return date.subtract(date.day(), 'day').startOf('day')
    case 'QUARTER':
      return date.month(Math.floor(date.month() / 3) * 3).startOf('month')
    case 'MONTH':
      return date.startOf('month')
    case 'YEAR':
      return date.startOf('year')
    default:
      return date.startOf('day')
  }
}

function shift(date: Dayjs, period: Period, count: number) {
  if (period === 'QUARTER') return date.add(3 * count, 'month')
  return date.add(count, period.toLowerCase() as 'day' | 'week' | 'month' | 'year')
}

const key = (date: Dayjs) => date.format('YYYY-MM-DD')
export function recent(period: Period, now = dayjs()): FundingQuery {
  return { period, start: key(shift(periodStart(now, period), period, -9)), end: key(now) }
}

export const net = (inflow = '0', outflow = '0') => Big(inflow).minus(outflow).toFixed()

export function series(report: FundingReport, currency: string, { period, start, end }: FundingQuery) {
  const rows = new Map(
    report.trend
      .filter((row) => row.currency === currency)
      .map((row) => [key(periodStart(dayjs(row.firstDate), period)) + row.direction, row])
  )
  const dates: string[] = []
  for (let date = periodStart(dayjs(start), period); !date.isAfter(dayjs(end)); date = shift(date, period, 1)) {
    dates.push(key(date))
  }
  const flow = (direction: Direction) =>
    dates.map((date) => {
      const row = rows.get(date + direction)
      const amount = row?.amount ?? '0'
      const orders = Number(row?.orders ?? 0)
      return { amount, orders, customers: Number(row?.customers ?? 0), average: orders ? Big(amount).div(orders).round(8).toFixed() : null }
    })
  const deposit = flow('deposit')
  const withdrawal = flow('withdrawal')
  return { dates, deposit, withdrawal, net: deposit.map((row, i) => net(row.amount, withdrawal[i].amount)) }
}

export const bands = ['[0, 1k)', '[1k, 5k)', '[5k, 10k)', '[10k, 50k)', '[50k, 100k)', '[100k, 500k)', '≥ 500k']

const BAND_THRESHOLDS = ['1000', '5000', '10000', '50000', '100000', '500000'] as const

export function amountBandIndex(amount: string): number {
  const val = Big(amount || '0').abs()
  for (let i = 0; i < BAND_THRESHOLDS.length; i += 1) {
    if (val.lt(BAND_THRESHOLDS[i])) return i
  }
  return BAND_THRESHOLDS.length
}

export function bucketAccountAmounts(amounts: readonly string[]): { band: string; count: number; pct: string }[] {
  const counts = bands.map(() => 0)
  for (const raw of amounts) {
    counts[amountBandIndex(raw)] += 1
  }
  const total = counts.reduce((acc, n) => acc + n, 0)
  return bands.map((band, index) => ({
    band,
    count: counts[index],
    pct: total ? Big(counts[index]).times(100).div(total).toFixed(2) : '0.00'
  }))
}

export type CreditKpis = {
  creditInTotal: string
  creditOutTotal: string
  creditNetTotal: string
  creditInToday: string
  creditOutToday: string
  creditNetToday: string
}

export function creditSummary(report: FundingReport, currency: string): CreditKpis {
  const creditIn = report.totals.find((row) => row.currency === currency && row.direction === 'credit_in')
  const creditOut = report.totals.find((row) => row.currency === currency && row.direction === 'credit_out')
  const creditInTotal = creditIn?.lifetime ?? '0'
  const creditOutTotal = creditOut?.lifetime ?? '0'
  const creditInToday = creditIn?.today ?? '0'
  const creditOutToday = creditOut?.today ?? '0'
  return {
    creditInTotal,
    creditOutTotal,
    creditNetTotal: net(creditInTotal, creditOutTotal),
    creditInToday,
    creditOutToday,
    creditNetToday: net(creditInToday, creditOutToday)
  }
}

export const LEDGER_BALANCE_TYPES = [
  { key: 'DEPOSIT', codes: ['10', 'DEPOSIT'], zh: '存款', en: 'Deposit' },
  { key: 'WITHDRAW', codes: ['20', 'WITHDRAWAL', 'WITHDRAW'], zh: '取款', en: 'Withdraw' },
  { key: 'CREDIT_IN', codes: ['51', 'CREDIT_IN'], zh: '信用金入账', en: 'Credit In' },
  { key: 'CREDIT_OUT', codes: ['52', 'CREDIT_OUT'], zh: '信用金扣除', en: 'Credit Out' },
  { key: 'COMMISSION', codes: ['120', 'COMMISSION', 'AGENT_COMMISSION'], zh: '佣金', en: 'Commission' },
  { key: 'INTEREST', codes: ['42', 'INTEREST', 'INTEREST_FEES'], zh: '利息/库存费', en: 'Interest' },
  { key: 'TAX', codes: ['130', 'TAX'], zh: '税费', en: 'Tax' },
  { key: 'DIVIDEND', codes: ['110', 'DIVIDEND'], zh: '分红', en: 'Dividend' },
  { key: 'BONUS', codes: ['50', '90', 'GIFT', 'BONUS', 'ACTIVITY'], zh: '赠金', en: 'Bonus' },
  { key: 'CHARGE', codes: ['41', 'CHARGE', 'HANDLING_FEES'], zh: '费用', en: 'Charge' },
  { key: 'CORRECTION', codes: ['1000', '999', '80', 'CORRECTION', 'BALANCE', 'ZERO', 'BACK'], zh: '冲正/调整', en: 'Correction' }
] as const

export function getLedgerTypeLabel(code: string | undefined, locale = 'zh-CN', fallbackMap?: Record<string, string>): string {
  if (!code) return '--'
  const raw = String(code).trim()
  if (fallbackMap?.[raw]) return fallbackMap[raw]
  const upper = raw.toUpperCase()
  const match = LEDGER_BALANCE_TYPES.find((item) => (item.codes as readonly string[]).includes(upper))
  if (match) return locale.startsWith('zh') ? match.zh : match.en
  return raw
}

export function formatLedgerOperator(entry: {
  actor?: string
  actorType?: 'client' | 'manager' | 'crm' | 'system'
  actorName?: string
  clientName?: string
}): { kind: 'client' | 'manager' | 'crm' | 'system'; label: string } {
  const rawActor = (entry.actor || '').trim()
  const lower = rawActor.toLowerCase()
  if (entry.actorType === 'crm' || lower === 'crm') {
    return { kind: 'crm', label: 'CRM' }
  }
  if (entry.actorType === 'system' || lower === 'system') {
    return { kind: 'system', label: 'system' }
  }
  if (entry.actorType === 'client' || lower === 'customer' || lower === 'client') {
    const clientLabel = (entry.clientName || entry.actorName || '').trim()
    return { kind: 'client', label: clientLabel || 'customer' }
  }
  if (entry.actorType === 'manager' || rawActor) {
    return { kind: 'manager', label: (entry.actorName || rawActor).trim() }
  }
  return { kind: 'system', label: 'system' }
}

export function breakdown(report: FundingReport, currency: string, direction: Direction) {
  const groups = new Map<string, { name: string; value: string }>()
  const counts = bands.map(() => 0)
  for (const row of report.distribution) {
    if (row.currency !== currency || row.direction !== direction) continue
    const previous = groups.get(row.groupId)?.value || '0'
    groups.set(row.groupId, { name: row.groupName, value: Big(previous).plus(row.amount).toFixed() })
    counts[row.band] += Number(row.accounts)
  }
  const total = counts.reduce((a, b) => a + b, 0)
  return {
    shares: Array.from(groups.values()),
    distribution: counts.map((count) => ({ count, value: total ? Big(count).times(100).div(total).toFixed(2) : '0' }))
  }
}
