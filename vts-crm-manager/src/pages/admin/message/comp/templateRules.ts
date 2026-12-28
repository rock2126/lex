export type TemplateKind = 'email' | 'station'

export type EnabledTemplateCandidate = {
  id?: string | number
  code?: string
  type?: string
  title?: string
  sendSwitch?: boolean
}

export const EMAIL_TYPE_OTHER_CODES = new Set(['OTHER', 'OTHERS', 'CUSTOM', 'MISC', '其它', '其他'])

export const EMAIL_TEMPLATE_TYPE_CATALOG = [
  { code: 'OPEN_ACCOUNT_CODE', zh: '开户验证码', en: 'Account Opening Verification Code' },
  { code: 'REAL_ACCOUNT_OPENED', zh: '真实开户成功', en: 'Real Account Opened' },
  { code: 'DEMO_ACCOUNT_OPENED', zh: '模拟开户成功', en: 'Demo Account Opened' },
  { code: 'MARGIN_CALL', zh: '保证金不足', en: 'Margin Call' },
  { code: 'STOP_OUT', zh: '强平通知', en: 'Stop Out Notice' },
  { code: 'PRICE_ALERT', zh: '价格预警', en: 'Price Alert' },
  { code: 'OTHER', zh: '其它', en: 'Other' }
] as const

export type StationTemplateCategory = 'SYSTEM' | 'ANNOUNCEMENT' | 'TRADE'

export type StationSceneDefinition = {
  code: string
  category: StationTemplateCategory
  zh: string
  en: string
}

export const STATION_SCENE_CATALOG: readonly StationSceneDefinition[] = [
  // System messages (7)
  { code: 'ACCOUNT_CREATED', category: 'SYSTEM', zh: '创建交易账户成功', en: 'Trading Account Created' },
  { code: 'DEPOSIT_SUCCESS', category: 'SYSTEM', zh: '存款成功', en: 'Deposit Succeeded' },
  { code: 'WITHDRAW_SUCCESS', category: 'SYSTEM', zh: '取款成功', en: 'Withdrawal Succeeded' },
  { code: 'CREDIT_IN_SUCCESS', category: 'SYSTEM', zh: '信用金入账成功', en: 'Credit In Succeeded' },
  { code: 'CREDIT_OUT_SUCCESS', category: 'SYSTEM', zh: '信用金扣除成功', en: 'Credit Out Succeeded' },
  { code: 'BALANCE_ADJUST_SUCCESS', category: 'SYSTEM', zh: '余额调整成功', en: 'Balance Adjusted' },
  { code: 'PRICE_ALERT_TRIGGERED', category: 'SYSTEM', zh: '触发价格预警', en: 'Price Alert Triggered' },
  // Trade notifications (20)
  { code: 'MARKET_OPEN_SUCCESS', category: 'TRADE', zh: '市价开仓成功', en: 'Market Open Succeeded' },
  { code: 'MARKET_OPEN_FAIL', category: 'TRADE', zh: '市价开仓失败', en: 'Market Open Failed' },
  { code: 'PENDING_ORDER_CREATE_SUCCESS', category: 'TRADE', zh: '新增挂单成功', en: 'Pending Order Placed' },
  { code: 'PENDING_ORDER_CREATE_FAIL', category: 'TRADE', zh: '新增挂单失败', en: 'Pending Order Failed' },
  { code: 'PENDING_ORDER_FILL_SUCCESS', category: 'TRADE', zh: '挂单成交成功', en: 'Pending Order Filled' },
  { code: 'PENDING_ORDER_FILL_FAIL', category: 'TRADE', zh: '挂单成交失败', en: 'Pending Order Fill Failed' },
  { code: 'MARGIN_CALL_NOTICE', category: 'TRADE', zh: '追加保证金通知', en: 'Margin Call Notice' },
  { code: 'FORCE_CLOSE_NOTICE', category: 'TRADE', zh: '强制平仓通知', en: 'Forced Liquidation Notice' },
  { code: 'CLOSE_POSITION_SUCCESS', category: 'TRADE', zh: '平仓成功', en: 'Position Closed' },
  { code: 'CLOSE_POSITION_FAIL', category: 'TRADE', zh: '平仓失败', en: 'Position Close Failed' },
  { code: 'DELIST_CLOSE_POSITION', category: 'TRADE', zh: '退市平仓', en: 'Delisting Close' },
  { code: 'OFFLINE_CLOSE_POSITION', category: 'TRADE', zh: '下架平仓', en: 'Instrument Removal Close' },
  { code: 'CONTEST_END_CLOSE_POSITION', category: 'TRADE', zh: '大赛结束平仓', en: 'Contest End Close' },
  { code: 'TAKE_PROFIT_FILLED', category: 'TRADE', zh: '止盈到价成交', en: 'Take Profit Executed' },
  { code: 'STOP_LOSS_FILLED', category: 'TRADE', zh: '止损到价成交', en: 'Stop Loss Executed' },
  { code: 'TPSL_UPDATE_SUCCESS', category: 'TRADE', zh: '设置止盈止损成功', en: 'TP/SL Updated' },
  { code: 'PENDING_ORDER_CANCEL_SUCCESS', category: 'TRADE', zh: '挂单取消成功', en: 'Pending Order Cancelled' },
  { code: 'PENDING_ORDER_CANCEL_FAIL', category: 'TRADE', zh: '挂单取消失败', en: 'Pending Order Cancel Failed' },
  { code: 'PENDING_ORDER_MODIFY_SUCCESS', category: 'TRADE', zh: '挂单修改成功', en: 'Pending Order Modified' },
  { code: 'PENDING_ORDER_MODIFY_FAIL', category: 'TRADE', zh: '挂单修改失败', en: 'Pending Order Modify Failed' }
] as const

