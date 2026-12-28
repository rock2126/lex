import Big from 'big.js'

// ============================================================================
// 1. Currencies: 134 Standard Currencies + 6 Cent Currencies (140 total)
// ============================================================================

export type CentCurrencyCode = 'USC' | 'EUC' | 'GBC' | 'CHC' | 'AUC' | 'CAC'

export type CurrencyMeta = {
  code: string
  label: string
  isCent: boolean
  mainCurrency: string
  /** 1 mainCurrency = centFactor * centCurrency ('100' for cent currencies, '1' for standard) */
  centFactor: string
}

export const CENT_CURRENCIES: readonly CurrencyMeta[] = [
  { code: 'USC', label: 'USC (美分 / 1 USD = 100 USC)', isCent: true, mainCurrency: 'USD', centFactor: '100' },
  { code: 'EUC', label: 'EUC (欧分 / 1 EUR = 100 EUC)', isCent: true, mainCurrency: 'EUR', centFactor: '100' },
  { code: 'GBC', label: 'GBC (便士 / 1 GBP = 100 GBC)', isCent: true, mainCurrency: 'GBP', centFactor: '100' },
  { code: 'CHC', label: 'CHC (瑞分 / 1 CHF = 100 CHC)', isCent: true, mainCurrency: 'CHF', centFactor: '100' },
  { code: 'AUC', label: 'AUC (澳分 / 1 AUD = 100 AUC)', isCent: true, mainCurrency: 'AUD', centFactor: '100' },
  { code: 'CAC', label: 'CAC (加分 / 1 CAD = 100 CAC)', isCent: true, mainCurrency: 'CAD', centFactor: '100' }
] as const

export const STANDARD_CURRENCY_CODES: readonly string[] = [
  'USD',
  'EUR',
  'GBP',
  'CHF',
  'JPY',
  'AUD',
  'NZD',
  'CAD',
  'CNY',
  'HKD',
  'AED',
  'AFN',
  'ARS',
  'BOB',
  'BRL',
  'BYN',
  'CLP',
  'COP',
  'CZK',
  'DKK',
  'EGP',
  'FJD',
  'GHS',
  'HUF',
  'IDR',
  'ILS',
  'INR',
  'IQD',
  'IRR',
  'JOD',
  'KRW',
  'KWD',
  'KYD',
  'MXN',
  'MYR',
  'NIO',
  'NOK',
  'PEN',
  'PHP',
  'PLN',
  'PYG',
  'RUB',
  'SAR',
  'SEK',
  'SGD',
  'SYP',
  'THB',
  'TRY',
  'TWD',
  'UAH',
  'UYU',
  'VEF',
  'VND',
  'ZAR',
  'ALL',
  'AMD',
  'ANG',
  'AOA',
  'AZN',
  'BBD',
  'BDT',
  'BGN',
  'BHD',
  'BIF',
  'BND',
  'BWP',
  'BZD',
  'CNH',
  'CRC',
  'DJF',
  'DOP',
  'DZD',
  'ETB',
  'GEL',
  'GMD',
  'GNF',
  'GTQ',
  'HNL',
  'HRK',
  'HTG',
  'ISK',
  'JMD',
  'KES',
  'KGS',
  'KHR',
  'KMF',
  'KZT',
  'LAK',
  'LBP',
  'LKR',
  'LSL',
  'LYD',
  'MAD',
  'MDL',
  'MGA',
  'MKD',
  'MMK',
  'MNT',
  'MOP',
  'MRO',
  'MUR',
  'MVR',
  'MWK',
  'MZN',
  'NAD',
  'NGN',
  'NPR',
  'OMR',
  'PGK',
  'PKR',
  'QAR',
  'RON',
  'RSD',
  'RWF',
  'SCR',
  'SDG',
  'SOS',
  'STD',
  'SVC',
  'SZL',
  'TJS',
  'TMT',
  'TND',
  'TTD',
  'TZS',
  'UGX',
  'UZS',
  'VUV',
  'XAF',
  'XCD',
  'XOF',
  'XPF',
  'YER',
  'ZMW'
] as const

export const ALL_CURRENCIES: readonly CurrencyMeta[] = [
  ...CENT_CURRENCIES,
  ...STANDARD_CURRENCY_CODES.map((code) => ({
    code,
    label: code,
    isCent: false,
    mainCurrency: code,
    centFactor: '1'
  }))
]

