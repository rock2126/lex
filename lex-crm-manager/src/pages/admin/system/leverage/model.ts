import Big from 'big.js'

import type {
  ActiveTimeWindow,
  LeverageActiveSchedule,
  LeverageScopeMode,
  LeverageSymbolRule,
  LeverageTier
} from '@/services/api/tradeCore/leverage'

export const LEVERAGE_MAX_RULES_PER_SET = 30
export const LEVERAGE_MAX_TIERS_PER_RULE = 20
export const DEFAULT_SCHEDULE_DATE_FROM = '1970-01-01'
export const DEFAULT_SCHEDULE_DATE_TO = '2100-01-01'

export const LEVERAGE_SCOPE_LABELS: Record<LeverageScopeMode, string> = {
  volume: '交易量（手）',
  symbol_volume: '每个产品的交易量',
  notional: '名义价值',
  symbol_notional: '每个产品的名义价值'
}

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
] as const

export interface TierValidationResult {
  valid: boolean
  duplicateBounds: string[]
  message?: string
}

export interface ScheduleValidationResult {
  valid: boolean
  message?: string
}

export interface TieredMarginCalcResult {
  positionMargin: string
  pendingMargin: string
  totalMargin: string
  breakdown: Array<{
    tierTo: string
    appliedUnits: string
    rate: string
    margin: string
    source: 'POSITION' | 'PENDING'
  }>
}

function safeBig(val: string): Big | null {
  try {
    const trimmed = val.trim()
    if (!trimmed) return null
    return new Big(trimmed)
  } catch {
    return null
  }
}

export function validateLeverageRuleCap(rules: readonly LeverageSymbolRule[]): { valid: boolean; message?: string } {
  if (rules.length > LEVERAGE_MAX_RULES_PER_SET) {
    return {
      valid: false,
      message: `单个杠杆设置最多可配置 ${LEVERAGE_MAX_RULES_PER_SET} 条杠杆规则（当前 ${rules.length} 条）`
    }
  }
  return { valid: true }
}

/**
 * Validates floating leverage tiers:
 * - Max 20 tiers per rule
 * - No duplicate upper bounds (returns duplicateBounds so UI highlights both in red)
 * - Strictly positive upper bounds (except final 'INFINITY')
 * - Initial margin rate >= 0; maintenance margin rate optional (empty = 0 / not charged)
 */
export function validateLeverageTiers(tiers: readonly LeverageTier[]): TierValidationResult {
  if (tiers.length === 0) {
    return { valid: false, duplicateBounds: [], message: '请至少配置一条杠杆层级' }
  }
  if (tiers.length > LEVERAGE_MAX_TIERS_PER_RULE) {
    return {
      valid: false,
      duplicateBounds: [],
      message: `限制最多可配置 ${LEVERAGE_MAX_TIERS_PER_RULE} 条层级`
    }
  }

  const seen = new Map<string, number>()
  const duplicates = new Set<string>()

  for (const tier of tiers) {
    const rawTo = tier.to.trim().toUpperCase()
    const key = rawTo === 'INFINITY' || rawTo === '∞' ? 'INFINITY' : safeBig(rawTo)?.toFixed() || rawTo

    if (key !== 'INFINITY') {
      const bound = safeBig(rawTo)
      if (!bound || bound.lte(0)) {
        return { valid: false, duplicateBounds: [], message: `层级上限 "${tier.to}" 必须大于 0 或为 ∞` }
      }
    }

    const initRate = safeBig(tier.initialMarginRate)
    if (!initRate || initRate.lt(0)) {
      return { valid: false, duplicateBounds: [], message: '初始保证金率必须为大于等于 0 的数值' }
    }

    if (tier.maintenanceMarginRate.trim() !== '') {
      const maintRate = safeBig(tier.maintenanceMarginRate)
      if (!maintRate || maintRate.lt(0)) {
        return { valid: false, duplicateBounds: [], message: '维持保证金率必须为大于等于 0 的数值（留空表示不收取）' }
      }
    }

    const count = (seen.get(key) || 0) + 1
    seen.set(key, count)
    if (count > 1) {
      duplicates.add(key)
    }
  }

  if (duplicates.size > 0) {
    return {
      valid: false,
      duplicateBounds: Array.from(duplicates),
      message: '当前配置中存在重复的上限值。'
    }
  }

  return { valid: true, duplicateBounds: [] }
}

