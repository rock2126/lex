import Big from 'big.js'

import { escapeCsvCell } from '../../../utils/filteredCsv'

// ============================================================================
// 1. Data Masking (Phone incl. 7-digit, Email, IPv4, IPv6)
// ============================================================================

export function hasMaskAsterisk(value?: string | null): boolean {
  return typeof value === 'string' && value.includes('*')
}

/**
 * Masks phone numbers:
 * - Already masked values containing `*` are returned as-is.
 * - >= 8 digits: keep first 3 and last 4, mask middle with `*` (at least 4 stars if len >= 8, or exact middle).
 * - 7 digits (V1.0.0 delta): mask middle digits while keeping first 2 and last 2 (e.g. `1234567` -> `12***67`).
 * - 4..6 digits: keep first 1 and last 1, mask middle.
 * - <= 3 digits: mask with `***`.
 */
export function maskPhone(raw?: string | null): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (trimmed.includes('*')) return trimmed

  const digitsOnly = trimmed.replace(/\D/g, '')
  if (digitsOnly.length === 0) return trimmed

  if (digitsOnly.length >= 8) {
    const head = digitsOnly.slice(0, 3)
    const tail = digitsOnly.slice(-4)
    const stars = '*'.repeat(Math.max(4, digitsOnly.length - 7))
    return `${head}${stars}${tail}`
  }

  if (digitsOnly.length === 7) {
    return `${digitsOnly.slice(0, 2)}***${digitsOnly.slice(-2)}`
  }

  if (digitsOnly.length >= 4) {
    return `${digitsOnly.slice(0, 1)}${'*'.repeat(digitsOnly.length - 2)}${digitsOnly.slice(-1)}`
  }

  return '*'.repeat(digitsOnly.length)
}

/**
 * Masks email addresses (`前一后一` before `@`):
 * e.g. `alex@example.com` -> `a**x@example.com`, `ab@example.com` -> `a*@example.com`, `a@example.com` -> `*@example.com`.
 */
export function maskEmail(raw?: string | null): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed || trimmed.includes('*')) return trimmed
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 0) return trimmed

  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex)
  if (local.length === 1) return `*${domain}`
  if (local.length === 2) return `${local[0]}*${domain}`
  return `${local[0]}${'*'.repeat(local.length - 2)}${local[local.length - 1]}${domain}`
}

/**
 * Masks IPv4 (`a.b.*.*`) and IPv6 (`seg1:seg2:****`).
 */
export function maskIp(raw?: string | null): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed || trimmed.includes('*')) return trimmed

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':')
    if (parts.length >= 2) {
      return `${parts[0]}:${parts[1]}:****`
    }
    return '****'
  }

  const ipv4Parts = trimmed.split('.')
  if (ipv4Parts.length === 4) {
    return `${ipv4Parts[0]}.${ipv4Parts[1]}.*.*`
  }

  return trimmed
}

export function validateUnmaskedReplacement(
  nextValue: string | undefined,
  originalValue: string | undefined,
  kind: 'phone' | 'email'
): { valid: boolean; changed: boolean; message?: string } {
  const next = (nextValue || '').trim()
  const original = (originalValue || '').trim()
  if (!next) return { valid: true, changed: false }
  if (next === original) return { valid: true, changed: false }
  if (hasMaskAsterisk(next)) {
    return {
      valid: false,
      changed: true,
      message: '修改时请填写完整的新号码或邮箱，不能包含 *'
    }
  }
  if (kind === 'phone' && !/^[0-9]{7,15}$/.test(next)) {
    return { valid: false, changed: true, message: '手机号码格式不正确（7-15位数字）' }
  }
  if (kind === 'email' && !/^[^@*\s]+@[^@*\s]+\.[^@*\s]+$/.test(next)) {
    return { valid: false, changed: true, message: '邮箱格式不正确' }
  }
  return { valid: true, changed: true }
}

// ============================================================================
// 2. Customer & Account Status State Machine + 7-Day Cooling-Off + Expiry
// ============================================================================

export type CustomerStatusCode = 'ENABLE' | 'DISABLED' | 'PENDING_CLOSURE' | 'CLOSED'
export type AccountLifecycleStatus = 'ENABLE' | 'DISABLED' | 'EXPIRED' | 'CLOSED' | 'FOLLOW'
export type AccountTypeCode = 'REAL' | 'DEMO' | 'CONTEST' | 'PROP'
export type AccountExpiryBasis = 'LAST_VISIT' | 'REGISTERED' | 'LAST_TRADE'

export const COOLING_OFF_DAYS = 7
export const SYSTEM_USER_ID = '000000'
export const DEFAULT_HNW_THRESHOLD_USD = '10000'

export const REAL_CLOSE_REASONS = [
  { value: 'NOT_TRADING', label: '不想交易了' },
  { value: 'TOO_MANY_ACCOUNTS', label: '账号太多' },
  { value: 'BAD_EXPERIENCE', label: '平台体验不好' },
  { value: 'OTHER', label: '其它' }
] as const

export type RealCloseReasonCode = (typeof REAL_CLOSE_REASONS)[number]['value']

export function resolveCustomerStatus(client?: {
  closureId?: string
  userInfo?: { status?: number; isDeleted?: number }
}): CustomerStatusCode {
  if (!client) return 'DISABLED'
  if (Number(client.userInfo?.isDeleted || 0) !== 0) return 'CLOSED'
  if (client.closureId) return 'PENDING_CLOSURE'
  return client.userInfo?.status === 1 ? 'ENABLE' : 'DISABLED'
}

export function canOpenTradeAccountForClient(client?: {
  id?: string
  closureId?: string
  userInfo?: { status?: number; isDeleted?: number }
}): { allowed: boolean; status: CustomerStatusCode; reason?: string } {
  const status = resolveCustomerStatus(client)
  if (!client?.id) {
    return { allowed: false, status, reason: '缺少客户标识' }
  }
  if (status === 'ENABLE') {
    return { allowed: true, status }
  }
  const reasonMap: Record<Exclude<CustomerStatusCode, 'ENABLE'>, string> = {
    DISABLED: '客户已禁用，不可新开交易账户',
    PENDING_CLOSURE: '客户注销中（7天冷静期），不可新开交易账户',
    CLOSED: '客户已注销，不可新开交易账户'
  }
  return { allowed: false, status, reason: reasonMap[status] }
}

export function resolveAccountType(account: { accountType?: string; isSimulate?: boolean; groupName?: string }): AccountTypeCode {
  const raw = (account.accountType || '').toUpperCase()
  if (raw === 'REAL' || raw === 'DEMO' || raw === 'CONTEST' || raw === 'PROP') {
    return raw
  }
  const groupUpper = (account.groupName || '').toUpperCase()
  if (groupUpper.includes('CONTEST')) return 'CONTEST'
  if (groupUpper.includes('PROP')) return 'PROP'
  return account.isSimulate ? 'DEMO' : 'REAL'
}

/**
 * Customer closure pre-check (proto_core rule #9):
 * Allowed only when customer has NO active or disabled non-Demo accounts
 * (Demo, Expired, or Closed accounts are permitted; Demo accounts are closed together).
 */