const CENT_CURRENCY_MAP: ReadonlyMap<string, CurrencyMeta> = new Map(CENT_CURRENCIES.map((c) => [c.code, c]))

export function isCentCurrency(code: string): boolean {
  return CENT_CURRENCY_MAP.has((code || '').trim().toUpperCase())
}

export function getCurrencyMeta(code: string): CurrencyMeta | undefined {
  const upper = (code || '').trim().toUpperCase()
  return ALL_CURRENCIES.find((c) => c.code === upper)
}

export function convertCentToMainAmount(amountStr: string, currencyCode: string): { mainAmount: string; mainCurrency: string } {
  const meta = getCurrencyMeta(currencyCode)
  const amount = new Big(amountStr || '0')
  if (!meta || !meta.isCent) {
    return { mainAmount: amount.toFixed(), mainCurrency: (currencyCode || 'USD').toUpperCase() }
  }
  return {
    mainAmount: amount.div(new Big(meta.centFactor)).toFixed(),
    mainCurrency: meta.mainCurrency
  }
}

// ============================================================================
// 2. Account Group Root Directories
// ============================================================================

export const ACCOUNT_GROUP_ROOTS = ['Demo', 'Real'] as const
export type AccountGroupRootType = (typeof ACCOUNT_GROUP_ROOTS)[number]
type StoredRootType = NonNullable<AccountGroup.AccountGroupPageListItem['rootType']>

export function isAccountGroupRoot(value: unknown): value is AccountGroupRootType {
  return ACCOUNT_GROUP_ROOTS.some((root) => root === value)
}

export const ACCOUNT_GROUP_BATCH_DISABLED_FIELDS: readonly string[] = ['groupCode', 'groupName', 'currencyUnit'] as const

export type GroupDirectoryNode = {
  id: string
  parentId?: string
  name: string
  rootType: AccountGroupRootType
  isRoot?: boolean
  groupCount?: number
  accountCount?: number
  sortOrder?: number
  children?: GroupDirectoryNode[]
}

const INVALID_DIR_NAME_REGEX = /[!/\\?,*]/

export function createDefaultGroupDirectories(persisted?: unknown): GroupDirectoryNode[] {
  const savedRoots = Array.isArray(persisted) ? persisted : []
  return ACCOUNT_GROUP_ROOTS.map((root, idx) => {
    const id = `root-${root.toLowerCase()}`
    const saved = savedRoots.find((node) => node?.id === id && node.rootType === root)
    return {
      id,
      parentId: '0',
      name: root,
      rootType: root,
      isRoot: true,
      groupCount: saved?.groupCount ?? 0,
      accountCount: saved?.accountCount ?? 0,
      sortOrder: idx,
      children: Array.isArray(saved?.children) ? saved.children : []
    }
  })
}

export function validateGroupDirectoryName(
  name: string,
  siblings: readonly GroupDirectoryNode[],
  editingId?: string
): { valid: boolean; error?: string } {
  const trimmed = (name || '').trim()
  if (!trimmed) return { valid: false, error: '请输入目录名称' }
  if (trimmed.length > 256) return { valid: false, error: '目录名称不可超过 256 个字符' }
  if (INVALID_DIR_NAME_REGEX.test(trimmed)) {
    return { valid: false, error: '目录名称不支持 !/\\?,* 特殊字符' }
  }
  const lower = trimmed.toLowerCase()
  const duplicated = siblings.some((s) => (!editingId || s.id !== editingId) && s.name.trim().toLowerCase() === lower)
  if (duplicated) return { valid: false, error: `同级目录名称 "${trimmed}" 已存在` }
  return { valid: true }
}

export function canDeleteGroupDirectory(node: GroupDirectoryNode): { valid: boolean; error?: string } {
  if (node.isRoot) {
    return { valid: false, error: '根目录不可删除' }
  }
  const collectAccounts = (n: GroupDirectoryNode): number => {
    let total = Number(n.accountCount || 0)
    if (n.children?.length) {
      for (const ch of n.children) total += collectAccounts(ch)
    }
    return total
  }
  if (collectAccounts(node) > 0) {
    return { valid: false, error: '该目录下存在交易账户，无法删除！' }
  }
  return { valid: true }
}

// ============================================================================
// 3. Margin-Call >= Stop-Out & Expiry (Demo/Real/Contest/Prop) Validation
// ============================================================================

