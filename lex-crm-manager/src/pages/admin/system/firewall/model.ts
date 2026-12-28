export type FirewallAction = 'ALLOW' | 'DENY' | 'ALWAYS_ALLOW'

export type FirewallScope = 'CLIENT' | 'ADMIN' | 'ALL'

export type FirewallRuleStatus = 'ACTIVE' | 'PENDING_ADD' | 'PENDING_UPDATE' | 'PENDING_DELETE'

export interface FirewallRuleRecord {
  id: string
  action: FirewallAction
  scope: FirewallScope
  ipExpression: string
  remark?: string
  status: FirewallRuleStatus
  enabled: boolean
  deleted?: boolean
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
}

export interface FirewallRulePayload {
  action: FirewallAction
  scope: FirewallScope
  ipExpression: string
  remark?: string
  enabled?: boolean
}

export interface FirewallConfigOverview {
  currentIp?: string
  blockMessage: string
  pendingChangeCount: number
  lastAppliedAt?: string
}

export interface FirewallValidationResult {
  valid: boolean
  code?: 'EMPTY' | 'INVALID_FORMAT' | 'INVALID_OCTET' | 'INVALID_CIDR' | 'INVALID_RANGE' | 'REMARK_TOO_LONG'
  message?: string
  normalized?: string
  rangeStart?: number
  rangeEnd?: number
}

export interface SelfLockoutCheckResult {
  lockedOut: boolean
  reason?: string
  matchedRuleId?: string
  matchedAction?: FirewallAction
}

export const FIREWALL_ACTION_META: Readonly<Record<FirewallAction, { label: string; color: string; description: string }>> = {
  ALWAYS_ALLOW: {
    label: '始终允许',
    color: 'green',
    description: '最高优先级放行，不受其他拒绝或白名单规则拦截'
  },
  ALLOW: {
    label: '允许',
    color: 'blue',
    description: '加入允许名单；当存在允许规则时，未命中的非始终允许 IP 将被拦截'
  },
  DENY: {
    label: '拒绝',
    color: 'red',
    description: '明确拦截匹配的 IP 访问（低于“始终允许”优先级）'
  }
}

export const FIREWALL_SCOPE_META: Readonly<Record<FirewallScope, { label: string; color: string }>> = {
  CLIENT: { label: '客户端', color: 'cyan' },
  ADMIN: { label: '管理端', color: 'purple' },
  ALL: { label: '全部端', color: 'geekblue' }
}

export const FIREWALL_RULE_STATUS_META: Readonly<Record<FirewallRuleStatus, { label: string; color: string }>> = {
  ACTIVE: { label: '已生效', color: 'success' },
  PENDING_ADD: { label: '待新增（未应用）', color: 'processing' },
  PENDING_UPDATE: { label: '待变更（未应用）', color: 'warning' },
  PENDING_DELETE: { label: '待删除（未应用）', color: 'error' }
}

export const DEFAULT_FIREWALL_BLOCK_MESSAGE = '您的 IP 地址已被系统防火墙限制访问，请联系管理员处理。'
export const FIREWALL_REMARK_MAX_LENGTH = 256
export const FIREWALL_BLOCK_MESSAGE_MAX_LENGTH = 500

const STRICT_OCTET_REGEX = /^(?:0|[1-9]\d{0,2})$/

export function parseIpv4ToInt(ip: string): number | null {
  const trimmed = ip.trim()
  const parts = trimmed.split('.')
  if (parts.length !== 4) return null

  let result = 0
  for (const part of parts) {
    if (!STRICT_OCTET_REGEX.test(part)) return null
    const value = Number(part)
    if (!Number.isInteger(value) || value < 0 || value > 255) return null
    result = result * 256 + value
  }
  return result >>> 0
}

export function intToIpv4(value: number): string {
  const unsigned = value >>> 0
  return [(unsigned >>> 24) & 255, (unsigned >>> 16) & 255, (unsigned >>> 8) & 255, unsigned & 255].join('.')
}

