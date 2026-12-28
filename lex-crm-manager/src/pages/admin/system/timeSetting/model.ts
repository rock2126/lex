export type WeekdayKey = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday'

export type TimeSubSession = {
  start: string
  end: string
}

export type WeeklySchedule = Record<WeekdayKey, TimeSubSession[]>

export type TimeSessionValidationResult = {
  valid: boolean
  code?: 'EMPTY' | 'INVALID_FORMAT' | 'INVALID_RANGE' | 'OVERLAP' | 'CLOSED_MIXED'
  message?: string
  day?: WeekdayKey
  sessionIndex?: number
}

export type DailyInitValidationResult = {
  valid: boolean
  code?: 'INVALID_FORMAT' | 'ONLY_MIDNIGHT_ALLOWED' | 'OVERLAP_SESSION'
  message?: string
  conflictDay?: WeekdayKey
  conflictSession?: TimeSubSession
}

export const WEEKDAY_ORDER: readonly WeekdayKey[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

export const FULL_DAY_SESSION: TimeSubSession = { start: '00:00', end: '24:00' }
export const CLOSED_DAY_SESSION: TimeSubSession = { start: '00:00', end: '00:00' }

export function createDefaultWeeklySchedule(): WeeklySchedule {
  return {
    sunday: [{ ...FULL_DAY_SESSION }],
    monday: [{ ...FULL_DAY_SESSION }],
    tuesday: [{ ...FULL_DAY_SESSION }],
    wednesday: [{ ...FULL_DAY_SESSION }],
    thursday: [{ ...FULL_DAY_SESSION }],
    friday: [{ ...FULL_DAY_SESSION }],
    saturday: [{ ...FULL_DAY_SESSION }]
  }
}

export function cloneWeeklySchedule(schedule?: Partial<WeeklySchedule>): WeeklySchedule {
  const base = createDefaultWeeklySchedule()
  if (!schedule) return base
  for (const day of WEEKDAY_ORDER) {
    const list = schedule[day]
    if (Array.isArray(list) && list.length > 0) {
      base[day] = list.map((item) => ({
        start: String(item.start || '00:00').trim(),
        end: String(item.end || '00:00').trim()
      }))
    }
  }
  return base
}

/**
 * Parse HH:mm into minutes from 00:00 (0..1440 inclusive, where 24:00 = 1440).
 * Returns null if format or bounds are invalid.
 */
export function parseTimeToMinutes(value: string): number | null {
  const trimmed = String(value || '').trim()
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours === 24 && minutes === 0) return 1440
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)))
  const hours = Math.floor(clamped / 60)
  const minutes = clamped % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function isClosedDaySessions(sessions: readonly TimeSubSession[]): boolean {
  return sessions.length === 1 && sessions[0].start === '00:00' && sessions[0].end === '00:00'
}

export function isFullDaySessions(sessions: readonly TimeSubSession[]): boolean {
  return sessions.length === 1 && sessions[0].start === '00:00' && sessions[0].end === '24:00'
}

/**
 * Validate a single day's multi-sub-sessions using left-closed right-open [start, end)
 * and monotonic non-overlapping top-to-bottom ordering (current.start >= prev.end).
 */
export function validateDaySessions(sessions: readonly TimeSubSession[], day?: WeekdayKey): TimeSessionValidationResult {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return { valid: false, code: 'EMPTY', message: '至少需要配置一个时段（00:00 - 00:00 表示不工作）', day }
  }

  if (isClosedDaySessions(sessions)) {
    return { valid: true }
  }

  let prevEnd: number | null = null
  for (let i = 0; i < sessions.length; i += 1) {
    const item = sessions[i]
    const startMin = parseTimeToMinutes(item.start)
    const endMin = parseTimeToMinutes(item.end)

    if (startMin === null || endMin === null) {
      return {
        valid: false,
        code: 'INVALID_FORMAT',
        message: '时间格式无效，请使用 HH:mm（00:00 - 24:00）',
        day,
        sessionIndex: i
      }
    }

    if (startMin === 0 && endMin === 0) {
      return {
        valid: false,
        code: 'CLOSED_MIXED',
        message: '00:00 - 00:00 表示全天不工作，不能与其他子时段混用',
        day,
        sessionIndex: i
      }
    }

    if (endMin <= startMin) {
      return {
        valid: false,
        code: 'INVALID_RANGE',
        message: '子时段结束时间必须大于开始时间',
        day,
        sessionIndex: i
      }
    }

    if (prevEnd !== null && startMin < prevEnd) {
      return {
        valid: false,
        code: 'OVERLAP',
        message: '子时段之间不允许出现交叉！',
        day,
        sessionIndex: i
      }
    }

    prevEnd = endMin
  }

  return { valid: true }
}

export function validateWeeklySchedule(schedule: WeeklySchedule): TimeSessionValidationResult {
  for (const day of WEEKDAY_ORDER) {
    const result = validateDaySessions(schedule[day], day)
    if (!result.valid) {
      return result
    }
  }
  return { valid: true }
}