export function validateMarginCallAndStopOut(
  marginCallRatio: string | number | undefined,
  stopOutRatio: string | number | undefined
): { valid: boolean; error?: string } {
  if (marginCallRatio === undefined || marginCallRatio === '' || stopOutRatio === undefined || stopOutRatio === '') {
    return { valid: false, error: '请输入追加保证金比例和强制平仓比例' }
  }
  try {
    const mc = new Big(String(marginCallRatio))
    const so = new Big(String(stopOutRatio))
    if (mc.lt(0) || so.lt(0)) {
      return { valid: false, error: '追加保证金比例和强制平仓比例不可小于 0' }
    }
    if (mc.lt(so)) {
      return { valid: false, error: '追加保证金比例必须大于或等于强制平仓比例！' }
    }
    return { valid: true }
  } catch {
    return { valid: false, error: '保证金比例格式不正确' }
  }
}

export type ExpiryBasis = 'LAST_ACCESS' | 'REGISTER' | 'LAST_TRADE'

export type ExpiryValidationInput = {
  rootType: StoredRootType
  /** 0 or null/undefined means unlimited; positive integer means days */
  expiryDays?: number | string | null
  expiryBasis?: ExpiryBasis
  contestStartTime?: string
  contestEndTime?: string
}

export function validateAccountGroupExpiry(input: ExpiryValidationInput): { valid: boolean; error?: string } {
  if (!isAccountGroupRoot(input.rootType) && input.rootType !== 'Contest' && input.rootType !== 'Prop') {
    return { valid: false, error: '不支持的账户组类型' }
  }
  if (input.expiryDays !== undefined && input.expiryDays !== null && input.expiryDays !== '') {
    const days = Number(input.expiryDays)
    if (!Number.isInteger(days) || days < 0) {
      return { valid: false, error: '账户有效期必须为 0（不限）或正整数天数' }
    }
  }
  if (input.expiryBasis && !['LAST_ACCESS', 'REGISTER', 'LAST_TRADE'].includes(input.expiryBasis)) {
    return { valid: false, error: '无效的有效期判断基准' }
  }
  if (input.rootType === 'Contest') {
    if (!input.contestStartTime || !input.contestEndTime) {
      return { valid: false, error: 'Contest 比赛账户组必须设置比赛开始时间与结束时间' }
    }
    const startMs = Date.parse(input.contestStartTime)
    const endMs = Date.parse(input.contestEndTime)
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return { valid: false, error: '比赛结束时间必须晚于比赛开始时间' }
    }
  }
  return { valid: true }
}

// ============================================================================
// 4. CT4 Wildcard Pattern Matcher (for Account-Group Symbol & Commission Rules)
// ============================================================================

function escapeRegex(s: string): string {
  return s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
}

function matchSingleWildcardToken(target: string, token: string): boolean {
  const normalizedTarget = target.trim().toLowerCase()
  let pattern = token.trim().toLowerCase()
  if (!pattern) return false
  if (pattern === '*' || pattern === '/*') return true
  if (pattern.endsWith('/')) {
    pattern = `${pattern}*`
  }
  const regex = new RegExp(`^${pattern.split('*').map(escapeRegex).join('.*')}$`, 'i')
  return regex.test(normalizedTarget)
}

/**
 * Evaluates CT4 sequential wildcard expression (comma or newline separated).
 * Example: "Forex/*, !Forex/USDJPY, Forex/USDJPY" evaluated strictly in order.
 */
export function matchesWildcardExpression(targetPath: string, expression: string): boolean {
  const rawTokens = (expression || '')
    .split(/[\r\n,]+/)
    .map((t) => t.trim())
    .filter(Boolean)

  if (rawTokens.length === 0) return false

  let matched = false
  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i]
    if (token.startsWith('!!')) {
      continue
    }
    if (token.startsWith('!')) {
      const inner = token.slice(1).trim()
      if (!inner) continue
      // Standalone leading !A implies (*, !A)
      if (i === 0) {
        matched = true
      }
      if (matchSingleWildcardToken(targetPath, inner)) {
        matched = false
      }
    } else {
      if (matchSingleWildcardToken(targetPath, token)) {
        matched = true
      }
    }
  }
  return matched
}

// ============================================================================
// 5. Multi-Config Precedence: Bottom-Most Non-Default Wins (Conflict #2)
// ============================================================================