export type PushPosition = 'MESSAGE_CENTER_ONLY' | 'APP_PUSH_ONLY' | 'BOTH'
export type PublishChannel = 'APP' | 'WEB' | 'PC'

export const PUBLISH_CHANNELS: readonly PublishChannel[] = ['APP', 'WEB', 'PC']

export function findStationScene(code?: string): StationSceneDefinition | undefined {
  if (!code) return undefined
  const normalized = code.trim().toUpperCase()
  return STATION_SCENE_CATALOG.find((item) => item.code === normalized || item.zh === code.trim() || item.en.toUpperCase() === normalized)
}

export function getStationSceneLabel(code?: string, locale = 'zh-CN'): string {
  const match = findStationScene(code)
  if (!match) return code || '--'
  return locale.startsWith('zh') ? match.zh : match.en
}

export function isOtherEmailType(code?: string): boolean {
  if (!code) return false
  const trimmed = code.trim()
  return EMAIL_TYPE_OTHER_CODES.has(trimmed) || EMAIL_TYPE_OTHER_CODES.has(trimmed.toUpperCase())
}

export function findConflictingEnabledTemplates<T extends EnabledTemplateCandidate>(
  existing: readonly T[],
  target: { id?: string | number; code?: string },
  kind: TemplateKind
): T[] {
  const code = target.code?.trim()
  if (!code) return []
  if (kind === 'email' && isOtherEmailType(code)) return []
  const targetId = target.id !== undefined && target.id !== null ? String(target.id) : ''
  return existing.filter((item) => {
    if (!item.sendSwitch) return false
    if (targetId && item.id !== undefined && item.id !== null && String(item.id) === targetId) return false
    return (item.code || '').trim().toUpperCase() === code.toUpperCase()
  })
}

export function validatePushChannelsAndPosition(
  channels?: readonly string[],
  pushPosition?: PushPosition,
  enabled?: boolean,
  title?: string,
  content?: string
): { valid: boolean; reason?: 'channel' | 'position' | 'content' } {
  if (!channels || channels.length === 0) return { valid: false, reason: 'channel' }
  if (!pushPosition || !['MESSAGE_CENTER_ONLY', 'APP_PUSH_ONLY', 'BOTH'].includes(pushPosition)) {
    return { valid: false, reason: 'position' }
  }
  if (enabled && (!title?.trim() || !content?.trim())) {
    return { valid: false, reason: 'content' }
  }
  return { valid: true }
}