export function validateFirewallIpExpression(rawInput: string): FirewallValidationResult {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { valid: false, code: 'EMPTY', message: '请输入 IPv4 地址、CIDR 网段或末段范围' }
  }

  // 1. CIDR format: a.b.c.d/prefix (0..32)
  if (trimmed.includes('/')) {
    const segments = trimmed.split('/')
    if (segments.length !== 2) {
      return { valid: false, code: 'INVALID_CIDR', message: 'CIDR 格式无效，应为例如 192.168.1.0/24' }
    }
    const [ipPart, prefixPart] = segments
    const baseInt = parseIpv4ToInt(ipPart)
    if (baseInt === null) {
      return { valid: false, code: 'INVALID_OCTET', message: 'CIDR 中的 IPv4 地址不合法' }
    }
    if (!/^(?:0|[1-9]\d?)$/.test(prefixPart)) {
      return { valid: false, code: 'INVALID_CIDR', message: 'CIDR 前缀长度必须为 0-32 的整数' }
    }
    const prefix = Number(prefixPart)
    if (prefix < 0 || prefix > 32) {
      return { valid: false, code: 'INVALID_CIDR', message: 'CIDR 前缀长度必须在 0 到 32 之间' }
    }
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0
    const rangeStart = (baseInt & mask) >>> 0
    const rangeEnd = prefix === 0 ? 0xffffffff : (rangeStart | (~mask >>> 0)) >>> 0
    return {
      valid: true,
      normalized: `${ipPart.trim()}/${prefix}`,
      rangeStart,
      rangeEnd
    }
  }

  // 2. Last-octet range format: a.b.c.x-y (0 <= x < y <= 255)
  if (trimmed.includes('-')) {
    const octets = trimmed.split('.')
    if (octets.length !== 4) {
      return { valid: false, code: 'INVALID_RANGE', message: 'IP 范围仅支持 IPv4 末段区间，例如 192.168.1.10-50' }
    }
    for (let i = 0; i < 3; i += 1) {
      if (!STRICT_OCTET_REGEX.test(octets[i]) || Number(octets[i]) > 255) {
        return { valid: false, code: 'INVALID_OCTET', message: 'IP 范围前三段必须为 0-255 的合法数字' }
      }
    }
    const rangeParts = octets[3].split('-')
    if (rangeParts.length !== 2 || !STRICT_OCTET_REGEX.test(rangeParts[0]) || !STRICT_OCTET_REGEX.test(rangeParts[1])) {
      return { valid: false, code: 'INVALID_RANGE', message: '末段范围格式无效，示例：192.168.1.10-50' }
    }
    const startOctet = Number(rangeParts[0])
    const endOctet = Number(rangeParts[1])
    if (startOctet < 0 || startOctet > 255 || endOctet < 0 || endOctet > 255) {
      return { valid: false, code: 'INVALID_OCTET', message: '末段起始与结束值必须在 0-255 之间' }
    }
    if (startOctet >= endOctet) {
      return { valid: false, code: 'INVALID_RANGE', message: '末段范围起始值必须小于结束值' }
    }
    const prefixIp = `${octets[0]}.${octets[1]}.${octets[2]}`
    const rangeStart = parseIpv4ToInt(`${prefixIp}.${startOctet}`)!
    const rangeEnd = parseIpv4ToInt(`${prefixIp}.${endOctet}`)!
    return {
      valid: true,
      normalized: `${prefixIp}.${startOctet}-${endOctet}`,
      rangeStart,
      rangeEnd
    }
  }

  // 3. Single IPv4
  const singleInt = parseIpv4ToInt(trimmed)
  if (singleInt === null) {
    return {
      valid: false,
      code: 'INVALID_FORMAT',
      message: 'IP 格式不正确，支持单个 IPv4（如 192.168.1.1）、CIDR（如 192.168.1.0/24）或末段范围（如 192.168.1.10-50）'
    }
  }
  return {
    valid: true,
    normalized: trimmed,
    rangeStart: singleInt,
    rangeEnd: singleInt
  }
}