export type SymbolOverrideConfig = {
  spreadMode?: 'fixed' | 'float'
  spreadAdjust?: string
  tradeLicense?: string
  limitStopLevel?: number
  freezeLevel?: number
  minTrade?: string
  maxTrade?: string
  tradeStep?: string
  initialMargin?: string
  maintenanceMargin?: string
  swapBuy?: string
  swapSell?: string
}

export type AccountGroupSymbolRule = {
  id: string
  pattern: string
  isDefault: boolean
  config?: SymbolOverrideConfig
}

/**
 * Resolves effective symbol parameters for an account group:
 * - Start with `symbolDefault`.
 * - Iterate `groupSymbolRules` top-to-bottom.
 * - For each matching rule: if `!rule.isDefault`, every defined non-default field
 *   overrides previous values -> bottom-most non-default wins!
 * - Matching rules with `isDefault === true` keep the symbol default (do NOT override
 *   an explicit non-default parameter unless it's the only matching rule).
 */
export function resolveAccountGroupSymbolConfig(
  symbolDefault: SymbolOverrideConfig,
  groupSymbolRules: readonly AccountGroupSymbolRule[],
  targetSymbolPath: string
): {
  effective: SymbolOverrideConfig
  matchedRuleIds: string[]
  winningRuleByField: Partial<Record<keyof SymbolOverrideConfig, string>>
} {
  const effective: SymbolOverrideConfig = { ...symbolDefault }
  const matchedRuleIds: string[] = []
  const winningRuleByField: Partial<Record<keyof SymbolOverrideConfig, string>> = {}

  for (const rule of groupSymbolRules) {
    if (!matchesWildcardExpression(targetSymbolPath, rule.pattern)) continue
    matchedRuleIds.push(rule.id)
    if (rule.isDefault || !rule.config) continue

    const entries = Object.entries(rule.config) as Array<[keyof SymbolOverrideConfig, SymbolOverrideConfig[keyof SymbolOverrideConfig]]>
    for (const [field, value] of entries) {
      if (value !== undefined && value !== null && value !== '') {
        ;(effective as Record<string, unknown>)[field] = value
        winningRuleByField[field] = rule.id
      }
    }
  }

  return { effective, matchedRuleIds, winningRuleByField }
}

// ============================================================================
// 6. Commission Multi-Config Calculation: Sum All Matching (Conflict #1)
// ============================================================================

export type CommissionCalcType = 'FIXED_AMOUNT' | 'FIXED_POINTS' | 'NOTIONAL_PCT'
export type CommissionPayTiming = 'OPEN' | 'CLOSE' | 'BOTH'

export type CommissionRule = {
  id: string
  name: string
  symbolPattern: string
  calcType: CommissionCalcType
  payTiming: CommissionPayTiming
  feeValue: string
  minFee?: string
  remark?: string
}

export type CommissionOrderInput = {
  symbolPath: string
  lots: string
  notionalValue: string
  pointValue?: string
  stage: 'OPEN' | 'CLOSE'
}

export type CommissionBreakdownItem = {
  ruleId: string
  ruleName: string
  fee: string
}

/**
 * Sums all matching commission rules using big.js exact arithmetic.
 */
export function calculateTotalCommission(
  rules: readonly CommissionRule[],
  order: CommissionOrderInput
): { totalFee: string; breakdown: CommissionBreakdownItem[] } {
  let total = new Big(0)
  const breakdown: CommissionBreakdownItem[] = []

  const lots = new Big(order.lots || '0')
  const notional = new Big(order.notionalValue || '0')
  const pointVal = new Big(order.pointValue || '1')

  for (const rule of rules) {
    if (!matchesWildcardExpression(order.symbolPath, rule.symbolPattern)) continue
    if (rule.payTiming !== 'BOTH' && rule.payTiming !== order.stage) continue

    const feeVal = new Big(rule.feeValue || '0')
    let computed: Big
    if (rule.calcType === 'FIXED_AMOUNT') {
      computed = feeVal.times(lots)
    } else if (rule.calcType === 'FIXED_POINTS') {
      computed = feeVal.times(pointVal).times(lots)
    } else {
      // NOTIONAL_PCT: feeValue is percentage e.g. '0.05' means 0.05%
      computed = notional.times(feeVal).div(100)
    }

    const minFee = new Big(rule.minFee || '0')
    if (minFee.gt(0) && computed.lt(minFee)) {
      computed = minFee
    }

    total = total.plus(computed)
    breakdown.push({
      ruleId: rule.id,
      ruleName: rule.name,
      fee: computed.toFixed()
    })
  }

  return {
    totalFee: total.toFixed(),
    breakdown
  }
}