export function canRequestCustomerClosure(
  accounts: ReadonlyArray<{ id?: string; status?: string; accountType?: string; isSimulate?: boolean; groupName?: string }>
): { allowed: boolean; blockingAccountIds: string[]; demoAccountIdsToClose: string[]; reason?: string } {
  const blockingAccountIds: string[] = []
  const demoAccountIdsToClose: string[] = []

  for (const acc of accounts) {
    const id = String(acc.id || '')
    const status = (acc.status || '').toUpperCase()
    const type = resolveAccountType(acc)
    if (status === 'EXPIRED' || status === 'CLOSED') continue
    if (type === 'DEMO') {
      if (id) demoAccountIdsToClose.push(id)
    } else {
      if (id) blockingAccountIds.push(id)
    }
  }

  if (blockingAccountIds.length > 0) {
    return {
      allowed: false,
      blockingAccountIds,
      demoAccountIdsToClose,
      reason: `存在未注销的非模拟交易账户（${blockingAccountIds.join(', ')}），无法申请销户`
    }
  }

  return {
    allowed: true,
    blockingAccountIds,
    demoAccountIdsToClose
  }
}

export interface CoolingOffEvaluation {
  inCoolingOff: boolean
  canRevoke: boolean
  canComplete: boolean
  deadlineIso: string
  remainingMs: number
}

export function evaluateCoolingOff(
  requestedAtIso: string,
  nowIso: string = new Date().toISOString(),
  coolingDays: number = COOLING_OFF_DAYS
): CoolingOffEvaluation {
  const requestedMs = Date.parse(requestedAtIso)
  const nowMs = Date.parse(nowIso)
  if (!Number.isFinite(requestedMs) || !Number.isFinite(nowMs)) {
    return {
      inCoolingOff: true,
      canRevoke: true,
      canComplete: false,
      deadlineIso: requestedAtIso,
      remainingMs: 0
    }
  }
  const deadlineMs = requestedMs + coolingDays * 24 * 60 * 60 * 1000
  const remainingMs = Math.max(0, deadlineMs - nowMs)
  const inCoolingOff = nowMs < deadlineMs
  return {
    inCoolingOff,
    canRevoke: inCoolingOff,
    canComplete: !inCoolingOff,
    deadlineIso: new Date(deadlineMs).toISOString(),
    remainingMs
  }
}

/**
 * Account expiry evaluation supporting Demo / Real / Contest / Prop (Conflict #9)
 * across all 3 bases: LAST_VISIT (default), REGISTERED, LAST_TRADE.
 */
export function isAccountExpired(
  basis: AccountExpiryBasis,
  timestamps: { createTime?: string; lastVisitedTime?: string; lastTradeTime?: string },
  validityDays: number | undefined,
  nowIso: string = new Date().toISOString()
): { expired: boolean; anchorTime?: string; expireAtIso?: string } {
  if (!validityDays || validityDays <= 0) {
    return { expired: false }
  }
  const anchor =
    basis === 'REGISTERED'
      ? timestamps.createTime
      : basis === 'LAST_TRADE'
      ? timestamps.lastTradeTime || timestamps.createTime
      : timestamps.lastVisitedTime || timestamps.createTime

  if (!anchor) return { expired: false }
  const anchorMs = Date.parse(anchor)
  const nowMs = Date.parse(nowIso)
  if (!Number.isFinite(anchorMs) || !Number.isFinite(nowMs)) {
    return { expired: false, anchorTime: anchor }
  }
  const expireMs = anchorMs + validityDays * 24 * 60 * 60 * 1000
  return {
    expired: nowMs >= expireMs,
    anchorTime: anchor,
    expireAtIso: new Date(expireMs).toISOString()
  }
}

export interface BatchAccountValidationResult {
  allowed: boolean
  accountType?: AccountTypeCode
  actionableIds: string[]
  skippedIds: string[]
  requiresReason: boolean
  nonZeroBalanceIds: string[]
  error?: string
}

export function validateBatchAccountAction(
  accounts: ReadonlyArray<{
    id: string
    status?: string
    accountType?: string
    isSimulate?: boolean
    groupName?: string
    money?: string | number
  }>,
  action: 'ENABLE' | 'DISABLE' | 'CLOSE',
  options?: { closeReason?: RealCloseReasonCode | ''; customReason?: string }
): BatchAccountValidationResult {
  if (accounts.length === 0) {
    return {
      allowed: false,
      actionableIds: [],
      skippedIds: [],
      requiresReason: false,
      nonZeroBalanceIds: [],
      error: '请至少选择一个交易账户'
    }
  }

  const types = new Set(accounts.map((item) => resolveAccountType(item)))
  if (types.size > 1) {
    return {
      allowed: false,
      actionableIds: [],
      skippedIds: [],
      requiresReason: false,
      nonZeroBalanceIds: [],
      error: '账户类型不同，无法批量操作'
    }
  }

  const accountType = Array.from(types)[0]
  const actionableIds: string[] = []
  const skippedIds: string[] = []
  const nonZeroBalanceIds: string[] = []

  for (const acc of accounts) {
    const status = (acc.status || '').toUpperCase()
    const isFinal = status === 'EXPIRED' || status === 'CLOSED'
    if (isFinal) {
      skippedIds.push(acc.id)
      continue
    }
    if (action === 'ENABLE' && status === 'ENABLE') {
      skippedIds.push(acc.id)
      continue
    }
    if (action === 'DISABLE' && status === 'DISABLED') {
      skippedIds.push(acc.id)
      continue
    }
    actionableIds.push(acc.id)
    if (action === 'CLOSE' && acc.money !== undefined && acc.money !== null && !safeBig(acc.money).eq(0)) {
      nonZeroBalanceIds.push(acc.id)
    }
  }

  const requiresReason = action === 'CLOSE' && accountType === 'REAL'
  if (requiresReason) {
    if (!options?.closeReason) {
      return {
        allowed: false,
        accountType,
        actionableIds,
        skippedIds,
        requiresReason,
        nonZeroBalanceIds,
        error: '请选择注销原因'
      }
    }
    if (options.closeReason === 'OTHER' && (options.customReason || '').length > 100) {
      return {
        allowed: false,
        accountType,
        actionableIds,
        skippedIds,
        requiresReason,
        nonZeroBalanceIds,
        error: '自定义注销原因最多 100 个字符'
      }
    }
  }

  return {
    allowed: actionableIds.length > 0,
    accountType,
    actionableIds,
    skippedIds,
    requiresReason,
    nonZeroBalanceIds,
    error: actionableIds.length === 0 ? '所选账户均已处于目标状态或终态' : undefined
  }
}

export interface TransferGroupValidation {
  allowed: boolean
  hardBlockReason?: string
  warnings: string[]
}