export function sortTiersAscending(tiers: readonly LeverageTier[]): LeverageTier[] {
  return [...tiers].sort((a, b) => {
    const aInf = a.to.trim().toUpperCase() === 'INFINITY' || a.to.trim() === '∞'
    const bInf = b.to.trim().toUpperCase() === 'INFINITY' || b.to.trim() === '∞'
    if (aInf && bInf) return 0
    if (aInf) return 1
    if (bInf) return -1
    const aVal = safeBig(a.to) || new Big(0)
    const bVal = safeBig(b.to) || new Big(0)
    return aVal.cmp(bVal)
  })
}

function parseHmsToSeconds(hms: string): number | null {
  const match = /^(\d{2}):(\d{2}):(\d{2})$/.exec(hms.trim())
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  const s = Number(match[3])
  if (h > 23 || m > 59 || s > 59) return null
  return h * 3600 + m * 60 + s
}

/**
 * Validates weekday/month/date repeat combinations per 20250814 prototype spec:
 * - Allowed: all empty (All), single selector, month+weekday, month+date.
 * - Forbidden: weekday+date, weekday+month+date -> "Incorrect settings".
 * - Time windows must have end > start and cannot cross midnight.
 */
export function validateLeverageSchedule(schedule: LeverageActiveSchedule): ScheduleValidationResult {
  if (!schedule.enabled) return { valid: true }

  const hasWeekdays = schedule.weekdays.length > 0 && schedule.weekdays.length < 7
  const hasDates = schedule.dates.length > 0 && schedule.dates.length < 31

  if (hasWeekdays && hasDates) {
    return { valid: false, message: 'Incorrect settings' }
  }

  const fromDate = schedule.dateFrom || DEFAULT_SCHEDULE_DATE_FROM
  const toDate = schedule.dateTo || DEFAULT_SCHEDULE_DATE_TO
  if (fromDate > toDate) {
    return { valid: false, message: 'Incorrect settings' }
  }

  if (schedule.timeWindows.length === 0) {
    return { valid: false, message: 'Incorrect settings' }
  }

  for (const w of schedule.timeWindows) {
    const s = parseHmsToSeconds(w.start)
    const e = parseHmsToSeconds(w.end)
    if (s === null || e === null || e <= s) {
      return { valid: false, message: 'Incorrect settings' }
    }
  }

  return { valid: true }
}

/** Merges overlapping daily time windows by union (e.g. 01:00-03:00 + 02:00-05:00 -> 01:00-05:00) */
export function mergeTimeWindows(windows: readonly ActiveTimeWindow[]): ActiveTimeWindow[] {
  const parsed = windows
    .map((w) => ({
      startSec: parseHmsToSeconds(w.start),
      endSec: parseHmsToSeconds(w.end),
      start: w.start,
      end: w.end
    }))
    .filter((item): item is { startSec: number; endSec: number; start: string; end: string } => {
      return item.startSec !== null && item.endSec !== null && item.endSec > item.startSec
    })
    .sort((a, b) => a.startSec - b.startSec)

  const merged: Array<{ startSec: number; endSec: number; start: string; end: string }> = []
  for (const cur of parsed) {
    const last = merged[merged.length - 1]
    if (!last || cur.startSec > last.endSec) {
      merged.push({ ...cur })
    } else if (cur.endSec > last.endSec) {
      last.endSec = cur.endSec
      last.end = cur.end
    }
  }

  return merged.map(({ start, end }) => ({ start, end }))
}