/**
 * V2.0.0 Daily Market Initialization Time rule (2026-07-03):
 * - Must be HH:mm in [00:00, 23:59].
 * - If all 7 days are full-day (00:00-24:00) or closed (00:00-00:00), ONLY 00:00 is allowed.
 * - Otherwise, ignore full-day/closed days; for every partial day, initTime must not fall
 *   strictly inside any active session [start, end) (i.e. boundary equality prev_end <= init <= curr_start is allowed).
 */
export function validateDailyInitTime(initTime: string, schedule: WeeklySchedule): DailyInitValidationResult {
  const initMin = parseTimeToMinutes(initTime)
  if (initMin === null || initMin === 1440) {
    return {
      valid: false,
      code: 'INVALID_FORMAT',
      message: '初始化时间格式无效，请输入 00:00 - 23:59'
    }
  }

  const partialDays = WEEKDAY_ORDER.filter((day) => {
    const sessions = schedule[day] || []
    return sessions.length > 0 && !isFullDaySessions(sessions) && !isClosedDaySessions(sessions)
  })

  if (partialDays.length === 0) {
    if (initMin !== 0) {
      return {
        valid: false,
        code: 'ONLY_MIDNIGHT_ALLOWED',
        message: '初始化时间不能与行情时段重叠'
      }
    }
    return { valid: true }
  }

  for (const day of partialDays) {
    const sessions = schedule[day] || []
    for (const session of sessions) {
      const startMin = parseTimeToMinutes(session.start)
      const endMin = parseTimeToMinutes(session.end)
      if (startMin === null || endMin === null) continue
      // Strictly inside an active session overlaps; boundaries (init === start or init === end) are permitted
      // per spec: prev_end <= init <= curr_start.
      if (initMin > startMin && initMin < endMin) {
        return {
          valid: false,
          code: 'OVERLAP_SESSION',
          message: '初始化时间不能与行情时段重叠',
          conflictDay: day,
          conflictSession: session
        }
      }
    }
  }

  return { valid: true }
}

/**
 * Parse timezone strings like 'GMT+8', 'UTC+08:00', 'UTC-5', 'GMT-03:00', '+8' into integer/decimal hour offsets.
 */
export function parseTimeZoneOffsetHours(raw?: string | number | null): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(-12, Math.min(14, raw))
  }
  const text = String(raw || '').trim()
  if (!text) return 0
  const match = /([+-]?)\s*(\d{1,2})(?::(\d{2}))?/.exec(text)
  if (!match) return 0
  const sign = match[1] === '-' ? -1 : 1
  const hours = Number(match[2])
  const mins = match[3] ? Number(match[3]) : 0
  const offset = sign * (hours + mins / 60)
  return Math.max(-12, Math.min(14, offset))
}

export function normalizeDailyInitTime(raw: string, offsetHours: number): string {
  const value = raw.trim()
  if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return value
  const instant = Date.parse(value)
  if (!Number.isFinite(instant)) return value
  return new Date(instant + offsetHours * 3600000).toISOString().slice(11, 16)
}

export function formatTimeZoneForBackend(offsetHours: number): string {
  const rounded = Math.trunc(offsetHours)
  return rounded >= 0 ? `GMT+${rounded}` : `GMT${rounded}`
}

export function formatTimeZoneDisplay(offsetHours: number): string {
  const sign = offsetHours >= 0 ? '+' : '-'
  const abs = Math.abs(Math.trunc(offsetHours))
  return `UTC ${sign}${String(abs).padStart(2, '0')}:00`
}

/**
 * Compute remaining hours and minutes until the next daily market initialization time
 * in the target server timezone.
 */
export function computeNextInitCountdown(
  initTime: string,
  offsetHours: number,
  nowMs: number = Date.now()
): { hours: number; minutes: number; totalMinutes: number } {
  const initMin = parseTimeToMinutes(initTime) ?? 0
  const shiftedMs = nowMs + offsetHours * 3600 * 1000
  const shiftedDate = new Date(shiftedMs)
  const currentMin = shiftedDate.getUTCHours() * 60 + shiftedDate.getUTCMinutes()
  let diff = initMin - currentMin
  if (diff <= 0) {
    diff += 1440
  }
  return {
    hours: Math.floor(diff / 60),
    minutes: diff % 60,
    totalMinutes: diff
  }
}

export function formatDaySessionsSummary(sessions: readonly TimeSubSession[]): string {
  if (!sessions || sessions.length === 0) return '00:00 - 00:00'
  return sessions.map((item) => `${item.start} - ${item.end}`).join('，')
}

export const TIMEZONE_OPTIONS: Array<{ label: string; value: number }> = Array.from({ length: 27 }, (_, idx) => {
  const offset = idx - 12
  return {
    label: formatTimeZoneDisplay(offset),
    value: offset
  }
})