export function isIpMatchingExpression(ip: string, expression: string): boolean {
  const ipInt = parseIpv4ToInt(ip)
  if (ipInt === null) return false
  const parsed = validateFirewallIpExpression(expression)
  if (!parsed.valid || parsed.rangeStart === undefined || parsed.rangeEnd === undefined) {
    return false
  }
  return ipInt >= parsed.rangeStart && ipInt <= parsed.rangeEnd
}

export function ruleAppliesToAdmin(scope: FirewallScope): boolean {
  return scope === 'ADMIN' || scope === 'ALL'
}

/**
 * Evaluates whether the effective admin-scope rule set (after applying a candidate change or full table)
 * would lock out the administrator's current IP.
 *
 * Evaluation precedence:
 * 1. ALWAYS_ALLOW matching current IP -> allowed (never locked out)
 * 2. DENY matching current IP -> locked out
 * 3. If at least one ALLOW rule exists for ADMIN/ALL scope, current IP must match at least one ALLOW rule
 *    otherwise default-deny locks out the admin.
 */
export function checkSelfIpLockout(currentIp: string | undefined, effectiveRules: readonly FirewallRuleRecord[]): SelfLockoutCheckResult {
  if (!currentIp || parseIpv4ToInt(currentIp) === null) {
    return { lockedOut: false }
  }

  const adminRules = effectiveRules.filter(
    (rule) => rule.enabled !== false && rule.deleted !== true && rule.status !== 'PENDING_DELETE' && ruleAppliesToAdmin(rule.scope)
  )

  const alwaysAllowMatch = adminRules.find((rule) => rule.action === 'ALWAYS_ALLOW' && isIpMatchingExpression(currentIp, rule.ipExpression))
  if (alwaysAllowMatch) {
    return {
      lockedOut: false,
      matchedRuleId: alwaysAllowMatch.id,
      matchedAction: 'ALWAYS_ALLOW'
    }
  }

  const denyMatch = adminRules.find((rule) => rule.action === 'DENY' && isIpMatchingExpression(currentIp, rule.ipExpression))
  if (denyMatch) {
    return {
      lockedOut: true,
      matchedRuleId: denyMatch.id,
      matchedAction: 'DENY',
      reason: `当前管理端 IP（${currentIp}）命中拒绝规则 ${denyMatch.ipExpression}，应用后将导致自己无法访问后台`
    }
  }

  const allowRules = adminRules.filter((rule) => rule.action === 'ALLOW')
  if (allowRules.length > 0) {
    const allowMatch = allowRules.find((rule) => isIpMatchingExpression(currentIp, rule.ipExpression))
    if (!allowMatch) {
      return {
        lockedOut: true,
        reason: `已启用管理端“允许”白名单规则，但当前 IP（${currentIp}）不在允许列表中，应用后将被锁定。请先添加当前 IP 为“始终允许”或“允许”。`
      }
    }
    return {
      lockedOut: false,
      matchedRuleId: allowMatch.id,
      matchedAction: 'ALLOW'
    }
  }

  return { lockedOut: false }
}

export function simulateRuleCandidateLockout(
  currentIp: string | undefined,
  existingRules: readonly FirewallRuleRecord[],
  candidate: FirewallRulePayload & { id?: string }
): SelfLockoutCheckResult {
  const simulatedRule: FirewallRuleRecord = {
    id: candidate.id || '__candidate__',
    action: candidate.action,
    scope: candidate.scope,
    ipExpression: candidate.ipExpression,
    remark: candidate.remark,
    enabled: candidate.enabled ?? true,
    status: candidate.id ? 'PENDING_UPDATE' : 'PENDING_ADD'
  }
  const merged = candidate.id
    ? existingRules.map((item) => (item.id === candidate.id ? simulatedRule : item))
    : [...existingRules, simulatedRule]
  return checkSelfIpLockout(currentIp, merged)
}

export function countPendingFirewallChanges(rules: readonly FirewallRuleRecord[]): number {
  return rules.filter((rule) => rule.status !== 'ACTIVE').length
}
