import dayjs, { Dayjs } from 'dayjs'

export type NotificationType = 'SYSTEM' | 'ANNOUNCEMENT' | 'TRADE'
export type NotificationStatus = 'PENDING' | 'PUBLISHED' | 'CANCELLED' | 'EXPIRED'
export type NotificationChannel = 'APP' | 'WEB' | 'PC'
export type NotificationRecipientMode = 'ALL_USERS' | 'ACCOUNT_TYPE' | 'CUSTOMER'

export type NotificationRecord = {
  id: string
  title: string
  content?: string
  type: NotificationType
  channels: NotificationChannel[]
  status: NotificationStatus
  recipientType: NotificationRecipientMode
  recipients?: string
  accountGroupId?: string
  userUid?: string
  startTime?: string
  endTime?: string
  pinned?: boolean
  publisher?: string
  createTime?: string
  raw?: MessageSend.MessageSendListItem
}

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

export function deriveNotificationStatus(
  item: {
    status?: string
    immediateSend?: string
    scheduledTime?: string
    endTime?: string
    cancelled?: boolean
  },
  now: Dayjs = dayjs()
): NotificationStatus {
  if (item.cancelled || item.status === 'CANCELLED' || item.status === 'CANCELED') return 'CANCELLED'
  const end = item.endTime ? dayjs(item.endTime) : null
  if (end && end.isValid() && !end.isAfter(now)) return 'EXPIRED'
  if (item.status === 'SUCCESS') return 'PUBLISHED'
  if (item.status === 'SENDING' && item.immediateSend === 'SCHEDULED') {
    const start = item.scheduledTime ? dayjs(item.scheduledTime) : null
    if (!start || !start.isValid() || start.isAfter(now)) return 'PENDING'
    return 'PUBLISHED'
  }
  if (item.status === 'SENDING') return 'PENDING'
  return 'PUBLISHED'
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

export function canCancelNotification(status: NotificationStatus): boolean {
  return status === 'PENDING' || status === 'PUBLISHED'
}

export function canPublishNow(status: NotificationStatus): boolean {
  return status === 'PENDING'
}