export function formatScheduleSummary(schedule: LeverageActiveSchedule): string {
  const check = validateLeverageSchedule(schedule)
  if (!check.valid) return 'Incorrect settings'

  const from = schedule.dateFrom || DEFAULT_SCHEDULE_DATE_FROM
  const to = schedule.dateTo || DEFAULT_SCHEDULE_DATE_TO
  const hasWeekdays = schedule.weekdays.length > 0 && schedule.weekdays.length < 7
  const hasMonths = schedule.months.length > 0 && schedule.months.length < 12
  const hasDates = schedule.dates.length > 0 && schedule.dates.length < 31

  const parts: string[] = []
  if (hasWeekdays) {
    parts.push(`every ${schedule.weekdays.map((d) => WEEKDAY_NAMES[d]).join(' / ')}`)
  } else {
    parts.push('every day')
  }
  if (hasMonths) {
    parts.push(`in ${schedule.months.map((m) => MONTH_NAMES[m - 1]).join(' / ')}`)
  }
  if (hasDates) {
    parts.push(`on day ${schedule.dates.join(' / ')}`)
  }

  const windows = mergeTimeWindows(schedule.timeWindows)
    .map((w) => `${w.start}-${w.end}`)
    .join(', ')

  return `Active time: From ${from} to ${to}, ${parts.join(', ')}, at (${windows})`
}

export function isScheduleActiveAt(schedules: readonly LeverageActiveSchedule[], at: Date): boolean {
  const enabledSchedules = schedules.filter((s) => s.enabled)
  // Per 20250825: no enabled schedule means always active
  if (enabledSchedules.length === 0) return true

  const yyyy = at.getFullYear()
  const mm = at.getMonth() + 1
  const dd = at.getDate()
  const weekday = at.getDay()
  const dateStr = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
  const timeSec = at.getHours() * 3600 + at.getMinutes() * 60 + at.getSeconds()

  return enabledSchedules.some((schedule) => {
    if (!validateLeverageSchedule(schedule).valid) return false
    const from = schedule.dateFrom || DEFAULT_SCHEDULE_DATE_FROM
    const to = schedule.dateTo || DEFAULT_SCHEDULE_DATE_TO
    if (dateStr < from || dateStr > to) return false

    if (schedule.weekdays.length > 0 && schedule.weekdays.length < 7 && !schedule.weekdays.includes(weekday)) {
      return false
    }
    if (schedule.months.length > 0 && schedule.months.length < 12 && !schedule.months.includes(mm)) {
      return false
    }
    if (schedule.dates.length > 0 && schedule.dates.length < 31 && !schedule.dates.includes(dd)) {
      return false
    }

    const merged = mergeTimeWindows(schedule.timeWindows)
    return merged.some((w) => {
      const s = parseHmsToSeconds(w.start)
      const e = parseHmsToSeconds(w.end)
      return s !== null && e !== null && timeSec >= s && timeSec <= e
    })
  })
}