// ============================================================================
// 7. 8-Char Case-Sensitive Random Confirm Code (for Deleting Symbol Configs)
// ============================================================================

const CONFIRM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

export function generateConfirmCode8(rng: () => number = Math.random): string {
  let code = ''
  for (let i = 0; i < 8; i++) {
    const idx = Math.floor(rng() * CONFIRM_CODE_ALPHABET.length)
    code += CONFIRM_CODE_ALPHABET[idx % CONFIRM_CODE_ALPHABET.length]
  }
  return code
}

export function verifyConfirmCode8(expected: string, actualInput: string): boolean {
  if (!expected || expected.length !== 8) return false
  return actualInput === expected
}

// ============================================================================
// 8. Transfer-Group Conflict Summary
// ============================================================================

export type TransferAccountSummary = {
  accountId: string
  currencyUnit: string
  rootType: AccountGroupRootType
  orderMode: string
  openPositionSymbols: readonly string[]
}

export type TransferTargetGroup = {
  groupId: string
  groupCode: string
  currencyUnit: string
  rootType: StoredRootType
  orderMode: string
  supportedSymbolPatterns: readonly string[]
}

export type TransferConflictSummary = {
  allowed: boolean
  hardBlocks: string[]
  confirmWarnings: string[]
  unsupportedSymbols: string[]
}

export function evaluateTransferGroupConflicts(
  accounts: readonly TransferAccountSummary[],
  targetGroup: TransferTargetGroup
): TransferConflictSummary {
  const hardBlocks: string[] = []
  const confirmWarnings: string[] = []
  const unsupportedSymbolSet = new Set<string>()

  if (accounts.length === 0) {
    return { allowed: false, hardBlocks: ['未选择任何交易账户'], confirmWarnings: [], unsupportedSymbols: [] }
  }

  // Batch mixed account root types are rejected outright
  const uniqueRootTypes = new Set(accounts.map((a) => a.rootType))
  if (uniqueRootTypes.size > 1) {
    hardBlocks.push('账户类型不同，无法批量操作')
  }

  // Currency mismatch is always a hard block
  const mismatchedCurrencyAccounts = accounts.filter(
    (a) => a.currencyUnit.trim().toUpperCase() !== targetGroup.currencyUnit.trim().toUpperCase()
  )
  if (mismatchedCurrencyAccounts.length > 0) {
    hardBlocks.push(`货币不匹配（目标组货币为 ${targetGroup.currencyUnit}），${mismatchedCurrencyAccounts.length} 个账户无法转组`)
  }

  // Root type difference -> confirmation warning
  const rootMismatchCount = accounts.filter((a) => a.rootType !== targetGroup.rootType).length
  if (rootMismatchCount > 0) {
    confirmWarnings.push(`${rootMismatchCount} 个账户的账号类型与目标组 (${targetGroup.rootType}) 不同，确认后将继续转组`)
  }

  // Order mode difference -> confirmation warning
  const modeMismatchCount = accounts.filter((a) => a.orderMode !== targetGroup.orderMode).length
  if (modeMismatchCount > 0) {
    confirmWarnings.push(`${modeMismatchCount} 个账户的账户模式与目标组 (${targetGroup.orderMode}) 不同，确认后将继续转组`)
  }

  // Missing open-position symbols -> confirmation warning with [Not supported]
  for (const acc of accounts) {
    for (const sym of acc.openPositionSymbols) {
      const supported = targetGroup.supportedSymbolPatterns.some((pat) => matchesWildcardExpression(sym, pat))
      if (!supported) {
        unsupportedSymbolSet.add(sym)
      }
    }
  }
  const unsupportedSymbols = Array.from(unsupportedSymbolSet)
  if (unsupportedSymbols.length > 0) {
    confirmWarnings.push(
      `目标组不支持以下持仓品种：[Not supported] ${unsupportedSymbols.join(', ')}。转入后持仓仍展示但无法操作，盈亏/现价显示 --`
    )
  }

  return {
    allowed: hardBlocks.length === 0,
    hardBlocks,
    confirmWarnings,
    unsupportedSymbols
  }
}

