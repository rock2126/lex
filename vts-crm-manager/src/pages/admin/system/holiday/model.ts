export type HolidayRuleInput = {
  id?: string | number
  startTime: string
  endTime: string
  describeInfo?: string
  symbols: string
  status: string
  repeatYear: boolean
}

export type HolidayTimeInterval = {
  start: string
  end: string
  startMin: number
  endMin: number
}

export type HolidayEvaluationResult = {
  isAffected: boolean
  isFullDayBlocked: boolean
  allowedIntervals: HolidayTimeInterval[]
  effectiveRuleIds: string[]
  shadowedRuleIds: string[]
}

export type ShadowedRuleWarning = {
  shadowedRuleId: string
  shadowedByRuleId: string
  description: string
  reason: string
}

export type ParsedHolidayDateTime = {
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  startMonthDay: string // MM-DD
  endMonthDay: string // MM-DD
  startHHmm: string // HH:mm
  endHHmm: string // HH:mm
  isFullDayBlock: boolean
}

function normalizePath(value: string): string {
  return String(value || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
}

export function parseHolidaySymbols(input?: string | readonly string[]): string[] {
  const rawList = Array.isArray(input) ? input : typeof input === 'string' ? [input] : []
  const seen = new Set<string>()
  const result: string[] = []
  rawList.forEach((entry) => {
    String(entry || '')
      .split(/[,;]+/)
      .map((part) => normalizePath(part))
      .filter(Boolean)
      .forEach((item) => {
        const key = item.toLowerCase()
        if (!seen.has(key)) {
          seen.add(key)
          result.push(item)
        }
      })
  })
  return result
}

function parseClockMinutes(hhmm: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim())
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h === 24 && m === 0) return 1440
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 60 + m
}

