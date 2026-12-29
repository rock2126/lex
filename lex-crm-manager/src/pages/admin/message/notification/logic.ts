import dayjs, { Dayjs } from 'dayjs'

export type NotificationStatus = 'PENDING' | 'PUBLISHED' | 'CANCELLED' | 'FAILED' | 'UNKNOWN' | 'EXPIRED'

export type NotificationTimeLocks = {
  startLocked: boolean
  endLocked: boolean
}

export function getNotificationTimeLocks(
  record?: { startTime?: string; endTime?: string; status?: NotificationStatus } | null,
  now: Dayjs = dayjs()
): NotificationTimeLocks {
  if (!record) return { startLocked: false, endLocked: false }
  const start = record.startTime ? dayjs(record.startTime) : null
  const end = record.endTime ? dayjs(record.endTime) : null
  const startLocked = record.status === 'PUBLISHED' || record.status === 'EXPIRED' || (!!start && start.isValid() && !start.isAfter(now))
  const endLocked = record.status === 'EXPIRED' || (!!end && end.isValid() && !end.isAfter(now))
  return { startLocked, endLocked }
}

export function deriveNotificationStatus(item: { status?: string }): NotificationStatus {
  switch (item.status) {
    case 'SUCCESS':
      return 'PUBLISHED'
    case 'CANCELLED':
      return 'CANCELLED'
    case 'FAIL':
      return 'FAILED'
    case 'SENDING':
      return 'PENDING'
    default:
      return 'UNKNOWN'
  }
}

export function sortNotifications<T extends { pinned?: boolean; createTime?: string; startTime?: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
    if (pinDiff !== 0) return pinDiff
    const timeA = dayjs(a.createTime || a.startTime || 0).valueOf()
    const timeB = dayjs(b.createTime || b.startTime || 0).valueOf()
    return timeB - timeA
  })
}

export function validateNotificationWindow(
  startTime?: Dayjs | null,
  endTime?: Dayjs | null,
  locks: NotificationTimeLocks = { startLocked: false, endLocked: false },
  now: Dayjs = dayjs()
): { valid: boolean; reason?: 'start_past' | 'end_before_start' | 'end_past' } {
  if (startTime && !locks.startLocked && !startTime.startOf('minute').isAfter(now)) {
    return { valid: false, reason: 'start_past' }
  }
  if (endTime && !locks.endLocked) {
    if (!endTime.startOf('minute').isAfter(now)) return { valid: false, reason: 'end_past' }
    if (startTime && !endTime.isAfter(startTime)) return { valid: false, reason: 'end_before_start' }
  }
  return { valid: true }
}
