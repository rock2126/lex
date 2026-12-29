import dayjs, { Dayjs } from 'dayjs'

export const recipientFields = {
  CUSTOMER: 'userUid',
  CLIENT_GROUP: 'clientGroupIds',
  ACCOUNT_TYPE: 'accountGroupId'
} as const

type RecipientField = (typeof recipientFields)[keyof typeof recipientFields]
export type SendForm = {
  immediateSend: 'IMMEDIATE' | 'SCHEDULED'
  recipientType: keyof typeof recipientFields | 'ALL_USERS'
  title: string
  content: string
  scheduledTime?: Dayjs
  confirmAll?: boolean
} & Partial<Record<RecipientField, string[]>>

export function recipientIds(info: MessageSend.MessageSendListItem): string | undefined {
  const type = info.recipientType
  if (!type || type === 'ALL_USERS' || !Object.prototype.hasOwnProperty.call(recipientFields, type)) return
  return info[recipientFields[type]]
}

export function hasAudience(info: MessageSend.MessageSendListItem) {
  const ids = recipientIds(info)
  const activeFields = Object.values(recipientFields).filter((key) => info[key] !== undefined && info[key] !== null)
  return info.recipientType === 'ALL_USERS'
    ? activeFields.length === 0
    : activeFields.length === 1 && typeof ids === 'string' && ids.split(',').every(validId)
}

export function canManageSchedule(info: MessageSend.MessageSendListItem, userId?: string) {
  return (
    validId(info.id) &&
    validId(userId) &&
    info.createUser === userId &&
    info.status === 'SENDING' &&
    info.immediateSend === 'SCHEDULED' &&
    !!info.scheduledTime &&
    dayjs(info.scheduledTime).isAfter(dayjs())
  )
}

export function isFuture(value?: Dayjs) {
  return !!value && value.startOf('minute').isAfter(dayjs())
}

export function sendRequest(values: SendForm, email = false): EmailSend.SubmitEmailSendParams | undefined {
  const { recipientType, immediateSend, title, content, scheduledTime } = values
  if (!title?.trim() || !content?.trim() || !['IMMEDIATE', 'SCHEDULED'].includes(immediateSend)) return
  const body: EmailSend.SubmitEmailSendParams = { recipientType, immediateSend, title: title.trim(), content: content.trim() }
  if (email ? title.trim().length > 512 || /[\r\n]/.test(title) : title.trim().length > 64 || content.trim().length > 255) return
  if (immediateSend === 'SCHEDULED') {
    if (!isFuture(scheduledTime)) return
    body.scheduledTime = scheduledTime?.startOf('minute').format('YYYY-MM-DD HH:mm:ss')
  }
  if (recipientType === 'ALL_USERS') return values.confirmAll === true ? body : undefined
  if (!Object.prototype.hasOwnProperty.call(recipientFields, recipientType)) return
  const field = recipientFields[recipientType]
  const ids = values[field]
  if (!Array.isArray(ids) || !ids.length || ids.some((id) => !validId(id))) return
  body[field] = [...new Set(ids)].join(',')
  return body
}

export function validId(id: unknown) {
  return (
    (typeof id === 'string' || Number.isSafeInteger(id)) &&
    /^[1-9]\d{0,18}$/.test(String(id)) &&
    String(id).padStart(19, '0') <= '9223372036854775807'
  )
}

export function hasTemplateContent(content?: string) {
  return (
    !!content
      ?.replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|&#160;|\u200B/gi, '')
      .trim() || /<img\b[^>]*\bsrc\s*=/i.test(content || '')
  )
}

export type Translation = { language?: string; title?: string; content?: string }

export function englishFirst(rows: Translation[] = []) {
  const english = rows.findIndex((row) => row.language === 'en-US')
  if (english === -1) return [{ language: 'en-US', title: '', content: '' }, ...rows]
  return [rows[english], ...rows.filter((_, index) => index !== english)]
}

export function messageText(locale: string) {
  const messages = {
    'zh-CN': {
      future: '请选择未来的发送时间',
      confirm: '我确认向所有客户发送',
      unique: '每种语言只能配置一次',
      search: '输入客户账号或邮箱搜索'
    },
    'zh-TW': {
      future: '請選擇未來的發送時間',
      confirm: '我確認向所有客戶發送',
      unique: '每種語言只能設定一次',
      search: '輸入客戶帳號或電子郵件搜尋'
    },
    'en-US': {
      future: 'Choose a time in the future',
      confirm: 'I confirm sending to all clients',
      unique: 'Use each language only once',
      search: 'Search by customer account or email'
    }
  }
  return messages[locale as keyof typeof messages] || messages['en-US']
}