function formatClockMinutes(min: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(min)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * Parse HolidayEntity startTime/endTime strings like "2025-04-01 00:00:00" or "2025-04-01 10:00"
 */
export function parseHolidayDateTime(startTime?: string, endTime?: string): ParsedHolidayDateTime {
  const extract = (raw?: string): { date: string; monthDay: string; hhmm: string } => {
    const str = String(raw || '').trim()
    const match = /^(\d{4})[./-](\d{2})[./-](\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(str)
    if (!match) {
      return { date: '', monthDay: '', hhmm: '00:00' }
    }
    const date = `${match[1]}-${match[2]}-${match[3]}`
    const monthDay = `${match[2]}-${match[3]}`
    const hhmm = match[4] && match[5] ? `${match[4]}:${match[5]}` : '00:00'
    return { date, monthDay, hhmm }
  }

  const s = extract(startTime)
  const e = extract(endTime)
  const isFullDayBlock = s.hhmm === '00:00' && e.hhmm === '00:00'
  return {
    startDate: s.date,
    endDate: e.date || s.date,
    startMonthDay: s.monthDay,
    endMonthDay: e.monthDay || s.monthDay,
    startHHmm: s.hhmm,
    endHHmm: e.hhmm,
    isFullDayBlock
  }
}

export function isFullDayBlockRule(rule: Pick<HolidayRuleInput, 'startTime' | 'endTime'>): boolean {
  return parseHolidayDateTime(rule.startTime, rule.endTime).isFullDayBlock
}

export function formatHolidayDateDisplay(rule: Pick<HolidayRuleInput, 'startTime' | 'endTime' | 'repeatYear'>): string {
  const parsed = parseHolidayDateTime(rule.startTime, rule.endTime)
  if (!parsed.startDate) return '--'
  if (rule.repeatYear) {
    const startLabel = `****.${parsed.startMonthDay.replace('-', '.')}`
    const endLabel = `****.${parsed.endMonthDay.replace('-', '.')}`
    return startLabel === endLabel ? startLabel : `${startLabel} ~ ${endLabel}`
  }
  const startLabel = parsed.startDate.replace(/-/g, '.')
  const endLabel = parsed.endDate.replace(/-/g, '.')
  return startLabel === endLabel ? startLabel : `${startLabel} ~ ${endLabel}`
}

export function formatHolidayTimeRangeDisplay(rule: Pick<HolidayRuleInput, 'startTime' | 'endTime'>): string {
  const parsed = parseHolidayDateTime(rule.startTime, rule.endTime)
  return `${parsed.startHHmm} - ${parsed.endHHmm}`
}

/**
 * Match a single holiday pattern (*, Forex/*, Forex\*, Metals/XAUUSD, EURUSD) against a symbol path (e.g. Forex/GBPUSD).
 */
export function matchesSingleHolidayPattern(pattern: string, symbolPath: string): boolean {
  const normalizedPattern = normalizePath(pattern).toLowerCase()
  const normalizedSymbol = normalizePath(symbolPath).toLowerCase()
  if (!normalizedPattern || !normalizedSymbol) return false
  if (normalizedPattern === '*') return true

  // Convert wildcard * to regex segment match
  const escaped = normalizedPattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  const regex = new RegExp(`^${escaped}$`, 'i')
  if (regex.test(normalizedSymbol)) return true

  // Also allow matching bare symbol code (e.g. pattern 'GBPUSD' matches 'Forex/GBPUSD')
  const leaf = normalizedSymbol.split('/').pop() || ''
  if (!normalizedPattern.includes('/') && regex.test(leaf)) {
    return true
  }
  return false
}

export function matchesHolidaySymbols(ruleSymbols: string, symbolPath: string): boolean {
  const patterns = parseHolidaySymbols(ruleSymbols)
  return patterns.some((pattern) => matchesSingleHolidayPattern(pattern, symbolPath))
}

export function matchesHolidayDate(rule: Pick<HolidayRuleInput, 'startTime' | 'endTime' | 'repeatYear'>, targetDate: string): boolean {
  const parsed = parseHolidayDateTime(rule.startTime, rule.endTime)
  const targetMatch = /^(\d{4})[./-](\d{2})[./-](\d{2})$/.exec(targetDate.trim())
  if (!targetMatch || !parsed.startDate) return false
  const normTargetDate = `${targetMatch[1]}-${targetMatch[2]}-${targetMatch[3]}`
  const normTargetMD = `${targetMatch[2]}-${targetMatch[3]}`

  if (rule.repeatYear) {
    if (parsed.startMonthDay <= parsed.endMonthDay) {
      return normTargetMD >= parsed.startMonthDay && normTargetMD <= parsed.endMonthDay
    }
    // Cross-year annual holiday e.g. 12-28 ~ 01-02
    return normTargetMD >= parsed.startMonthDay || normTargetMD <= parsed.endMonthDay
  }

  return normTargetDate >= parsed.startDate && normTargetDate <= parsed.endDate
}

function mergeIntervals(intervals: HolidayTimeInterval[]): HolidayTimeInterval[] {
  if (intervals.length <= 1) return intervals
  const sorted = [...intervals].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)
  const merged: HolidayTimeInterval[] = [{ ...sorted[0] }]
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = merged[merged.length - 1]
    const curr = sorted[i]
    if (curr.startMin <= prev.endMin) {
      prev.endMin = Math.max(prev.endMin, curr.endMin)
      prev.end = formatClockMinutes(prev.endMin)
    } else {
      merged.push({ ...curr })
    }
  }
  return merged
}

/**
 * Evaluate holiday rules top-to-bottom per prototype spec (`假期新增说明.html`):
 * - Only ENABLE rules matching symbolPath and targetDate participate.
 * - A full-day block rule (00:00-00:00) is a DENY rule; a positive interval (HH:mm-HH:mm, end > start) is an ALLOW rule.
 * - Subsequent ALLOW rules override earlier DENY rules and union with earlier ALLOW rules.
 * - Subsequent DENY rules CANNOT override earlier ALLOW rules (they are ignored / shadowed for that symbol).
 */
export function evaluateHolidayRules(rules: readonly HolidayRuleInput[], symbolPath: string, targetDate: string): HolidayEvaluationResult {
  const matching = rules.filter(
    (rule) =>
      String(rule.status).toUpperCase() === 'ENABLE' &&
      matchesHolidayDate(rule, targetDate) &&
      matchesHolidaySymbols(rule.symbols, symbolPath)
  )

  if (matching.length === 0) {
    return {
      isAffected: false,
      isFullDayBlocked: false,
      allowedIntervals: [],
      effectiveRuleIds: [],
      shadowedRuleIds: []
    }
  }

  const allowedIntervals: HolidayTimeInterval[] = []
  const effectiveRuleIds: string[] = []
  const shadowedRuleIds: string[] = []
  let hasAllowRule = false

  matching.forEach((rule, idx) => {
    const ruleId = String(rule.id ?? `row-${idx + 1}`)
    const parsed = parseHolidayDateTime(rule.startTime, rule.endTime)
    if (parsed.isFullDayBlock) {
      if (hasAllowRule) {
        // Later DENY cannot override earlier ALLOW rule!
        shadowedRuleIds.push(ruleId)
      } else {
        effectiveRuleIds.push(ruleId)
      }
      return
    }

    const startMin = parseClockMinutes(parsed.startHHmm)
    const endMin = parseClockMinutes(parsed.endHHmm)
    if (startMin !== null && endMin !== null && endMin > startMin) {
      hasAllowRule = true
      allowedIntervals.push({
        start: parsed.startHHmm,
        end: parsed.endHHmm,
        startMin,
        endMin
      })
      effectiveRuleIds.push(ruleId)
    }
  })

  const merged = mergeIntervals(allowedIntervals)
  return {
    isAffected: true,
    isFullDayBlocked: merged.length === 0,
    allowedIntervals: merged,
    effectiveRuleIds,
    shadowedRuleIds
  }
}