export function validateTransferGroup(
  accounts: ReadonlyArray<{
    id: string
    currencyUnit?: string
    accountType?: string
    isSimulate?: boolean
    groupName?: string
    orderMode?: string
  }>,
  targetGroup: {
    id: string
    groupName?: string
    currencyUnit?: string
    isSimulate?: boolean
    accountType?: string
    orderMode?: string
    supportedSymbols?: string[]
  },
  openPositionSymbols: readonly string[] = [],
  isAlsoChangingStatus = false
): TransferGroupValidation {
  if (isAlsoChangingStatus) {
    return {
      allowed: false,
      hardBlockReason: '禁止同时修改账户状态与转组，请分开操作',
      warnings: []
    }
  }
  if (accounts.length === 0) {
    return { allowed: false, hardBlockReason: '请选择需要转组的账户', warnings: [] }
  }

  const sourceTypes = new Set(accounts.map((a) => resolveAccountType(a)))
  if (sourceTypes.size > 1) {
    return {
      allowed: false,
      hardBlockReason: '账户类型不同，无法批量转组',
      warnings: []
    }
  }

  const targetCurrency = (targetGroup.currencyUnit || '').toUpperCase()
  const mismatchedCurrency = accounts.filter((a) => (a.currencyUnit || '').toUpperCase() !== targetCurrency)
  if (mismatchedCurrency.length > 0) {
    return {
      allowed: false,
      hardBlockReason: `目标账户组币种（${targetCurrency}）与所选账户币种不一致，无法转组`,
      warnings: []
    }
  }

  const warnings: string[] = []
  const targetType = resolveAccountType(targetGroup)
  const sourceType = Array.from(sourceTypes)[0]
  if (sourceType !== targetType) {
    warnings.push(`账户类型将从 ${sourceType} 变更为 ${targetType}`)
  }

  if (targetGroup.orderMode && accounts.some((a) => a.orderMode && a.orderMode !== targetGroup.orderMode)) {
    warnings.push(`账户仓位模式与目标组（${targetGroup.orderMode}）不一致`)
  }

  if (targetGroup.supportedSymbols && targetGroup.supportedSymbols.length > 0 && openPositionSymbols.length > 0) {
    const allowedSet = new Set(targetGroup.supportedSymbols.map((s) => s.toUpperCase()))
    const missing = openPositionSymbols.filter((sym) => !allowedSet.has(sym.toUpperCase()))
    if (missing.length > 0) {
      warnings.push(`目标组不包含当前持仓品种（${missing.join(', ')}），转入后将无法操作且盈亏显示为 --`)
    }
  }

  return { allowed: true, warnings }
}

/**
 * Prototype sorting rule (`客户详情`):
 * Real accounts pinned first, then Contest / Demo / Prop alphabetically,
 * ties broken by createTime ascending.
 */
export function sortClientAccounts<
  T extends { id?: string | number; accountType?: string; isSimulate?: boolean; groupName?: string; createTime?: string }
>(accounts: readonly T[]): T[] {
  const rank = (acc: T): number => {
    const type = resolveAccountType(acc)
    if (type === 'REAL') return 0
    if (type === 'CONTEST') return 1
    if (type === 'DEMO') return 2
    return 3
  }
  return [...accounts].sort((a, b) => {
    const rankDiff = rank(a) - rank(b)
    if (rankDiff !== 0) return rankDiff
    const tA = a.createTime || ''
    const tB = b.createTime || ''
    if (tA !== tB) return tA.localeCompare(tB)
    return String(a.id || '').localeCompare(String(b.id || ''))
  })
}

// ============================================================================
// 3. Balance Adjustments (11 types), Withdrawal Cap, Confirm Code & Passwords
// ============================================================================

export type BalanceAdjustmentType =
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'CREDIT_IN'
  | 'CREDIT_OUT'
  | 'COMMISSION'
  | 'INTEREST'
  | 'TAX'
  | 'DIVIDEND'
  | 'BONUS'
  | 'CHARGE'
  | 'CORRECTION'

export interface BalanceAdjustmentMeta {
  code: BalanceAdjustmentType
  labelZh: string
  labelEn: string
  nonNegativeOnly: boolean
  defaultDirection: 'IN' | 'OUT' | 'SIGNED'
  backendType: 'DEPOSIT' | 'WITHDRAWAL'
  defaultRemark: string
}

export const BALANCE_ADJUSTMENT_TYPES: readonly BalanceAdjustmentMeta[] = [
  {
    code: 'DEPOSIT',
    labelZh: 'Deposit（入金）',
    labelEn: 'Deposit',
    nonNegativeOnly: true,
    defaultDirection: 'IN',
    backendType: 'DEPOSIT',
    defaultRemark: 'Deposit'
  },
  {
    code: 'WITHDRAWAL',
    labelZh: 'Withdraw（出金）',
    labelEn: 'Withdraw',
    nonNegativeOnly: true,
    defaultDirection: 'OUT',
    backendType: 'WITHDRAWAL',
    defaultRemark: 'Withdrawal'
  },
  {
    code: 'CREDIT_IN',
    labelZh: 'Credit In（信用入金）',
    labelEn: 'Credit In',
    nonNegativeOnly: true,
    defaultDirection: 'IN',
    backendType: 'DEPOSIT',
    defaultRemark: 'Credit In'
  },
  {
    code: 'CREDIT_OUT',
    labelZh: 'Credit Out（信用出金）',
    labelEn: 'Credit Out',
    nonNegativeOnly: true,
    defaultDirection: 'OUT',
    backendType: 'WITHDRAWAL',
    defaultRemark: 'Credit Out'
  },
  {
    code: 'COMMISSION',
    labelZh: 'Commission（手续费）',
    labelEn: 'Commission',
    nonNegativeOnly: false,
    defaultDirection: 'SIGNED',
    backendType: 'DEPOSIT',
    defaultRemark: 'Commission'
  },
  {
    code: 'INTEREST',
    labelZh: 'Interest（利息）',
    labelEn: 'Interest',
    nonNegativeOnly: false,
    defaultDirection: 'SIGNED',
    backendType: 'DEPOSIT',
    defaultRemark: 'Interest'
  },
  {
    code: 'TAX',
    labelZh: 'Tax（税费）',
    labelEn: 'Tax',
    nonNegativeOnly: false,
    defaultDirection: 'SIGNED',
    backendType: 'WITHDRAWAL',
    defaultRemark: 'Tax'
  },
  {
    code: 'DIVIDEND',
    labelZh: 'Dividend（股息分红）',
    labelEn: 'Dividend',
    nonNegativeOnly: false,
    defaultDirection: 'SIGNED',
    backendType: 'DEPOSIT',
    defaultRemark: 'Dividend'
  },
  {
    code: 'BONUS',
    labelZh: 'Bonus（赠金）',
    labelEn: 'Bonus',
    nonNegativeOnly: false,
    defaultDirection: 'SIGNED',
    backendType: 'DEPOSIT',
    defaultRemark: 'Bonus'
  },
  {
    code: 'CHARGE',
    labelZh: 'Charge（费用）',
    labelEn: 'Charge',
    nonNegativeOnly: false,
    defaultDirection: 'SIGNED',
    backendType: 'WITHDRAWAL',
    defaultRemark: 'Charge'
  },
  {
    code: 'CORRECTION',
    labelZh: 'Correction（冲正）',
    labelEn: 'Correction',
    nonNegativeOnly: false,
    defaultDirection: 'SIGNED',
    backendType: 'DEPOSIT',
    defaultRemark: 'Correction'
  }
] as const

export const DEFAULT_BALANCE_REMARKS = ['Deposit', 'Withdrawal', 'Credit In', 'Credit Out'] as const

export function safeBig(value?: string | number | null, fallback = '0'): Big {
  if (value === undefined || value === null || value === '') return new Big(fallback)
  try {
    return new Big(String(value).trim())
  } catch {
    return new Big(fallback)
  }
}

/**
 * Withdrawal cap (Conflict #4 resolved):
 * Max withdrawable = min(balance, freeMargin) clamped at >= 0.
 */
export function calculateWithdrawalCap(balance: string, freeMargin: string, decimals = 2): string {
  const bal = safeBig(balance)
  const free = safeBig(freeMargin)
  if (bal.lte(0) || free.lte(0)) {
    return new Big(0).toFixed(decimals)
  }
  const cap = bal.gt(free) ? free : bal
  return cap.round(decimals, Big.roundDown).toFixed(decimals)
}