export type EmailSendLifecycleStatus = 'DRAFT' | 'PENDING' | 'SENDING' | 'SUCCESS' | 'FAIL' | 'CANCELLED'

export type EmailSendAction = 'add' | 'view' | 'edit' | 'send' | 'schedule' | 'cancel' | 'delete' | 'refresh'

const EMAIL_STATUS_MATRIX: Record<EmailSendLifecycleStatus, readonly EmailSendAction[]> = {
  DRAFT: ['add', 'edit', 'send', 'schedule', 'delete', 'refresh'],
  PENDING: ['add', 'edit', 'send', 'schedule', 'cancel', 'delete', 'refresh'],
  SENDING: ['add', 'view', 'refresh'],
  SUCCESS: ['add', 'view', 'refresh'],
  FAIL: ['add', 'edit', 'send', 'schedule', 'refresh'],
  CANCELLED: ['add', 'view', 'delete', 'refresh']
}

export function normalizeEmailSendStatus(status?: string, immediateSend?: string): EmailSendLifecycleStatus {
  const raw = (status || '').trim().toUpperCase()
  if (raw === 'DRAFT') return 'DRAFT'
  if (raw === 'CANCELLED' || raw === 'CANCELED') return 'CANCELLED'
  if (raw === 'SUCCESS' || raw === 'SENT') return 'SUCCESS'
  if (raw === 'FAIL' || raw === 'FAILED') return 'FAIL'
  if (raw === 'PENDING' || raw === 'WAIT') return 'PENDING'
  if (raw === 'SENDING') return immediateSend === 'SCHEDULED' ? 'PENDING' : 'SENDING'
  return 'DRAFT'
}

export function getAllowedEmailSendActions(status?: string, immediateSend?: string): readonly EmailSendAction[] {
  return EMAIL_STATUS_MATRIX[normalizeEmailSendStatus(status, immediateSend)]
}

export function canCancelEmailSend(status?: string, immediateSend?: string): boolean {
  const normalized = normalizeEmailSendStatus(status, immediateSend)
  return normalized === 'PENDING' && immediateSend === 'SCHEDULED'
}

export const SOCIAL_PLATFORMS = [
  'WhatsAPP',
  'X',
  'Linkedin',
  'FaceBook',
  'Instagram',
  'Telegram',
  'Line',
  'Youtube',
  'Tiktok',
  'Snapchat',
  'Reddit'
] as const

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]

export type EmailHeaderFooterConfig = {
  backgroundImageUrl: string
  logoUrl: string
  themeMode: 'DARK' | 'LIGHT'
  footerBgColor: string
  appDownloads: { id: string; store: 'App Store' | 'Google Play'; url: string }[]
  socials: { platform: SocialPlatform; url: string }[]
  companyIntroByLang: Record<string, string>
  copyright: string
}

export const DEFAULT_EMAIL_HEADER_FOOTER: EmailHeaderFooterConfig = {
  backgroundImageUrl: '',
  logoUrl: '',
  themeMode: 'DARK',
  footerBgColor: '#14171F',
  appDownloads: [
    { id: 'app-store', store: 'App Store', url: '' },
    { id: 'google-play', store: 'Google Play', url: '' }
  ],
  socials: SOCIAL_PLATFORMS.slice(0, 5).map((platform) => ({ platform, url: '' })),
  companyIntroByLang: { 'en-US': '' },
  copyright: ''
}

export function validateEmailHeaderFooter(config: EmailHeaderFooterConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  if (!config.backgroundImageUrl.trim()) errors.push('backgroundImageUrl')
  if (!config.logoUrl.trim()) errors.push('logoUrl')
  if (config.appDownloads.length > 2) errors.push('appDownloads')
  const introEn = (config.companyIntroByLang['en-US'] || '').trim()
  if (!introEn || introEn.length > 2024) errors.push('companyIntroByLang.en-US')
  for (const [lang, intro] of Object.entries(config.companyIntroByLang)) {
    if (intro && intro.length > 2024) errors.push(`companyIntroByLang.${lang}`)
  }
  const copyright = config.copyright.trim()
  if (!copyright || copyright.length > 50) errors.push('copyright')
  return { valid: errors.length === 0, errors }
}