function patternsOverlap(patternA: string, patternB: string): boolean {
  const listA = parseHolidaySymbols(patternA)
  const listB = parseHolidaySymbols(patternB)
  for (const a of listA) {
    for (const b of listB) {
      if (a === '*' || b === '*') return true
      if (a.toLowerCase() === b.toLowerCase()) return true
      // Check if one is a prefix wildcard of the other (e.g. Forex/* vs Forex/EURUSD)
      if (matchesSingleHolidayPattern(a, b.replace(/\/\*$/, '/SAMPLE'))) return true
      if (matchesSingleHolidayPattern(b, a.replace(/\/\*$/, '/SAMPLE'))) return true
    }
  }
  return false
}

function datesOverlap(a: HolidayRuleInput, b: HolidayRuleInput): boolean {
  const pa = parseHolidayDateTime(a.startTime, a.endTime)
  const pb = parseHolidayDateTime(b.startTime, b.endTime)
  if (!pa.startDate || !pb.startDate) return false
  if (a.repeatYear || b.repeatYear) {
    return !(pa.endMonthDay < pb.startMonthDay || pb.endMonthDay < pa.startMonthDay)
  }
  return !(pa.endDate < pb.startDate || pb.endDate < pa.startDate)
}

/**
 * Scan ordered rule list to detect any enabled DENY rule placed AFTER an enabled ALLOW rule
 * covering overlapping date & symbol scopes (which will be ignored/shadowed).
 */
export function detectShadowedDenyRules(rules: readonly HolidayRuleInput[]): ShadowedRuleWarning[] {
  const warnings: ShadowedRuleWarning[] = []
  const enabledRules = rules.filter((r) => String(r.status).toUpperCase() === 'ENABLE')

  for (let i = 0; i < enabledRules.length; i += 1) {
    const current = enabledRules[i]
    if (!isFullDayBlockRule(current)) continue

    for (let j = 0; j < i; j += 1) {
      const earlier = enabledRules[j]
      if (isFullDayBlockRule(earlier)) continue
      if (datesOverlap(earlier, current) && patternsOverlap(earlier.symbols, current.symbols)) {
        warnings.push({
          shadowedRuleId: String(current.id ?? `row-${i + 1}`),
          shadowedByRuleId: String(earlier.id ?? `row-${j + 1}`),
          description: current.describeInfo || formatHolidayDateDisplay(current),
          reason: `禁止规则 #${i + 1} 位于允许规则 #${j + 1} 之后，按“先允许覆盖后禁止”原则，已允许的品种/时段将忽略该禁止规则`
        })
        break
      }
    }
  }
  return warnings
}

export function reorderHolidayList<T>(items: readonly T[], index: number, direction: 'up' | 'down'): T[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || index >= items.length || targetIndex < 0 || targetIndex >= items.length) {
    return [...items]
  }
  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(targetIndex, 0, moved)
  return next
}

export function buildHolidayTimestampPair(
  repeatYear: boolean,
  startDate: string,
  endDate: string,
  startHHmm: string,
  endHHmm: string
): { startTime: string; endTime: string } {
  const normalizedStartDate = repeatYear ? `2000-${startDate.slice(-5)}` : startDate
  const normalizedEndDate = repeatYear ? `2000-${(endDate || startDate).slice(-5)}` : endDate || startDate
  const sTime = startHHmm.length === 5 ? `${startHHmm}:00` : startHHmm
  const eTime = endHHmm.length === 5 ? `${endHHmm}:00` : endHHmm
  return {
    startTime: `${normalizedStartDate} ${sTime}`,
    endTime: `${normalizedEndDate} ${eTime}`
  }
}