export function validateBalanceAdjustment(params: {
  type: BalanceAdjustmentType
  amount: string
  balance: string
  freeMargin: string
  credit?: string
  scale?: number
  skipMarginCheck?: boolean
}): { valid: boolean; signedAmount?: string; maxAllowed?: string; message?: string } {
  const scale = params.scale ?? 2
  const meta = BALANCE_ADJUSTMENT_TYPES.find((item) => item.code === params.type)
  if (!meta) return { valid: false, message: '不支持的余额调整类型' }

  const raw = (params.amount || '').trim()
  if (!/^-?\d{1,16}(?:\.\d{1,8})?$/.test(raw)) {
    return { valid: false, message: '请输入有效金额（最多 8 位小数）' }
  }

  const parsed = safeBig(raw)
  if (parsed.eq(0)) {
    return { valid: false, message: '调整金额不能为 0' }
  }
  if (meta.nonNegativeOnly && parsed.lt(0)) {
    return { valid: false, message: `${meta.labelEn} 不允许输入负数` }
  }

  const rounded = parsed.round(scale, Big.roundHalfUp)
  if (params.type === 'WITHDRAWAL') {
    const cap = calculateWithdrawalCap(params.balance, params.freeMargin, scale)
    if (!params.skipMarginCheck && rounded.gt(safeBig(cap))) {
      return {
        valid: false,
        maxAllowed: cap,
        message: `出金金额不能超过最大可取金额 ${cap}（min(余额, 可用保证金)）`
      }
    }
    return { valid: true, signedAmount: rounded.times(-1).toFixed(scale), maxAllowed: cap }
  }

  if (params.type === 'CREDIT_OUT') {
    const creditVal = safeBig(params.credit ?? '0')
    const maxCredit = creditVal.gt(0) ? creditVal.round(scale, Big.roundDown).toFixed(scale) : new Big(0).toFixed(scale)
    if (!params.skipMarginCheck && rounded.gt(safeBig(maxCredit))) {
      return {
        valid: false,
        maxAllowed: maxCredit,
        message: `Credit Out 金额不能超过当前信用金 ${maxCredit}`
      }
    }
    return { valid: true, signedAmount: rounded.times(-1).toFixed(scale), maxAllowed: maxCredit }
  }

  if (meta.defaultDirection === 'IN') {
    return { valid: true, signedAmount: rounded.toFixed(scale) }
  }

  return { valid: true, signedAmount: rounded.toFixed(scale) }
}

export function roundPreDepositAmount(amount: string, scale = 2): string {
  return safeBig(amount).round(scale, Big.roundHalfUp).toFixed(scale)
}

/**
 * Validates and normalizes an optional decimal price string (up to 16 decimal places) using big.js.
 * Empty/whitespace returns `{ valid: true, value: undefined }`; non-numeric or <= 0 fails closed.
 */
export function parseOptionalPrice(raw?: string): { valid: boolean; value?: string; message?: string } {
  const trimmed = (raw || '').trim()
  if (!trimmed) return { valid: true, value: undefined }
  if (!/^\d+(?:\.\d{1,16})?$/.test(trimmed)) {
    return { valid: false, message: '请输入有效的正数价格（最多 16 位小数）' }
  }
  try {
    const parsed = new Big(trimmed)
    if (parsed.lte(0)) {
      return { valid: false, message: '价格必须大于 0' }
    }
    return { valid: true, value: parsed.toFixed() }
  } catch {
    return { valid: false, message: '请输入有效的正数价格（最多 16 位小数）' }
  }
}

const CONFIRM_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const CONFIRM_LOWER = 'abcdefghijkmnopqrstuvwxyz'
const CONFIRM_DIGITS = '23456789'
const CONFIRM_ALL = CONFIRM_UPPER + CONFIRM_LOWER + CONFIRM_DIGITS

export function generateConfirmCode(length = 8, rng: () => number = Math.random): string {
  const safeLen = Math.max(4, length)
  const chars: string[] = [
    CONFIRM_UPPER[Math.floor(rng() * CONFIRM_UPPER.length)],
    CONFIRM_LOWER[Math.floor(rng() * CONFIRM_LOWER.length)],
    CONFIRM_DIGITS[Math.floor(rng() * CONFIRM_DIGITS.length)]
  ]
  while (chars.length < safeLen) {
    chars.push(CONFIRM_ALL[Math.floor(rng() * CONFIRM_ALL.length)])
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = chars[i]
    chars[i] = chars[j]
    chars[j] = tmp
  }
  return chars.join('')
}

export function verifyConfirmCode(input: string, expected: string): boolean {
  return Boolean(expected) && input === expected
}

const PWD_SPECIAL = '@#$%^&*!?'

export function generateAccountPassword(length = 8, rng: () => number = Math.random): string {
  const safeLen = Math.max(8, length)
  const pool = CONFIRM_UPPER + CONFIRM_LOWER + CONFIRM_DIGITS + PWD_SPECIAL
  const chars: string[] = [
    CONFIRM_UPPER[Math.floor(rng() * CONFIRM_UPPER.length)],
    CONFIRM_LOWER[Math.floor(rng() * CONFIRM_LOWER.length)],
    CONFIRM_DIGITS[Math.floor(rng() * CONFIRM_DIGITS.length)],
    PWD_SPECIAL[Math.floor(rng() * PWD_SPECIAL.length)]
  ]
  while (chars.length < safeLen) {
    chars.push(pool[Math.floor(rng() * pool.length)])
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = chars[i]
    chars[i] = chars[j]
    chars[j] = tmp
  }
  return chars.join('')
}

export function buildDefaultAccountName(clientName?: string, rng: () => number = Math.random): string {
  const trimmed = (clientName || '').trim()
  if (trimmed) return trimmed
  return `Guest${generateConfirmCode(8, rng)}`
}

// ============================================================================
// 4. Advanced Filter (17+ Criteria, AND across types / OR within type, 10 Presets)
// ============================================================================

export type AdvancedFilterField =
  | 'idOrName'
  | 'country'
  | 'accountGroup'
  | 'status'
  | 'currency'
  | 'leverage'
  | 'openTime'
  | 'balance'
  | 'equity'
  | 'credit'
  | 'usedMargin'
  | 'freeMargin'
  | 'marginLevel'
  | 'floatingPnl'
  | 'totalPnl'
  | 'todayClosedPnl'
  | 'swap'
  | 'commission'

export type AdvancedFilterOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'between'

export interface AdvancedFilterCriterionMeta {
  field: AdvancedFilterField
  labelZh: string
  kind: 'text' | 'multi' | 'wildcard' | 'dateRange' | 'numeric'
  operators: readonly AdvancedFilterOperator[]
}

export const ADVANCED_FILTER_CRITERIA: readonly AdvancedFilterCriterionMeta[] = [
  { field: 'idOrName', labelZh: 'ID/名称', kind: 'text', operators: ['eq', 'neq'] },
  { field: 'country', labelZh: '国籍', kind: 'multi', operators: ['eq', 'neq'] },
  { field: 'accountGroup', labelZh: '账户组', kind: 'wildcard', operators: ['eq', 'neq'] },
  { field: 'status', labelZh: '状态', kind: 'multi', operators: ['eq', 'neq'] },
  { field: 'currency', labelZh: '货币', kind: 'multi', operators: ['eq', 'neq'] },
  { field: 'leverage', labelZh: '杠杆', kind: 'text', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'openTime', labelZh: '开户时间', kind: 'dateRange', operators: ['between', 'gte', 'lte'] },
  { field: 'balance', labelZh: '余额', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'equity', labelZh: '净值', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'credit', labelZh: '信用', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'usedMargin', labelZh: '占用保证金', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'freeMargin', labelZh: '可用保证金', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'marginLevel', labelZh: '保证金水平%', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'floatingPnl', labelZh: '浮动盈亏', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'totalPnl', labelZh: '总盈亏', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'todayClosedPnl', labelZh: '当日已平仓盈亏', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'swap', labelZh: '隔夜利息', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
  { field: 'commission', labelZh: '手续费', kind: 'numeric', operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] }
] as const

