export type AuditLogLevel = 'INFO' | 'WARN' | 'ERROR'

export type AuditLogCategory =
  | 'customer'
  | 'account'
  | 'trade'
  | 'symbol'
  | 'price'
  | 'funding'
  | 'message'
  | 'gateway'
  | 'route'
  | 'automation'
  | 'system'
  | 'other'

export type AuditTimePreset = 'today' | 'this_week' | 'this_month' | 'last_week' | 'last_month' | 'last_3_months'

export type AuditEntityKind = 'account' | 'group' | 'user' | 'order' | 'symbol'

export type AuditEntityPivot = {
  kind: AuditEntityKind
  label: string
  value: string
}

export type StructuredAuditLogItem = {
  id: string
  timestamp: string
  timestampMs: number
  level: AuditLogLevel
  category: AuditLogCategory
  source: string
  sourceIp?: string
  content: string
  rawContent: string
  prefixTarget: string
  belongAccount?: string
  belongGroup?: string
  belongUser?: string
  belongOrder?: string
  belongSymbol?: string
  requestUri?: string
  serviceId?: string
  method?: string
}

export type StructuredAuditFilter = {
  keyword?: string
  level?: 'ALL' | AuditLogLevel
  categories?: AuditLogCategory[]
  startDate?: string
  endDate?: string
}

export const AUDIT_LOG_CATEGORIES: ReadonlyArray<{
  key: AuditLogCategory
  zh: string
  tw: string
  en: string
  descriptionZh?: string
}> = [
  { key: 'customer', zh: '客户', tw: '客戶', en: 'Customer' },
  { key: 'account', zh: '账户', tw: '帳戶', en: 'Account' },
  { key: 'trade', zh: '交易', tw: '交易', en: 'Trade' },
  { key: 'symbol', zh: '品种', tw: '品種', en: 'Symbol' },
  { key: 'price', zh: '价格', tw: '價格', en: 'Price' },
  { key: 'funding', zh: '出入金', tw: '出入金', en: 'Funding' },
  { key: 'message', zh: '消息', tw: '消息', en: 'Message' },
  { key: 'gateway', zh: '网关', tw: '網關', en: 'Gateway' },
  { key: 'route', zh: '路由', tw: '路由', en: 'Route' },
  { key: 'automation', zh: '自动化', tw: '自動化', en: 'Automation' },
  {
    key: 'system',
    zh: '系统',
    tw: '系統',
    en: 'System',
    descriptionZh: '时间/假期/杠杆/安全/网络/角色/用户/设置/关于/更新'
  },
  { key: 'other', zh: '其他', tw: '其他', en: 'Other' }
] as const

/**
 * Only <= 3 months presets are permitted per `日志 hbn` spec.
 * `last_6_months` (近6月) and `all_time` (所有时间) are intentionally removed to prevent unbounded scans.
 */
export const AUDIT_TIME_PRESETS: ReadonlyArray<{
  key: AuditTimePreset
  zh: string
  tw: string
  en: string
}> = [
  { key: 'today', zh: '今天', tw: '今天', en: 'Today' },
  { key: 'this_week', zh: '当周', tw: '當週', en: 'This Week' },
  { key: 'this_month', zh: '当月', tw: '當月', en: 'This Month' },
  { key: 'last_week', zh: '上周', tw: '上週', en: 'Last Week' },
  { key: 'last_month', zh: '上月', tw: '上月', en: 'Last Month' },
  { key: 'last_3_months', zh: '近 3 月', tw: '近 3 月', en: 'Last 3 Months' }
] as const

export const MAX_AUDIT_RANGE_DAYS = 93

const MODULE_LABELS: Record<AuditLogCategory, string> = {
  customer: 'Customer',
  account: 'Account',
  trade: 'Trade',
  symbol: 'Symbol',
  price: 'Price',
  funding: 'Funding',
  message: 'Message',
  gateway: 'Gateway',
  route: 'Route',
  automation: 'Automation',
  system: 'System',
  other: 'Other'
}

