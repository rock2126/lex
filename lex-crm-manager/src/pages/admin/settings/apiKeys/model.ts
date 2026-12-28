import { parseWildcardExpression, WILDCARD_MAX_LENGTH } from '@/utils/wildcard'

export type ManagerApiKeyType = 'MANAGER' | 'TRADING'

export type ManagerApiKeyStatus = 'ENABLED' | 'DISABLED'

export type ApiKeyActionVerb = 'VIEW' | 'EDIT'

export interface ActionPermissionDef {
  key: string
  label: string
  supportsEdit: boolean
}

export const READ_WRITE_ACTION_PERMISSIONS: readonly ActionPermissionDef[] = [
  { key: 'customer', label: '客户', supportsEdit: true },
  { key: 'account', label: '账户', supportsEdit: true },
  { key: 'accountGroup', label: '账户组', supportsEdit: true },
  { key: 'symbol', label: '品种', supportsEdit: true },
  { key: 'symbolGroup', label: '品种组', supportsEdit: true },
  { key: 'openAccountSetting', label: '开户设置', supportsEdit: true },
  { key: 'order', label: '订单', supportsEdit: true },
  { key: 'realtimeQuote', label: '实时报价', supportsEdit: true },
  { key: 'historyQuote', label: '历史报价', supportsEdit: true },
  { key: 'corporateAction', label: '权息数据', supportsEdit: true }
]

export const READ_ONLY_ACTION_PERMISSIONS: readonly ActionPermissionDef[] = [
  { key: 'funding', label: '出入金', supportsEdit: false },
  { key: 'timeSetting', label: '时间', supportsEdit: false },
  { key: 'holiday', label: '假期', supportsEdit: false },
  { key: 'leverage', label: '杠杆', supportsEdit: false },
  { key: 'gateway', label: '网关', supportsEdit: false },
  { key: 'routing', label: '路由', supportsEdit: false },
  { key: 'automation', label: '自动化', supportsEdit: false },
  { key: 'security', label: '安全', supportsEdit: false }
]

export const ALL_ACTION_PERMISSIONS: readonly ActionPermissionDef[] = [...READ_WRITE_ACTION_PERMISSIONS, ...READ_ONLY_ACTION_PERMISSIONS]

export type ActionPermissionMatrix = Record<string, ApiKeyActionVerb[]>

export const TRADE_INSTRUCTIONS = ['OPEN', 'CLOSE', 'CLOSE_BY', 'CLOSE_PARTIAL', 'PENDING', 'CANCEL_PENDING', 'MODIFY'] as const
export const ORDER_TYPES = ['BUY', 'BUYLIMIT', 'BUYSTOP', 'SELL', 'SELLLIMIT', 'SELLSTOP'] as const

export interface TradingPermissions {
  defaultAccountGroup: string
  tradeInstructions: (typeof TRADE_INSTRUCTIONS)[number][]
  orderTypes: (typeof ORDER_TYPES)[number][]
  allowCreateAccount: boolean
}

interface KeySettings {
  name: string
  status: ManagerApiKeyStatus
  remark?: string
  accountGroupScope: string
  allowedAccountIds?: string
  excludedAccountIds?: string
  ipWhitelist: string[]
  webhookUrl?: string
}

interface ManagerPermissions {
  allowTradeRequest: boolean
  restrictSpecificAccounts: boolean
  symbolGroupScope: string
  actionPermissions: ActionPermissionMatrix
}

export type ManagerApiKeyPayload = KeySettings & (({ type: 'MANAGER' } & ManagerPermissions) | ({ type: 'TRADING' } & TradingPermissions))

export type ManagerApiKeyRecord = ManagerApiKeyPayload & {
  id: string
  maskedKey: string
  createdBy?: string
  createdAt?: string
  updatedAt?: string
}

export interface ManagerApiKeyCreateResult {
  record: ManagerApiKeyRecord
  /** One-time plaintext API key secret; must NEVER be stored in localStorage/sessionStorage. */
  apiKeySecret: string
}

export interface ApiKeyValidationResult {
  valid: boolean
  message?: string
  invalidItems?: string[]
}

export const API_KEY_NAME_MAX_LENGTH = 256
export const API_KEY_REMARK_MAX_LENGTH = 256

export function createDefaultActionPermissions(): ActionPermissionMatrix {
  const matrix: ActionPermissionMatrix = {}
  for (const item of ALL_ACTION_PERMISSIONS) {
    matrix[item.key] = item.supportsEdit ? ['VIEW', 'EDIT'] : ['VIEW']
  }
  return matrix
}

/**
 * Normalize matrix: if EDIT is checked, VIEW must also be present; read-only modules cannot carry EDIT.
 */
export function normalizeActionPermissions(input: ActionPermissionMatrix): ActionPermissionMatrix {
  const normalized: ActionPermissionMatrix = {}
  for (const def of ALL_ACTION_PERMISSIONS) {
    const raw = Array.isArray(input[def.key]) ? input[def.key] : []
    const hasEdit = def.supportsEdit && raw.includes('EDIT')
    const hasView = raw.includes('VIEW') || hasEdit
    const verbs: ApiKeyActionVerb[] = []
    if (hasView) verbs.push('VIEW')
    if (hasEdit) verbs.push('EDIT')
    normalized[def.key] = verbs
  }
  return normalized
}

const STRICT_OCTET_REGEX = /^(?:0|[1-9]\d{0,2})$/

function isValidIpv4(ip: string): boolean {
  const parts = ip.trim().split('.')
  if (parts.length !== 4) return false
  return parts.every((part) => {
    if (!STRICT_OCTET_REGEX.test(part)) return false
    const num = Number(part)
    return num >= 0 && num <= 255
  })
}