export interface AdvancedFilterCondition {
  id: string
  field: AdvancedFilterField
  operator: AdvancedFilterOperator
  value: string
  valueTo?: string
}

/**
 * One field group: 1 primary condition + up to 2 sub-conditions combined with OR.
 * Different field groups are combined with AND.
 */
export interface AdvancedFilterGroup {
  field: AdvancedFilterField
  primary: AdvancedFilterCondition
  subConditions: AdvancedFilterCondition[]
}

export interface SavedFilterPreset {
  id: string
  name: string
  groups: AdvancedFilterGroup[]
  updatedAt: string
}

export const MAX_FILTER_PRESETS = 10
export const MAX_PRESET_NAME_LENGTH = 100
export const MAX_SUB_CONDITIONS_PER_FIELD = 2
export const ACCOUNT_FILTER_PRESETS_STORAGE_KEY = 'vts.crm.account.advancedFilters.v1'

export interface FilterableAccountRecord {
  id: string
  name?: string
  country?: string
  groupName?: string
  groupCode?: string
  status?: string
  currencyUnit?: string
  leverage?: number | string
  createTime?: string
  money?: string | number
  equity?: string | number
  credit?: string | number
  margin?: string | number
  isolatedMargin?: string | number
  freeMargin?: string | number
  marginLevel?: string | number
  totalProfitLoss?: string | number
  totalProfit?: string | number
  todayClosedProfit?: string | number
  swap?: string | number
  commission?: string | number
}

function matchSimpleWildcard(candidate: string, expression: string): boolean {
  const target = candidate.trim().toLowerCase()
  const tokens = expression
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  if (tokens.length === 0) return true

  let matched = tokens[0].startsWith('!')
  for (const token of tokens) {
    const negated = token.startsWith('!')
    const pattern = (negated ? token.slice(1) : token).trim().toLowerCase()
    if (!pattern) continue
    const regexStr = `^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`
    const hit = new RegExp(regexStr).test(target)
    if (negated) {
      if (hit) matched = false
    } else if (hit) {
      matched = true
    }
  }
  return matched
}

function getNumericFieldValue(account: FilterableAccountRecord, field: AdvancedFilterField): Big {
  switch (field) {
    case 'balance':
      return safeBig(account.money)
    case 'equity':
      return account.equity !== undefined && account.equity !== null
        ? safeBig(account.equity)
        : safeBig(account.money).plus(safeBig(account.totalProfitLoss))
    case 'credit':
      return safeBig(account.credit)
    case 'usedMargin':
      return safeBig(account.margin).plus(safeBig(account.isolatedMargin))
    case 'freeMargin':
      if (account.freeMargin !== undefined && account.freeMargin !== null) return safeBig(account.freeMargin)
      return getNumericFieldValue(account, 'equity').minus(getNumericFieldValue(account, 'usedMargin'))
    case 'marginLevel': {
      if (account.marginLevel !== undefined && account.marginLevel !== null) return safeBig(account.marginLevel)
      const used = getNumericFieldValue(account, 'usedMargin')
      if (used.lte(0)) return new Big(0)
      return getNumericFieldValue(account, 'equity').div(used).times(100)
    }
    case 'floatingPnl':
      return safeBig(account.totalProfitLoss)
    case 'totalPnl':
      return safeBig(account.totalProfit)
    case 'todayClosedPnl':
      return safeBig(account.todayClosedProfit)
    case 'swap':
      return safeBig(account.swap)
    case 'commission':
      return safeBig(account.commission)
    case 'leverage':
      return safeBig(account.leverage)
    default:
      return new Big(0)
  }
}

function compareBig(actual: Big, operator: AdvancedFilterOperator, value: string, valueTo?: string): boolean {
  if (operator === 'between') {
    const low = safeBig(value)
    const high = safeBig(valueTo ?? value)
    return actual.gte(low) && actual.lte(high)
  }
  const target = safeBig(value)
  switch (operator) {
    case 'eq':
      return actual.eq(target)
    case 'neq':
      return !actual.eq(target)
    case 'gt':
      return actual.gt(target)
    case 'gte':
      return actual.gte(target)
    case 'lt':
      return actual.lt(target)
    case 'lte':
      return actual.lte(target)
    default:
      return false
  }
}

export function evaluateAccountFilterCondition(account: FilterableAccountRecord, condition: AdvancedFilterCondition): boolean {
  const val = (condition.value || '').trim()
  if (!val && condition.operator !== 'between') return true

  switch (condition.field) {
    case 'idOrName': {
      const tokens = val
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
      const idLower = String(account.id || '').toLowerCase()
      const nameLower = String(account.name || '').toLowerCase()
      const hit = tokens.some((tok) => idLower === tok || (condition.operator === 'eq' && nameLower.includes(tok)) || nameLower === tok)
      return condition.operator === 'neq' ? !hit : hit
    }
    case 'country': {
      const tokens = val
        .split(',')
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean)
      const actual = (account.country || '').trim().toUpperCase()
      const hit = tokens.includes(actual)
      return condition.operator === 'neq' ? !hit : hit
    }
    case 'accountGroup': {
      const candidate = account.groupName || account.groupCode || ''
      const hit = matchSimpleWildcard(candidate, val)
      return condition.operator === 'neq' ? !hit : hit
    }
    case 'status': {
      const tokens = val
        .split(',')
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean)
      const actual = (account.status || '').trim().toUpperCase()
      const hit = tokens.includes(actual)
      return condition.operator === 'neq' ? !hit : hit
    }
    case 'currency': {
      const tokens = val
        .split(',')
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean)
      const actual = (account.currencyUnit || '').trim().toUpperCase()
      const hit = tokens.includes(actual)
      return condition.operator === 'neq' ? !hit : hit
    }
    case 'leverage': {
      if (condition.operator === 'eq' || condition.operator === 'neq') {
        const tokens = val
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
        const actual = safeBig(account.leverage)
        const hit = tokens.some((tok) => actual.eq(safeBig(tok)))
        return condition.operator === 'neq' ? !hit : hit
      }
      return compareBig(getNumericFieldValue(account, 'leverage'), condition.operator, val, condition.valueTo)
    }
    case 'openTime': {
      const actualMs = Date.parse(account.createTime || '')
      if (!Number.isFinite(actualMs)) return false
      const fromMs = val ? Date.parse(val) : -Infinity
      const toMs = condition.valueTo ? Date.parse(condition.valueTo) : Infinity
      if (condition.operator === 'between') {
        return actualMs >= fromMs && actualMs <= toMs
      }
      if (condition.operator === 'gte') return actualMs >= fromMs
      if (condition.operator === 'lte') return actualMs <= fromMs
      return actualMs === fromMs
    }
    default: {
      return compareBig(getNumericFieldValue(account, condition.field), condition.operator, val, condition.valueTo)
    }
  }
}

export function evaluateAccountFilterGroup(account: FilterableAccountRecord, group: AdvancedFilterGroup): boolean {
  const all = [group.primary, ...group.subConditions.slice(0, MAX_SUB_CONDITIONS_PER_FIELD)]
  return all.some((cond) => evaluateAccountFilterCondition(account, cond))
}

export function evaluateAccountAdvancedFilter(account: FilterableAccountRecord, groups: readonly AdvancedFilterGroup[]): boolean {
  if (groups.length === 0) return true
  return groups.every((group) => evaluateAccountFilterGroup(account, group))
}

