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

const TRADE_INSTRUCTION_SET = new Set<string>(TRADE_INSTRUCTIONS)
const ORDER_TYPE_SET = new Set<string>(ORDER_TYPES)

export const DEFAULT_MANAGER_ALLOW_TRADE_REQUEST = true
export const DEFAULT_SYMBOL_GROUP_SCOPE = '*'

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
  symbolGroupScope?: string
  actionPermissions: ActionPermissionMatrix
}

export type ManagerApiKeyPayload = KeySettings & (({ type: 'MANAGER' } & ManagerPermissions) | ({ type: 'TRADING' } & TradingPermissions))

export type ManagerApiKeyRecord = ManagerApiKeyPayload & {
  id: string
  maskedKey: string
  createdBy?: string
  createdById?: string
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

export function normalizeManagerSymbolGroupScope(scope?: string): string {
  const trimmed = (scope ?? '').trim()
  return trimmed || DEFAULT_SYMBOL_GROUP_SCOPE
}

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

export function parseAccountIds(value?: string): string[] {
  if (!value?.trim()) return []
  return value.split(',').map((part) => part.trim())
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

const DEFAULT_ACCOUNT_GROUP_PATH_REGEX = /^(?:Real|Demo|Contest|Prop)(?:\/[^/!*,?\u0000-\u001f\u007f]+)+$/

export function isValidDefaultAccountGroup(value?: string): boolean {
  if (!value) return false
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > WILDCARD_MAX_LENGTH) return false
  if (!DEFAULT_ACCOUNT_GROUP_PATH_REGEX.test(trimmed)) return false
  return trimmed.split('/').every((segment) => {
    const part = segment.trim()
    return part.length > 0 && part !== '.' && part !== '..'
  })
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
  if (payload.type === 'MANAGER' || payload.accountGroupScope?.trim()) {
    const accountScopeCheck = validateApiKeyScopeExpression(payload.accountGroupScope, '交易账户（组）数据权限')
    if (!accountScopeCheck.valid) return accountScopeCheck
  }
  if (payload.type === 'MANAGER') {
    const symbolScope = normalizeManagerSymbolGroupScope(payload.symbolGroupScope)
    const symbolScopeCheck = validateApiKeyScopeExpression(symbolScope, '品种组数据权限')
    if (!symbolScopeCheck.valid) return symbolScopeCheck

    if (payload.restrictSpecificAccounts) {
      const allowed = parseAccountIds(payload.allowedAccountIds)
      const excluded = new Set(parseAccountIds(payload.excludedAccountIds))
      const hasEffectiveAllowed = allowed.some((id) => !excluded.has(id))
      if (!hasEffectiveAllowed) {
        return { valid: false, message: '仅允许指定账户时请填写至少一个未被排除的交易账户 ID' }
      }
    }
  } else {
    if (!isValidDefaultAccountGroup(payload.defaultAccountGroup)) {
      return { valid: false, message: '请选择一个有效的默认账户组，不支持通配符' }
    }
    if (
      !Array.isArray(payload.tradeInstructions) ||
      payload.tradeInstructions.length > TRADE_INSTRUCTIONS.length ||
      payload.tradeInstructions.some((item) => !TRADE_INSTRUCTION_SET.has(item))
    ) {
      return { valid: false, message: '交易指令包含无效选项' }
    }
    if (
      !Array.isArray(payload.orderTypes) ||
      payload.orderTypes.length > ORDER_TYPES.length ||
      payload.orderTypes.some((item) => !ORDER_TYPE_SET.has(item))
    ) {
      return { valid: false, message: '订单类型包含无效选项' }
    }
    if (payload.allowCreateAccount && !payload.accountGroupScope?.trim()) {
      return { valid: false, message: '允许开户时必须指定交易账户组' }
    }
  }

  const ipCheck = validateApiKeyIpWhitelist(payload.ipWhitelist)
  if (!ipCheck.valid) return ipCheck

  const webhookCheck = validateApiKeyWebhookUrl(payload.webhookUrl)
  if (!webhookCheck.valid) return webhookCheck

  return { valid: true }
}

export function formatCreatorDisplay(createdBy?: string, createdById?: string): string {
  const name = createdBy?.trim() || ''
  const id = createdById?.trim() || ''
  if (name && id) return `${name}（${id}）`
  if (name) return name
  if (id) return id
  return '-'
}

export function formatTradeInstructionLabel(value: string): string {
  return value.replace(/_/g, ' ')
}

export type ApiKeyToggleableColumnKey =
  | 'maskedKey'
  | 'accountGroupScope'
  | 'allowTradeRequest'
  | 'quoteScope'
  | 'allowedAccountIds'
  | 'excludedAccountIds'
  | 'tradeInstructions'
  | 'orderTypes'
  | 'ipWhitelist'
  | 'createdBy'
  | 'createdAt'
  | 'updatedAt'

export interface ApiKeyColumnOption {
  key: ApiKeyToggleableColumnKey
  label: string
  defaultVisible: boolean
}

const MANAGER_TOGGLEABLE_COLUMNS: readonly ApiKeyColumnOption[] = [
  { key: 'maskedKey', label: '密钥掩码', defaultVisible: true },
  { key: 'accountGroupScope', label: '交易账户（组）', defaultVisible: true },
  { key: 'allowTradeRequest', label: '允许交易（权限）', defaultVisible: true },
  { key: 'quoteScope', label: '品种组范围', defaultVisible: true },
  { key: 'ipWhitelist', label: 'IP 白名单', defaultVisible: true },
  { key: 'createdBy', label: '创建人', defaultVisible: true },
  { key: 'createdAt', label: '创建时间', defaultVisible: true },
  { key: 'updatedAt', label: '更新时间', defaultVisible: true }
]

const TRADING_TOGGLEABLE_COLUMNS: readonly ApiKeyColumnOption[] = [
  { key: 'maskedKey', label: '密钥掩码', defaultVisible: true },
  { key: 'accountGroupScope', label: '交易账户（组）', defaultVisible: true },
  { key: 'allowedAccountIds', label: '交易账户（ID）', defaultVisible: true },
  { key: 'excludedAccountIds', label: '排除账户（ID）', defaultVisible: true },
  { key: 'tradeInstructions', label: '交易指令', defaultVisible: true },
  { key: 'orderTypes', label: '订单类型', defaultVisible: true },
  { key: 'allowTradeRequest', label: '允许交易（权限）', defaultVisible: true },
  { key: 'quoteScope', label: '默认账户组（仅行情）', defaultVisible: true },
  { key: 'ipWhitelist', label: 'IP 白名单', defaultVisible: true },
  { key: 'createdBy', label: '创建人', defaultVisible: true },
  { key: 'createdAt', label: '创建时间', defaultVisible: true },
  { key: 'updatedAt', label: '更新时间', defaultVisible: true }
]

export function getToggleableColumnOptions(keyType: ManagerApiKeyType): readonly ApiKeyColumnOption[] {
  return keyType === 'TRADING' ? TRADING_TOGGLEABLE_COLUMNS : MANAGER_TOGGLEABLE_COLUMNS
}

export function getDefaultVisibleColumnKeys(keyType: ManagerApiKeyType): ApiKeyToggleableColumnKey[] {
  return getToggleableColumnOptions(keyType)
    .filter((option) => option.defaultVisible)
    .map((option) => option.key)
}

export function toggleVisibleColumnKey(
  current: readonly ApiKeyToggleableColumnKey[],
  key: ApiKeyToggleableColumnKey,
  visible: boolean
): ApiKeyToggleableColumnKey[] {
  const next = new Set(current)
  if (visible) {
    next.add(key)
  } else {
    next.delete(key)
  }
  return Array.from(next)
}

export interface AgentOpenApiUrls {
  proxyUrl: string
  gatewayPath: string
  whoamiUrl: string
}

export function buildAgentOpenApiUrls(origin?: string): AgentOpenApiUrls {
  const cleanOrigin = (origin ?? '').trim().replace(/\/+$/, '')
  return {
    proxyUrl: `${cleanOrigin}/api/agent/v1/openapi.json?basePath=/api`,
    gatewayPath: '/agent/v1/openapi.json',
    whoamiUrl: `${cleanOrigin}/api/agent/v1/whoami`
  }
}

export function buildAgentCurlExample(origin?: string, authMode: 'x-api-key' | 'bearer' = 'x-api-key'): string {
  const { whoamiUrl } = buildAgentOpenApiUrls(origin)
  const header = authMode === 'bearer' ? 'Authorization: Bearer lex_mk_YOUR_API_KEY' : 'X-API-Key: lex_mk_YOUR_API_KEY'
  return `curl -sS "${whoamiUrl}" \\\n  -H "${header}" \\\n  -H "Accept: application/json"`
}

export function buildAgentPythonExample(origin?: string): string {
  const { whoamiUrl } = buildAgentOpenApiUrls(origin)
  return [
    'import os',
    'import requests',
    '',
    `WHOAMI_URL = "${whoamiUrl}"`,
    'API_KEY = os.environ["LEX_API_KEY"]',
    '',
    'resp = requests.get(',
    '    WHOAMI_URL,',
    '    headers={"X-API-Key": API_KEY, "Accept": "application/json"},',
    '    timeout=10,',
    ')',
    'resp.raise_for_status()',
    'print(resp.json())'
  ].join('\n')
}

export interface GrantedPermissionSummaryItem {
  key: string
  label: string
  verbs: ApiKeyActionVerb[]
}

export interface GrantedPermissionSummary {
  totalModules: number
  grantedModules: number
  viewCount: number
  editCount: number
  items: GrantedPermissionSummaryItem[]
}

export function summarizeGrantedPermissions(matrix?: ActionPermissionMatrix): GrantedPermissionSummary {
  const normalized = normalizeActionPermissions(matrix ?? {})
  const items: GrantedPermissionSummaryItem[] = []
  let viewCount = 0
  let editCount = 0

  for (const def of ALL_ACTION_PERMISSIONS) {
    const verbs = normalized[def.key] ?? []
    if (verbs.length > 0) {
      items.push({ key: def.key, label: def.label, verbs })
      if (verbs.includes('VIEW')) viewCount += 1
      if (verbs.includes('EDIT')) editCount += 1
    }
  }

  return {
    totalModules: ALL_ACTION_PERMISSIONS.length,
    grantedModules: items.length,
    viewCount,
    editCount,
    items
  }
}