export function isValidCidrEntry(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/')
    if (parts.length !== 2) return false
    const [ipPart, prefixPart] = parts
    if (!isValidIpv4(ipPart)) return false
    if (!/^(?:0|[1-9]\d?)$/.test(prefixPart)) return false
    const prefix = Number(prefixPart)
    return prefix >= 0 && prefix <= 32
  }
  return isValidIpv4(trimmed)
}

export function parseIpWhitelistInput(input: string | readonly string[]): string[] {
  const rawList: readonly string[] = typeof input === 'string' ? input.split(/[\n,;]+/) : input
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of rawList) {
    const trimmed = String(item).trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    result.push(trimmed)
  }
  return result
}

export function validateApiKeyIpWhitelist(input: string | readonly string[]): ApiKeyValidationResult {
  const entries = parseIpWhitelistInput(input)
  if (entries.length === 0) {
    return { valid: true }
  }
  const invalidItems = entries.filter((entry) => !isValidCidrEntry(entry))
  if (invalidItems.length > 0) {
    return {
      valid: false,
      invalidItems,
      message: `以下 IP / CIDR 白名单格式无效：${invalidItems.join('、')}（示例：192.168.0.1/24 或 203.0.113.10）`
    }
  }
  return { valid: true }
}

export function validateApiKeyScopeExpression(expression: string, label: string): ApiKeyValidationResult {
  const trimmed = expression.trim()
  if (!trimmed) {
    return { valid: false, message: `${label}不能为空（可使用 * 匹配全部）` }
  }
  const parsed = parseWildcardExpression(trimmed, WILDCARD_MAX_LENGTH)
  if (parsed.errors.length > 0) {
    return {
      valid: false,
      message: `${label}表达式无效：${parsed.errors[0].message}`
    }
  }
  return { valid: true }
}

const PRIVATE_OR_LOOPBACK_HOST_PATTERNS = [
  /(^|\.)localhost\.?$/i,
  /^(?:0|10|127|169\.254|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.[\d.]+$/,
  /^\[/
]

export function validateApiKeyWebhookUrl(url: string | undefined): ApiKeyValidationResult {
  const trimmed = (url ?? '').trim()
  if (!trimmed) {
    return { valid: true }
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { valid: false, message: 'Webhook URL 格式无效，请输入完整的 https:// 或 http:// 地址' }
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, message: 'Webhook URL 仅支持 https:// 或 http:// 协议' }
  }
  if (!parsed.hostname) {
    return { valid: false, message: 'Webhook URL 必须包含有效域名或主机地址' }
  }
  if (parsed.username || parsed.password || parsed.hash || parsed.port === '0' || trimmed.length > 1024) {
    return { valid: false, message: 'Webhook URL 最多 1024 个字符，禁止包含用户信息、片段或无效端口' }
  }
  if (PRIVATE_OR_LOOPBACK_HOST_PATTERNS.some((pattern) => pattern.test(parsed.hostname))) {
    return { valid: false, message: 'Webhook URL 请使用公网域名或公网 IPv4 地址' }
  }
  return { valid: true }
}

export function validAccountIds(value?: string): boolean {
  if (!value?.trim()) return true
  return (
    value.length <= 65535 &&
    value.split(',').every((part) => {
      const id = part.trim()
      return /^[1-9]\d{0,18}$/.test(id) && (id.length < 19 || id <= '9223372036854775807')
    })
  )
}

export function validateManagerApiKeyPayload(payload: ManagerApiKeyPayload): ApiKeyValidationResult {
  const name = payload.name.trim()
  if (!name) {
    return { valid: false, message: 'API Key 名称不能为空' }
  }
  if (name.length > API_KEY_NAME_MAX_LENGTH) {
    return { valid: false, message: `API Key 名称不能超过 ${API_KEY_NAME_MAX_LENGTH} 个字符` }
  }
  if (payload.remark && payload.remark.length > API_KEY_REMARK_MAX_LENGTH) {
    return { valid: false, message: `备注不能超过 ${API_KEY_REMARK_MAX_LENGTH} 个字符` }
  }
  if (!validAccountIds(payload.allowedAccountIds) || !validAccountIds(payload.excludedAccountIds)) {
    return { valid: false, message: '交易账户 ID 必须使用英文逗号分隔的正整数' }
  }
  if (payload.type === 'MANAGER' || payload.accountGroupScope) {
    const accountScopeCheck = validateApiKeyScopeExpression(payload.accountGroupScope, '交易账户（组）数据权限')
    if (!accountScopeCheck.valid) return accountScopeCheck
  }
  if (payload.type === 'MANAGER') {
    const symbolScopeCheck = validateApiKeyScopeExpression(payload.symbolGroupScope, '品种组数据权限')
    if (!symbolScopeCheck.valid) return symbolScopeCheck
  } else {
    if (!payload.defaultAccountGroup || /[!*?,]/.test(payload.defaultAccountGroup)) {
      return { valid: false, message: '请选择一个有效的默认账户组，不支持通配符' }
    }
    if (payload.allowCreateAccount && !payload.accountGroupScope) {
      return { valid: false, message: '允许开户时必须指定交易账户组' }
    }
  }

  const ipCheck = validateApiKeyIpWhitelist(payload.ipWhitelist)
  if (!ipCheck.valid) return ipCheck

  const webhookCheck = validateApiKeyWebhookUrl(payload.webhookUrl)
  if (!webhookCheck.valid) return webhookCheck

  return { valid: true }
}