export function validateFilterPreset(
  preset: { name: string; groups: AdvancedFilterGroup[] },
  existingCount: number,
  isUpdate = false
): { valid: boolean; message?: string } {
  const name = preset.name.trim()
  if (!name) return { valid: false, message: '请输入筛选器名称' }
  if (name.length > MAX_PRESET_NAME_LENGTH) {
    return { valid: false, message: `筛选器名称不能超过 ${MAX_PRESET_NAME_LENGTH} 个字符` }
  }
  if (!isUpdate && existingCount >= MAX_FILTER_PRESETS) {
    return { valid: false, message: `最多可保存 ${MAX_FILTER_PRESETS} 个自定义筛选器` }
  }
  if (preset.groups.length === 0) {
    return { valid: false, message: '请至少添加一个筛选条件' }
  }
  const seenFields = new Set<AdvancedFilterField>()
  for (const group of preset.groups) {
    if (seenFields.has(group.field)) {
      return { valid: false, message: '同一条件类型请使用子条件（OR），不可重复添加主条件' }
    }
    seenFields.add(group.field)
    if (group.subConditions.length > MAX_SUB_CONDITIONS_PER_FIELD) {
      return { valid: false, message: `同一条件类型最多支持 ${MAX_SUB_CONDITIONS_PER_FIELD} 个子条件` }
    }
    const allConds = [group.primary, ...group.subConditions]
    for (const cond of allConds) {
      if (!cond.value.trim()) {
        return { valid: false, message: '筛选条件值不能为空' }
      }
      if (cond.operator === 'between' && !(cond.valueTo || '').trim()) {
        return { valid: false, message: '范围筛选必须同时填写起止值' }
      }
      const meta = ADVANCED_FILTER_CRITERIA.find((c) => c.field === cond.field)
      if (meta?.kind === 'numeric') {
        const numPattern = /^-?\d{1,16}(?:\.\d{1,8})?$/
        if (!numPattern.test(cond.value.trim())) {
          return { valid: false, message: `${meta.labelZh} 数值格式不正确（允许负值，最多 8 位小数）` }
        }
        if (cond.operator === 'between' && !numPattern.test((cond.valueTo || '').trim())) {
          return { valid: false, message: `${meta.labelZh} 结束值格式不正确（允许负值，最多 8 位小数）` }
        }
      }
    }
  }
  return { valid: true }
}

export function upsertFilterPreset(
  presets: readonly SavedFilterPreset[],
  draft: SavedFilterPreset
): { ok: boolean; presets: SavedFilterPreset[]; message?: string } {
  const existingIdx = presets.findIndex((p) => p.id === draft.id)
  const isUpdate = existingIdx >= 0
  const check = validateFilterPreset(draft, presets.length, isUpdate)
  if (!check.valid) {
    return { ok: false, presets: [...presets], message: check.message }
  }
  const next = [...presets]
  if (isUpdate) {
    next[existingIdx] = draft
  } else {
    next.push(draft)
  }
  return { ok: true, presets: next }
}

export function removeFilterPreset(presets: readonly SavedFilterPreset[], id: string): SavedFilterPreset[] {
  return presets.filter((p) => p.id !== id)
}