function strOrUndefined(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined
  const s = String(value).trim()
  return s ? s : undefined
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

export function formatTimestampWithMs(raw?: string | number): { text: string; ms: number } {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const d = new Date(raw)
    return {
      ms: raw,
      text: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(
        d.getSeconds()
      )}.${pad3(d.getMilliseconds())}`
    }
  }
  const text = String(raw || '').trim()
  if (!text) {
    return { text: '--', ms: 0 }
  }
  // Already has milliseconds
  if (/\.\d{3}$/.test(text)) {
    const parsed = Date.parse(text.replace(' ', 'T'))
    return { text, ms: Number.isNaN(parsed) ? 0 : parsed }
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    const parsed = Date.parse(text.replace(' ', 'T'))
    return { text: `${text}.000`, ms: Number.isNaN(parsed) ? 0 : parsed }
  }
  const parsed = Date.parse(text)
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed)
    return {
      ms: parsed,
      text: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(
        d.getSeconds()
      )}.${pad3(d.getMilliseconds())}`
    }
  }
  return { text, ms: 0 }
}

/**
 * Determine prefix target strictly following left-to-right precedence:
 * belongAccount (账户) > belongGroup (账户组) > belongUser (客户) > belongOrder (订单) > belongSymbol (品种) > Module name
 */
export function resolveAuditPrefixTarget(entry: {
  belongAccount?: string
  belongGroup?: string
  belongUser?: string
  belongOrder?: string
  belongSymbol?: string
  category: AuditLogCategory
}): string {
  return (
    entry.belongAccount ||
    entry.belongGroup ||
    entry.belongUser ||
    entry.belongOrder ||
    entry.belongSymbol ||
    MODULE_LABELS[entry.category] ||
    'System'
  )
}

export function formatStructuredLogContent(prefixTarget: string, rawContent: string): string {
  const clean = String(rawContent || '').trim()
  if (!clean) return `[${prefixTarget}]: -`
  // Already formatted as [XXX]: YYY or [XXX]：YYY
  const existingPrefix = /^\[([^\]]+)\]\s*[:：]\s*(.*)$/.exec(clean)
  if (existingPrefix) {
    return `[${existingPrefix[1].trim()}]: ${existingPrefix[2].trim()}`
  }
  return `[${prefixTarget}]: ${clean}`
}