function wildcardSimpleMatch(candidate: string, pattern: string): boolean {
  const normCandidate = candidate.replace(/\\/g, '/').toUpperCase()
  const normPattern = pattern.replace(/\\/g, '/').trim().toUpperCase()
  if (!normPattern || normPattern === '*') return true
  const escaped = normPattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${escaped}$`).test(normCandidate)
}

/**
 * Rule precedence per 20250825 update:
 * Among rules matching the symbol and active at `at`, if multiple rules overlap in active time,
 * the LAST matching rule wins (bottom-most overrides earlier rules).
 */
export function selectActiveLeverageRule(rules: readonly LeverageSymbolRule[], symbolPath: string, at: Date): LeverageSymbolRule | null {
  let matched: LeverageSymbolRule | null = null
  for (const rule of rules) {
    const patterns = rule.symbolExpression
      .split(/[\n,;]+/)
      .map((p) => p.trim())
      .filter(Boolean)

    let symbolHit = false
    for (const p of patterns) {
      if (p.startsWith('!')) {
        if (wildcardSimpleMatch(symbolPath, p.slice(1))) {
          symbolHit = false
        }
      } else if (wildcardSimpleMatch(symbolPath, p)) {
        symbolHit = true
      }
    }

    if (symbolHit && isScheduleActiveAt(rule.schedules, at)) {
      matched = rule
    }
  }
  return matched
}

/**
 * Floating leverage tiered margin calculator with 20250721 / 20250805 pending-order continuation rule:
 * - Positions consume tiers starting from Tier 1 (left-open, right-closed: (prev, to]).
 * - Pending orders continue from the exact tier/offset where positions stopped.
 * - `unitBaseMargin` is average base margin per unit (M/L for volume mode, or baseMargin/notional for notional mode).
 */
export function evaluateTieredFloatingMargin(params: {
  tiers: readonly LeverageTier[]
  positionUnits: string
  pendingUnits?: string
  unitBaseMargin: string
  useMaintenanceForPosition?: boolean
}): TieredMarginCalcResult {
  const sorted = sortTiersAscending(params.tiers)
  const unitMargin = safeBig(params.unitBaseMargin) || new Big(0)
  const posUnitsTotal = safeBig(params.positionUnits) || new Big(0)
  const pendUnitsTotal = safeBig(params.pendingUnits || '0') || new Big(0)

  const breakdown: TieredMarginCalcResult['breakdown'] = []
  let positionMargin = new Big(0)
  let pendingMargin = new Big(0)

  let cursor = new Big(0)

  const allocate = (remainingInput: Big, source: 'POSITION' | 'PENDING') => {
    let remaining = remainingInput
    let prevBound = new Big(0)

    for (const tier of sorted) {
      if (remaining.lte(0)) break
      const isInf = tier.to.trim().toUpperCase() === 'INFINITY' || tier.to.trim() === '∞'
      const tierUpper = isInf ? null : safeBig(tier.to) || new Big(0)

      if (tierUpper && cursor.gte(tierUpper)) {
        prevBound = tierUpper
        continue
      }

      const startPoint = cursor.gt(prevBound) ? cursor : prevBound
      const capacity = tierUpper ? tierUpper.minus(startPoint) : remaining
      if (capacity.lte(0)) {
        if (tierUpper) prevBound = tierUpper
        continue
      }

      const take = remaining.gt(capacity) ? capacity : remaining
      const rateStr =
        source === 'POSITION' && params.useMaintenanceForPosition
          ? tier.maintenanceMarginRate.trim() === ''
            ? '0'
            : tier.maintenanceMarginRate
          : tier.initialMarginRate
      const rate = safeBig(rateStr) || new Big(0)
      const segMargin = take.times(unitMargin).times(rate)

      if (source === 'POSITION') {
        positionMargin = positionMargin.plus(segMargin)
      } else {
        pendingMargin = pendingMargin.plus(segMargin)
      }

      breakdown.push({
        tierTo: isInf ? '∞' : tier.to,
        appliedUnits: take.toFixed(4),
        rate: rate.toFixed(4),
        margin: segMargin.toFixed(2),
        source
      })

      cursor = startPoint.plus(take)
      remaining = remaining.minus(take)
      if (tierUpper) prevBound = tierUpper
    }
  }

  allocate(posUnitsTotal, 'POSITION')
  allocate(pendUnitsTotal, 'PENDING')

  return {
    positionMargin: positionMargin.toFixed(2),
    pendingMargin: pendingMargin.toFixed(2),
    totalMargin: positionMargin.plus(pendingMargin).toFixed(2),
    breakdown
  }
}

export function formatLeverageRuleSummary(rules: readonly LeverageSymbolRule[]): string {
  if (rules.length === 0) return '-'
  return rules.map((r) => `${r.name}:${r.symbolExpression || '*'}`).join('; ')
}