export function loadFilterPresetsFromStorage(storage?: Pick<Storage, 'getItem'>): SavedFilterPreset[] {
  const target = storage || (typeof window !== 'undefined' ? window.localStorage : undefined)
  if (!target) return []
  try {
    const raw = target.getItem(ACCOUNT_FILTER_PRESETS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.slice(0, MAX_FILTER_PRESETS) as SavedFilterPreset[]
  } catch {
    return []
  }
}

export function saveFilterPresetsToStorage(presets: readonly SavedFilterPreset[], storage?: Pick<Storage, 'setItem'>): void {
  const target = storage || (typeof window !== 'undefined' ? window.localStorage : undefined)
  if (!target) return
  try {
    target.setItem(ACCOUNT_FILTER_PRESETS_STORAGE_KEY, JSON.stringify(presets.slice(0, MAX_FILTER_PRESETS)))
  } catch {
    // ignore storage quota errors
  }
}

// ============================================================================
// 5. Analytics, Buckets, Stop-Out / Margin-Call & Exposure (big.js)
// ============================================================================

export const ASSET_TIERS = [
  { key: '0~1k', label: '0 ~ 1k', min: '0', max: '1000' },
  { key: '1k~5k', label: '1k ~ 5k', min: '1000', max: '5000' },
  { key: '5k~10k', label: '5k ~ 10k', min: '5000', max: '10000' },
  { key: '10k~50k', label: '10k ~ 50k', min: '10000', max: '50000' },
  { key: '50k~100k', label: '50k ~ 100k', min: '50000', max: '100000' },
  { key: '100k~500k', label: '100k ~ 500k', min: '100000', max: '500000' },
  { key: '>500k', label: '> 500k', min: '500000', max: null }
] as const

export const ROI_TIERS = [
  { key: '>50%', label: '> 50%' },
  { key: '30~50%', label: '30% ~ 50%' },
  { key: '10~30%', label: '10% ~ 30%' },
  { key: '0~10%', label: '0% ~ 10%' },
  { key: '-10~0%', label: '-10% ~ 0%' },
  { key: '-30~-10%', label: '-30% ~ -10%' },
  { key: '-50~-30%', label: '-50% ~ -30%' },
  { key: '<-50%', label: '< -50%' }
] as const

export const PNL_TIERS = [
  { key: '>10k', label: '> 10k' },
  { key: '5k~10k', label: '5k ~ 10k' },
  { key: '1k~5k', label: '1k ~ 5k' },
  { key: '0~1k', label: '0 ~ 1k' },
  { key: '-1k~0', label: '-1k ~ 0' },
  { key: '-1k~-5k', label: '-5k ~ -1k' },
  { key: '-5k~-10k', label: '-10k ~ -5k' },
  { key: '<-10k', label: '< -10k' }
] as const

export const TENURE_TIERS = [
  { key: '0~7d', label: '0~7天', maxDays: 7 },
  { key: '7d~1m', label: '7天~1月', maxDays: 30 },
  { key: '1m~3m', label: '1~3月', maxDays: 90 },
  { key: '3m~6m', label: '3~6月', maxDays: 180 },
  { key: '6m~1y', label: '6月~1年', maxDays: 365 },
  { key: '1y~2y', label: '1~2年', maxDays: 730 },
  { key: '2y~3y', label: '2~3年', maxDays: 1095 },
  { key: '>3y', label: '>3年', maxDays: Infinity }
] as const

export function calculateRoiPercent(equity: string, totalDeposit: string, totalWithdrawal: string): string {
  const dep = safeBig(totalDeposit)
  if (dep.lte(0)) return '0.00'
  const netProfit = safeBig(equity).minus(dep).plus(safeBig(totalWithdrawal))
  return netProfit.div(dep).times(100).round(2, Big.roundHalfUp).toFixed(2)
}

export function isHighNetWorth(equityUsd: string | number | undefined, thresholdUsd: string = DEFAULT_HNW_THRESHOLD_USD): boolean {
  return safeBig(equityUsd).gt(safeBig(thresholdUsd))
}

export function isAccountStoppedOut(account: {
  lastStopOutTime?: string
  equity?: string | number
  money?: string | number
  totalProfitLoss?: string | number
  remark?: string
}): boolean {
  if (account.lastStopOutTime) return true
  const eq =
    account.equity !== undefined && account.equity !== null
      ? safeBig(account.equity)
      : safeBig(account.money).plus(safeBig(account.totalProfitLoss))
  if (eq.lt(0)) return true
  if (eq.lte(10) && (account.remark || '').toLowerCase().includes('so:')) return true
  return false
}

export function isAccountMarginCall(account: {
  marginLevel?: string | number
  equity?: string | number
  money?: string | number
  totalProfitLoss?: string | number
  margin?: string | number
  isolatedMargin?: string | number
  compelCloseRatio?: number
  addAdvanceCharge?: number
}): boolean {
  const stopOutRatio = safeBig(account.compelCloseRatio ?? 30)
  const marginCallRatio = safeBig(account.addAdvanceCharge ?? 50)
  const usedMargin = safeBig(account.margin).plus(safeBig(account.isolatedMargin))
  let level: Big
  if (account.marginLevel !== undefined && account.marginLevel !== null && String(account.marginLevel) !== '') {
    level = safeBig(account.marginLevel)
  } else {
    if (usedMargin.lte(0)) return false
    const eq =
      account.equity !== undefined && account.equity !== null
        ? safeBig(account.equity)
        : safeBig(account.money).plus(safeBig(account.totalProfitLoss))
    level = eq.div(usedMargin).times(100)
  }
  return level.gt(stopOutRatio) && level.lte(marginCallRatio)
}

export interface BucketDatum {
  key: string
  label: string
  count: number
  percent: number
}

function finalizeBuckets(counts: Array<{ key: string; label: string; count: number }>, total: number): BucketDatum[] {
  return counts.map((item) => ({
    ...item,
    percent: total > 0 ? Number(new Big(item.count).times(100).div(total).toFixed(2)) : 0
  }))
}

export function accountCountryLabel(account: Pick<Account.AccountPageListItem, 'lastLoginCountry' | 'country'>, isEn: boolean) {
  const loginCountry = account.lastLoginCountry?.trim()
  if (loginCountry) return loginCountry
  const country = account.country?.trim()
  if (country) return isEn ? `${country} (registered)` : `${country}（注册地）`
  return isEn ? 'Unknown' : '未知地区'
}

export function bucketAssetDistribution(values: readonly string[]): BucketDatum[] {
  const counts = ASSET_TIERS.map((tier) => ({ key: tier.key, label: tier.label, count: 0 }))
  for (const raw of values) {
    const val = safeBig(raw)
    if (val.lt(0)) continue
    for (let i = 0; i < ASSET_TIERS.length; i++) {
      const tier = ASSET_TIERS[i]
      const min = new Big(tier.min)
      const max = tier.max ? new Big(tier.max) : null
      if (val.gte(min) && (!max || val.lt(max))) {
        counts[i].count += 1
        break
      }
    }
  }
  return finalizeBuckets(counts, values.length)
}

export function bucketRoiDistribution(roiPercents: readonly string[]): BucketDatum[] {
  const counts = ROI_TIERS.map((tier) => ({ key: tier.key, label: tier.label, count: 0 }))
  for (const raw of roiPercents) {
    const v = safeBig(raw)
    if (v.gt(50)) counts[0].count += 1
    else if (v.gt(30)) counts[1].count += 1
    else if (v.gt(10)) counts[2].count += 1
    else if (v.gte(0)) counts[3].count += 1
    else if (v.gte(-10)) counts[4].count += 1
    else if (v.gte(-30)) counts[5].count += 1
    else if (v.gte(-50)) counts[6].count += 1
    else counts[7].count += 1
  }
  return finalizeBuckets(counts, roiPercents.length)
}

export function bucketPnlDistribution(pnls: readonly string[]): BucketDatum[] {
  const counts = PNL_TIERS.map((tier) => ({ key: tier.key, label: tier.label, count: 0 }))
  for (const raw of pnls) {
    const v = safeBig(raw)
    if (v.gt(10000)) counts[0].count += 1
    else if (v.gt(5000)) counts[1].count += 1
    else if (v.gt(1000)) counts[2].count += 1
    else if (v.gte(0)) counts[3].count += 1
    else if (v.gte(-1000)) counts[4].count += 1
    else if (v.gte(-5000)) counts[5].count += 1
    else if (v.gte(-10000)) counts[6].count += 1
    else counts[7].count += 1
  }
  return finalizeBuckets(counts, pnls.length)
}

export function bucketTenureDistribution(createTimes: readonly string[], nowIso: string = new Date().toISOString()): BucketDatum[] {
  const nowMs = Date.parse(nowIso)
  const counts = TENURE_TIERS.map((tier) => ({ key: tier.key, label: tier.label, count: 0 }))
  let validCount = 0
  for (const ts of createTimes) {
    const ms = Date.parse(ts)
    if (!Number.isFinite(ms)) continue
    validCount += 1
    const days = Math.max(0, (nowMs - ms) / (24 * 60 * 60 * 1000))
    for (let i = 0; i < TENURE_TIERS.length; i++) {
      if (days <= TENURE_TIERS[i].maxDays) {
        counts[i].count += 1
        break
      }
    }
  }
  return finalizeBuckets(counts, validCount)
}

export interface ExposureSymbolRow {
  symbol: string
  buyVolume: string
  sellVolume: string
  netVolume: string
  avgRate: string
  usdValue: string
  positionCount: number
}

export function computeExposureBySymbol(
  positions: ReadonlyArray<{
    symbol?: string
    buySell?: string
    orderVolume?: string | number
    startPrice?: string | number
    currentQuote?: string | number
    orderMargin?: string | number
  }>
): { rows: ExposureSymbolRow[]; totalPositions: number; totalUsdValue: string } {
  const map = new Map<string, { buyVol: Big; sellVol: Big; weightedPriceSum: Big; totalVol: Big; usdValue: Big; count: number }>()

  for (const pos of positions) {
    const sym = (pos.symbol || 'UNKNOWN').toUpperCase()
    const vol = safeBig(pos.orderVolume)
    const price = safeBig(pos.currentQuote ?? pos.startPrice ?? '0')
    const current = map.get(sym) || {
      buyVol: new Big(0),
      sellVol: new Big(0),
      weightedPriceSum: new Big(0),
      totalVol: new Big(0),
      usdValue: new Big(0),
      count: 0
    }
    if ((pos.buySell || '').toUpperCase() === 'BUY') {
      current.buyVol = current.buyVol.plus(vol)
    } else {
      current.sellVol = current.sellVol.plus(vol)
    }
    current.weightedPriceSum = current.weightedPriceSum.plus(vol.times(price))
    current.totalVol = current.totalVol.plus(vol)
    const notional = vol.times(price)
    current.usdValue = current.usdValue.plus(notional.gt(0) ? notional : safeBig(pos.orderMargin))
    current.count += 1
    map.set(sym, current)
  }

  let totalPositions = 0
  let totalUsd = new Big(0)
  const rows: ExposureSymbolRow[] = []

  for (const [symbol, agg] of map.entries()) {
    totalPositions += agg.count
    totalUsd = totalUsd.plus(agg.usdValue)
    const netVol = agg.buyVol.minus(agg.sellVol)
    const avgRate = agg.totalVol.gt(0) ? agg.weightedPriceSum.div(agg.totalVol).toFixed(5) : '0.00000'
    rows.push({
      symbol,
      buyVolume: agg.buyVol.toFixed(2),
      sellVolume: agg.sellVol.toFixed(2),
      netVolume: netVol.toFixed(2),
      avgRate,
      usdValue: agg.usdValue.toFixed(2),
      positionCount: agg.count
    })
  }

  rows.sort((a, b) => safeBig(b.usdValue).cmp(safeBig(a.usdValue)))
  return {
    rows,
    totalPositions,
    totalUsdValue: totalUsd.toFixed(2)
  }
}

export interface GroupBreakdownRow {
  groupId: string
  groupName: string
  accountType: AccountTypeCode
  currencyUnit: string
  total: number
  online: number
  withPosition: number
  stoppedOut: number
  marginCall: number
  withAsset: number
  zeroAsset: number
  expired: number
  disabled: number
  totalEquity: string
}

export interface AccountOverviewMetrics {
  totalActiveAccounts: number
  todayNewAccounts: number
  realCount: number
  demoCount: number
  realTotalDeposit: string
  realTotalEquity: string
  realTotalBalance: string
  demoTotalDeposit: string
  demoTotalEquity: string
  demoTotalBalance: string
  onlineCount: number
  profitCount: number
  lossCount: number
  withPositionCount: number
  stoppedOutCount: number
  marginCallCount: number
  totalEquityAll: string
  groupBreakdown: GroupBreakdownRow[]
}

export function computeAccountOverviewMetrics(
  accounts: ReadonlyArray<Account.AccountPageListItem>,
  marginCallAccountIds: readonly string[] = [],
  todayPrefix: string = new Date().toISOString().slice(0, 10)
): AccountOverviewMetrics {
  const mcSet = new Set(marginCallAccountIds.map(String))
  let totalActiveAccounts = 0
  let todayNewAccounts = 0
  let realCount = 0
  let demoCount = 0
  let realDeposit = new Big(0)
  let realEquity = new Big(0)
  let realBalance = new Big(0)
  let demoDeposit = new Big(0)
  let demoEquity = new Big(0)
  let demoBalance = new Big(0)
  let onlineCount = 0
  let profitCount = 0
  let lossCount = 0
  let withPositionCount = 0
  let stoppedOutCount = 0
  let marginCallCount = 0
  let totalEquityAll = new Big(0)

  const groupMap = new Map<string, Omit<GroupBreakdownRow, 'totalEquity'> & { equityBig: Big }>()

  for (const acc of accounts) {
    if (acc.status === 'CLOSED') continue
    totalActiveAccounts += 1
    if ((acc.createTime || '').startsWith(todayPrefix)) todayNewAccounts += 1

    const type = resolveAccountType(acc)
    const bal = safeBig(acc.money)
    const pnl = safeBig(acc.totalProfitLoss)
    const eq = acc.equity !== undefined && acc.equity !== null ? safeBig(acc.equity) : bal.plus(pnl)
    const dep = safeBig(acc.totalDeposit ?? acc.money)
    const usedMargin = safeBig(acc.margin).plus(safeBig(acc.isolatedMargin))
    const hasPos = usedMargin.gt(0) || !pnl.eq(0)
    const isOnline = Boolean(acc.online)
    const stoppedOut = isAccountStoppedOut(acc)
    const marginCall = mcSet.has(String(acc.id)) || isAccountMarginCall(acc)

    totalEquityAll = totalEquityAll.plus(eq)
    if (type === 'DEMO') {
      demoCount += 1
      demoDeposit = demoDeposit.plus(dep)
      demoEquity = demoEquity.plus(eq)
      demoBalance = demoBalance.plus(bal)
    } else {
      realCount += 1
      realDeposit = realDeposit.plus(dep)
      realEquity = realEquity.plus(eq)
      realBalance = realBalance.plus(bal)
    }

    if (isOnline) onlineCount += 1
    if (pnl.gt(0)) profitCount += 1
    else if (pnl.lt(0)) lossCount += 1
    if (hasPos) withPositionCount += 1
    if (stoppedOut) stoppedOutCount += 1
    if (marginCall) marginCallCount += 1

    const gKey = acc.accountGroupId || acc.groupName || 'default'
    const gRow = groupMap.get(gKey) || {
      groupId: gKey,
      groupName: acc.groupName || acc.groupCode || gKey,
      accountType: type,
      currencyUnit: acc.currencyUnit || 'USD',
      total: 0,
      online: 0,
      withPosition: 0,
      stoppedOut: 0,
      marginCall: 0,
      withAsset: 0,
      zeroAsset: 0,
      expired: 0,
      disabled: 0,
      equityBig: new Big(0)
    }
    gRow.total += 1
    if (isOnline) gRow.online += 1
    if (hasPos) gRow.withPosition += 1
    if (stoppedOut) gRow.stoppedOut += 1
    if (marginCall) gRow.marginCall += 1
    if (eq.gt(0)) gRow.withAsset += 1
    else gRow.zeroAsset += 1
    if (acc.status === 'EXPIRED') gRow.expired += 1
    if (acc.status === 'DISABLED') gRow.disabled += 1
    gRow.equityBig = gRow.equityBig.plus(eq)
    groupMap.set(gKey, gRow)
  }

  const groupBreakdown: GroupBreakdownRow[] = Array.from(groupMap.values())
    .map(({ equityBig, ...rest }) => ({
      ...rest,
      totalEquity: equityBig.toFixed(2)
    }))
    .sort((a, b) => b.total - a.total)

  return {
    totalActiveAccounts,
    todayNewAccounts,
    realCount,
    demoCount,
    realTotalDeposit: realDeposit.toFixed(2),
    realTotalEquity: realEquity.toFixed(2),
    realTotalBalance: realBalance.toFixed(2),
    demoTotalDeposit: demoDeposit.toFixed(2),
    demoTotalEquity: demoEquity.toFixed(2),
    demoTotalBalance: demoBalance.toFixed(2),
    onlineCount,
    profitCount,
    lossCount,
    withPositionCount,
    stoppedOutCount,
    marginCallCount,
    totalEquityAll: totalEquityAll.toFixed(2),
    groupBreakdown
  }
}

// ============================================================================
// 6. CSV Export Helper
// ============================================================================

export function exportClientsToCsv(clients: ReadonlyArray<Customer.ListItem>, options: { masked?: boolean } = {}): string {
  const masked = options.masked !== false
  const headers = [
    'Client ID',
    'UID',
    'Name',
    'Phone',
    'Email',
    'Client Type',
    'Status',
    'Broker',
    'Last Visit Time',
    'Last Visit IP',
    'Country',
    'Language',
    'Tags',
    'Registered At'
  ]
  const rows = clients.map((client) => {
    const kyc = client.kycAuth?.[0]
    const fullName =
      [client.firstName || kyc?.firstName, client.lastName || kyc?.lastName].filter(Boolean).join(' ') ||
      client.userInfo?.realName ||
      client.userInfo?.name ||
      ''
    const phone = masked ? maskPhone(client.userInfo?.phone) : client.userInfo?.phone || ''
    const email = masked ? maskEmail(client.userInfo?.email) : client.userInfo?.email || ''
    const ip = masked ? maskIp(client.userInfo?.lastLoginIp) : client.userInfo?.lastLoginIp || ''
    const status = resolveCustomerStatus(client)
    return [
      client.id || '',
      client.userInfo?.account || '',
      fullName,
      phone,
      email,
      client.clientType || 'PERSONAL',
      status,
      client.profile?.brokerName || client.groupName || '',
      client.userInfo?.lastLoginTime || '',
      ip,
      client.country || '',
      client.userInfo?.language || '',
      (client.profile?.tags || []).join('; '),
      client.userInfo?.createTime || client.createTime || ''
    ]
      .map(escapeCsvCell)
      .join(',')
  })
  return [headers.join(','), ...rows].join('\r\n')
}