export function inferAuditCategory(record: Record<string, unknown>, fallbackKind?: string): AuditLogCategory {
  const explicit = strOrUndefined(record.type) || strOrUndefined(record.category)
  if (explicit) {
    const lower = explicit.toLowerCase()
    const directMap: Record<string, AuditLogCategory> = {
      customer: 'customer',
      client: 'customer',
      account: 'account',
      accountgroup: 'account',
      trade: 'trade',
      order: 'trade',
      position: 'trade',
      deal: 'trade',
      symbol: 'symbol',
      price: 'price',
      quote: 'price',
      kline: 'price',
      funding: 'funding',
      payment: 'funding',
      deposit: 'funding',
      withdrawal: 'funding',
      message: 'message',
      email: 'message',
      sms: 'message',
      gateway: 'gateway',
      route: 'route',
      router: 'route',
      automation: 'automation',
      system: 'system',
      other: 'other'
    }
    if (directMap[lower]) return directMap[lower]
  }

  if (fallbackKind === 'sms' || fallbackKind === 'email') return 'message'

  const rawUri = (strOrUndefined(record.requestUri) || '').replace(/^\/api\/trade-[a-z]+\//i, '/')
  const haystack = [rawUri, strOrUndefined(record.title), strOrUndefined(record.content), strOrUndefined(record.exceptionName)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (/(gateway|hedge|\/fix\/|onezero|primexm|网关)/.test(haystack)) return 'gateway'
  if (/(\broute\b|router|routing|路由)/.test(haystack)) return 'route'
  if (/(automation|auto-rule|自动化)/.test(haystack)) return 'automation'
  if (/(holiday|systemset|\/time\b|version|\brole\b|manager|firewall|license|假期|服务器时间|版本|角色|用户|系统|设置)/.test(haystack)) {
    return 'system'
  }
  if (/(deposit|withdraw|payment|funding|exchange|出入金|存款|取款|充值|支付)/.test(haystack)) return 'funding'
  if (/(kline|quote|price|ticker|报价|行情|k线)/.test(haystack)) return 'price'
  if (/(symbol|品种|类别)/.test(haystack)) return 'symbol'
  if (/(\border\b|orders|position|deal|close|pending|订单|持仓|挂单|平仓|成交)/.test(haystack)) return 'trade'
  if (/(accountgroup|account|账户|账号|账户组)/.test(haystack)) return 'account'
  if (/(client|customer|kyc|客户)/.test(haystack)) return 'customer'
  if (/(email|sms|message|station|notify|邮件|短信|站内信|消息)/.test(haystack)) return 'message'
  return 'other'
}

export function inferAuditLevel(record: Record<string, unknown>, fallbackKind?: string): AuditLogLevel {
  const raw = (strOrUndefined(record.level) || strOrUndefined(record.logLevel) || '').toUpperCase()
  if (raw === 'ERROR' || raw === 'FATAL' || raw === 'ERR') return 'ERROR'
  if (raw === 'WARN' || raw === 'WARNING') return 'WARN'
  if (raw === 'INFO' || raw === 'NORMAL') return 'INFO'
  if (fallbackKind === 'system-error' || record.exceptionName || record.stackTrace) return 'ERROR'
  const text = `${strOrUndefined(record.title) || ''} ${strOrUndefined(record.content) || ''}`.toLowerCase()
  if (/(error|exception|failed|fail|reject|失败|异常|错误)/.test(text)) return 'ERROR'
  if (/(warn|delay|timeout|retry|margin call|警告|延迟|超时)/.test(text)) return 'WARN'
  return 'INFO'
}

/**
 * Extract structured entity identifiers from explicit belong_* fields or inline log text/params.
 */
export function extractAuditEntities(
  record: Record<string, unknown>,
  text: string
): {
  belongAccount?: string
  belongGroup?: string
  belongUser?: string
  belongOrder?: string
  belongSymbol?: string
} {
  let belongAccount = strOrUndefined(record.belong_account) || strOrUndefined(record.belongAccount) || strOrUndefined(record.accountId)
  let belongGroup = strOrUndefined(record.belong_group) || strOrUndefined(record.belongGroup) || strOrUndefined(record.groupCode)
  let belongUser = strOrUndefined(record.belong_user) || strOrUndefined(record.belongUser) || strOrUndefined(record.clientId)
  let belongOrder = strOrUndefined(record.belong_order) || strOrUndefined(record.belongOrder) || strOrUndefined(record.orderId)
  let belongSymbol = strOrUndefined(record.belong_symbol) || strOrUndefined(record.belongSymbol) || strOrUndefined(record.symbol)

  const combined = `${text} ${strOrUndefined(record.params) || ''}`

  if (!belongAccount) {
    const bracketAccount = /^\[(\d{4,12})\]\s*[:：]/.exec(text.trim())
    const paramAccount = /(?:accountId|account|账户)[=:\s#"]+([A-Za-z0-9_-]{4,20})/i.exec(combined)
    belongAccount = bracketAccount?.[1] || paramAccount?.[1]
  }
  if (!belongOrder) {
    const hashOrder = /#(\d{3,16})\b/.exec(combined)
    const paramOrder = /(?:orderId|dealId|positionId|订单)[=:\s#"]+([A-Za-z0-9_-]{3,24})/i.exec(combined)
    belongOrder = hashOrder?.[1] || paramOrder?.[1]
  }
  if (!belongGroup) {
    const paramGroup = /(?:groupCode|accountGroup|group|账户组)[=:\s"]+([A-Za-z0-9_/*-]{2,32})/i.exec(combined)
    belongGroup = paramGroup?.[1]
  }
  if (!belongUser) {
    const paramUser = /(?:clientId|userId|customerId|客户)[=:\s#"]+([A-Za-z0-9_-]{3,24})/i.exec(combined)
    belongUser = paramUser?.[1]
  }
  if (!belongSymbol) {
    const paramSymbol = /(?:symbol|品种)[=:\s"]+([A-Z0-9._/-]{3,20})/.exec(combined)
    const inlineFx = /\b([A-Z]{6}(?:\.[a-zA-Z0-9]+)?|XAUUSD|XAGUSD|BTCUSD|ETHUSD)\b/.exec(text)
    belongSymbol = paramSymbol?.[1] || inlineFx?.[1]
  }

  return { belongAccount, belongGroup, belongUser, belongOrder, belongSymbol }
}

export function getEntityPivots(item: StructuredAuditLogItem): AuditEntityPivot[] {
  const pivots: AuditEntityPivot[] = []
  if (item.belongAccount) pivots.push({ kind: 'account', label: '账户', value: item.belongAccount })
  if (item.belongGroup) pivots.push({ kind: 'group', label: '账户组', value: item.belongGroup })
  if (item.belongUser) pivots.push({ kind: 'user', label: '客户', value: item.belongUser })
  if (item.belongOrder) pivots.push({ kind: 'order', label: '订单', value: item.belongOrder })
  if (item.belongSymbol) pivots.push({ kind: 'symbol', label: '品种', value: item.belongSymbol })
  return pivots
}

function extractRawContent(record: Record<string, unknown>): string {
  const direct = strOrUndefined(record.content) || strOrUndefined(record.title) || strOrUndefined(record.exceptionName)
  if (direct) return direct
  if (record.logData) {
    try {
      const parsed = JSON.parse(String(record.logData)) as { description?: unknown }
      if (parsed.description) return String(parsed.description)
    } catch {
      return String(record.logId || '')
    }
  }
  return strOrUndefined(record.requestUri) || '-'
}

export function parseStructuredLog(record: Record<string, unknown>, fallbackKind?: string, index = 0): StructuredAuditLogItem {
  const rawContent = extractRawContent(record)
  const category = inferAuditCategory(record, fallbackKind)
  const level = inferAuditLevel(record, fallbackKind)
  const entities = extractAuditEntities(record, rawContent)
  const prefixTarget = resolveAuditPrefixTarget({ ...entities, category })
  const content = formatStructuredLogContent(prefixTarget, rawContent)
  const ts = formatTimestampWithMs((record.timestamp as string | number | undefined) ?? (record.createTime as string | number | undefined))
  const source =
    strOrUndefined(record.source) ||
    strOrUndefined(record.createBy) ||
    strOrUndefined(record.sendChannel) ||
    strOrUndefined(record.serviceId) ||
    'System'
  const sourceIp = strOrUndefined(record.source_ip) || strOrUndefined(record.sourceIp) || strOrUndefined(record.remoteIp)

  return {
    id: strOrUndefined(record.id) || `log-${index + 1}`,
    timestamp: ts.text,
    timestampMs: ts.ms,
    level,
    category,
    source,
    sourceIp,
    content,
    rawContent,
    prefixTarget,
    ...entities,
    requestUri: strOrUndefined(record.requestUri),
    serviceId: strOrUndefined(record.serviceId),
    method: strOrUndefined(record.method)
  }
}

export function filterStructuredLogs(logs: readonly StructuredAuditLogItem[], filter: StructuredAuditFilter): StructuredAuditLogItem[] {
  const kw = String(filter.keyword || '')
    .trim()
    .toLowerCase()
  const categories = filter.categories && filter.categories.length > 0 ? new Set(filter.categories) : null

  return [...logs]
    .filter((item) => {
      if (filter.level && filter.level !== 'ALL' && item.level !== filter.level) return false
      if (categories && !categories.has(item.category)) return false
      if (kw) {
        const searchable = [
          item.content,
          item.rawContent,
          item.source,
          item.sourceIp,
          item.belongAccount,
          item.belongGroup,
          item.belongUser,
          item.belongOrder,
          item.belongSymbol
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!searchable.includes(kw)) return false
      }
      return true
    })
    .sort((a, b) => b.timestampMs - a.timestampMs)
}

/**
 * Resolve one of the 6 allowed <=3-month presets into [YYYY-MM-DD, YYYY-MM-DD].
 */
export function resolveAuditTimePresetRange(preset: AuditTimePreset, now: Date = new Date()): [string, string] {
  const fmt = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  if (preset === 'today') {
    const s = fmt(today)
    return [s, s]
  }
  if (preset === 'this_week') {
    const dayOfWeek = today.getDay() // 0 = Sun
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - diffToMonday)
    return [fmt(start), fmt(today)]
  }
  if (preset === 'last_week') {
    const dayOfWeek = today.getDay()
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1
    const thisMonday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - diffToMonday)
    const lastMonday = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 7)
    const lastSunday = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 1)
    return [fmt(lastMonday), fmt(lastSunday)]
  }
  if (preset === 'this_month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
    return [fmt(start), fmt(today)]
  }
  if (preset === 'last_month') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    const end = new Date(today.getFullYear(), today.getMonth(), 0)
    return [fmt(start), fmt(end)]
  }
  // last_3_months
  const start = new Date(today.getFullYear(), today.getMonth() - 3, today.getDate())
  return [fmt(start), fmt(today)]
}

/**
 * Validate custom date range does not exceed 3 months (MAX_AUDIT_RANGE_DAYS = 93 days).
 */
export function validateAuditDateRange(startDate: string, endDate: string): { valid: boolean; message?: string } {
  const startMs = Date.parse(`${startDate}T00:00:00Z`)
  const endMs = Date.parse(`${endDate}T00:00:00Z`)
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { valid: false, message: '日期格式无效' }
  }
  if (endMs < startMs) {
    return { valid: false, message: '结束日期不能早于开始日期' }
  }
  const diffDays = Math.round((endMs - startMs) / (86400 * 1000)) + 1
  if (diffDays > MAX_AUDIT_RANGE_DAYS) {
    return { valid: false, message: '日志查询时间范围不能超过近 3 个月' }
  }
  return { valid: true }
}

export function formatCopyLine(item: Pick<StructuredAuditLogItem, 'timestamp' | 'source' | 'content'>): string {
  return `${item.timestamp}, ${item.source}, ${item.content}`
}

function escapeCsvCell(value: string): string {
  const text = String(value ?? '')
  // Guard formula injection if cell begins with =, +, -, @
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

/**
 * Build RFC-4180 CSV matching prototype spec columns: 时间,等级,类别,来源,内容
 */
export function buildAuditLogCsv(items: readonly StructuredAuditLogItem[], locale: 'zh-CN' | 'zh-TW' | 'en-US' = 'zh-CN'): string {
  const levelMap: Record<AuditLogLevel, Record<'zh-CN' | 'zh-TW' | 'en-US', string>> = {
    INFO: { 'zh-CN': '普通', 'zh-TW': '普通', 'en-US': 'Info' },
    WARN: { 'zh-CN': '警告', 'zh-TW': '警告', 'en-US': 'Warning' },
    ERROR: { 'zh-CN': '错误', 'zh-TW': '錯誤', 'en-US': 'Error' }
  }
  const catMap = new Map(AUDIT_LOG_CATEGORIES.map((c) => [c.key, locale === 'en-US' ? c.en : locale === 'zh-TW' ? c.tw : c.zh]))
  const header =
    locale === 'en-US'
      ? ['Time', 'Level', 'Category', 'Source', 'Content']
      : locale === 'zh-TW'
      ? ['時間', '等級', '類別', '來源', '內容']
      : ['时间', '等级', '类别', '来源', '内容']

  const rows = items.map((item) => [
    escapeCsvCell(item.timestamp),
    escapeCsvCell(levelMap[item.level][locale]),
    escapeCsvCell(catMap.get(item.category) || item.category),
    escapeCsvCell(item.sourceIp ? `${item.source} (${item.sourceIp})` : item.source),
    escapeCsvCell(item.content)
  ])

  return [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}