// ============================================================================
// 9. JSON Import / Export Helpers (preserving string IDs/amounts)
// ============================================================================

export type AccountGroupExportRecord = {
  id?: string
  groupCode: string
  groupName?: string
  rootType: StoredRootType
  currencyUnit: string
  currencyDecimal: number
  orderMode?: string
  addAdvanceCharge?: string
  compelCloseRatio?: string
  enableQphbcfjy?: boolean
  deductCreditOnNegBalance?: boolean
  feeMode?: 'SWAP' | 'HOLDING' | 'NONE'
  expiryDays?: number
  expiryBasis?: ExpiryBasis
  remark?: string
}

export function serializeAccountGroupsJson(records: readonly AccountGroupExportRecord[]): string {
  return JSON.stringify(records, null, 2)
}

export function parseAccountGroupsJson(rawJson: string): { valid: boolean; records: AccountGroupExportRecord[]; error?: string } {
  try {
    const parsed: unknown = JSON.parse(rawJson)
    const list = Array.isArray(parsed) ? parsed : [parsed]
    if (list.length === 0) {
      return { valid: false, records: [], error: '导入数据为空' }
    }
    const records: AccountGroupExportRecord[] = []
    for (let i = 0; i < list.length; i++) {
      const item = list[i]
      if (!item || typeof item !== 'object') {
        return { valid: false, records: [], error: `第 ${i + 1} 条记录不是合法对象` }
      }
      const obj = item as Record<string, unknown>
      const groupCode = typeof obj.groupCode === 'string' ? obj.groupCode.trim() : ''
      const currencyUnit = typeof obj.currencyUnit === 'string' ? obj.currencyUnit.trim().toUpperCase() : ''
      if (!groupCode) {
        return { valid: false, records: [], error: `第 ${i + 1} 条记录缺少 groupCode` }
      }
      if (!currencyUnit || !getCurrencyMeta(currencyUnit)) {
        return { valid: false, records: [], error: `第 ${i + 1} 条记录货币 "${currencyUnit}" 不在支持列表中` }
      }
      const rootType = obj.rootType === undefined ? 'Real' : obj.rootType
      if (!isAccountGroupRoot(rootType)) {
        return { valid: false, records: [], error: `第 ${i + 1} 条记录的账户组类型仅支持 ${ACCOUNT_GROUP_ROOTS.join(' / ')}` }
      }
      const mcCheck =
        obj.addAdvanceCharge !== undefined && obj.compelCloseRatio !== undefined
          ? validateMarginCallAndStopOut(String(obj.addAdvanceCharge), String(obj.compelCloseRatio))
          : { valid: true }
      if (!mcCheck.valid) {
        return { valid: false, records: [], error: `第 ${i + 1} 条记录：${mcCheck.error}` }
      }
      records.push({
        groupCode,
        groupName: typeof obj.groupName === 'string' ? obj.groupName : groupCode,
        rootType,
        currencyUnit,
        currencyDecimal: Number.isInteger(Number(obj.currencyDecimal)) ? Number(obj.currencyDecimal) : 2,
        orderMode: typeof obj.orderMode === 'string' ? obj.orderMode : 'LOCKED_POSITION',
        addAdvanceCharge: obj.addAdvanceCharge !== undefined ? String(obj.addAdvanceCharge) : '50',
        compelCloseRatio: obj.compelCloseRatio !== undefined ? String(obj.compelCloseRatio) : '30',
        enableQphbcfjy: obj.enableQphbcfjy !== undefined ? Boolean(obj.enableQphbcfjy) : true,
        deductCreditOnNegBalance: Boolean(obj.deductCreditOnNegBalance),
        feeMode: obj.feeMode === 'HOLDING' || obj.feeMode === 'NONE' ? obj.feeMode : 'SWAP',
        expiryDays: obj.expiryDays !== undefined ? Number(obj.expiryDays) : 0,
        expiryBasis: obj.expiryBasis === 'REGISTER' || obj.expiryBasis === 'LAST_TRADE' ? obj.expiryBasis : 'LAST_ACCESS',
        remark: typeof obj.remark === 'string' ? obj.remark : ''
      })
    }
    return { valid: true, records }
  } catch {
    return { valid: false, records: [], error: 'JSON 解析失败，请检查文件格式' }
  }
}
