import Big from 'big.js'

export const WILDCARD_MAX_LENGTH = 512

export interface WildcardTreeNode {
  key: string
  label: string
  path: string
  isLeaf?: boolean
  disabled?: boolean
  children?: WildcardTreeNode[]
}

export type WildcardErrorCode = 'MAX_LENGTH_EXCEEDED' | 'DOUBLE_NEGATION' | 'EMPTY_NEGATION'

export interface WildcardValidationError {
  code: WildcardErrorCode
  message: string
  token?: string
  lineIndex?: number
}

export interface WildcardRule {
  raw: string
  pattern: string
  negated: boolean
  lineIndex: number
  hasPathSeparator: boolean
}

export interface WildcardParseResult {
  rules: WildcardRule[]
  errors: WildcardValidationError[]
  normalizedText: string
}

export interface WildcardEvaluateOptions {
  caseSensitive?: boolean
  maxLength?: number
}

export interface WildcardEvaluationResult<T> {
  matched: T[]
  excluded: T[]
  rules: WildcardRule[]
  errors: WildcardValidationError[]
}

export interface WildcardLengthValidation {
  valid: boolean
  length: number
  maxLength: number
  exceededBy: number
  message?: string
}

export interface SplitWildcardPathResult {
  directory: string
  name: string
  segments: string[]
}

export interface FieldValidationResult {
  valid: boolean
  message?: string
}

export type FieldLimitKey =
  | 'search'
  | 'nickname'
  | 'bio'
  | 'password'
  | 'phoneAreaCode'
  | 'phoneNumber'
  | 'verificationCode'
  | 'email'
  | 'tradeVolume'
  | 'tradePrice'
  | 'orderRemark'
  | 'accountRemark'
  | 'symbolCode'
  | 'symbolName'
  | 'symbolCategoryName'
  | 'remark'
  | 'wildcardExpression'

export interface FieldLimitSpec {
  minLength?: number
  maxLength?: number
  maxDecimals?: number
  maxValue?: string
  minValue?: string
  description: string
}

export const AVATAR_ALLOWED_EXTENSIONS = ['ico', 'jpeg', 'jpg', 'png', 'bmp'] as const
export const AVATAR_MAX_BYTES = 1024 * 1024
export const PASSWORD_ALLOWED_SPECIAL_CHARS = '`~!@#$%^&*()_+-=[]{}|\'";:<>?,./'

export const FIELD_LIMITS: Record<FieldLimitKey, FieldLimitSpec> = {
  search: { minLength: 0, maxLength: 64, description: 'Search input (0-64 visible chars & space)' },
  nickname: { minLength: 1, maxLength: 64, description: 'User/Account name or nickname (1-64)' },
  bio: { minLength: 0, maxLength: 256, description: 'User/Account bio/profile (0-256)' },
  password: { minLength: 8, maxLength: 64, description: 'Password (8-64 visible chars, no spaces)' },
  phoneAreaCode: { minLength: 2, maxLength: 5, description: 'Phone area code (+ and digits, 2-5)' },
  phoneNumber: { minLength: 8, maxLength: 15, description: 'Phone number (digits only, 8-15)' },
  verificationCode: { minLength: 6, maxLength: 6, description: 'Verification code (fixed 6 digits)' },
  email: { minLength: 6, maxLength: 128, description: 'Email address (6-128)' },
  tradeVolume: { maxDecimals: 8, minValue: '0', maxValue: '999999999', description: 'Trade volume/lots (max 8 decimals, max 999999999)' },
  tradePrice: { maxDecimals: 16, description: 'Trade price (max 16 decimals)' },
  orderRemark: { minLength: 0, maxLength: 64, description: 'Order remark (0-64)' },
  accountRemark: { minLength: 0, maxLength: 256, description: 'Account remark/tag (0-256)' },
  symbolCode: { minLength: 0, maxLength: 64, description: 'Symbol code (0-64, no <\'>:"/\\|?,*, leading ! disallowed)' },
  symbolName: { minLength: 0, maxLength: 256, description: 'Symbol name (0-256)' },
  symbolCategoryName: { minLength: 0, maxLength: 256, description: 'Symbol category name (0-256, no !/\\?,*)' },
  remark: { minLength: 0, maxLength: 256, description: 'General remark/description (0-256)' },
  wildcardExpression: { minLength: 0, maxLength: WILDCARD_MAX_LENGTH, description: 'Wildcard expression (0-512)' }
}

const PASSWORD_ALLOWED_CHAR_SET = new Set(PASSWORD_ALLOWED_SPECIAL_CHARS.split(''))
const SYMBOL_CODE_FORBIDDEN_RE = /[<>':"/\\|?,*]/
const SYMBOL_CATEGORY_FORBIDDEN_RE = /[!/\\?,*]/
const VISIBLE_OR_SPACE_RE = /^[\u0020-\u007E\u00A0-\uFFFF]*$/

export const STANDARD_CURRENCIES = [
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

export type StandardCurrencyCode = (typeof STANDARD_CURRENCIES)[number]

export interface CentCurrencyMeta {
  code: 'USC' | 'EUC' | 'GBC' | 'CHC' | 'AUC' | 'CAC'
  mainCurrency: 'USD' | 'EUR' | 'GBP' | 'CHF' | 'AUD' | 'CAD'
  ratio: '100'
  labelZh: string
  labelEn: string
}

export const CENT_CURRENCIES: readonly CentCurrencyMeta[] = [
  { code: 'USC', mainCurrency: 'USD', ratio: '100', labelZh: '美分', labelEn: 'US Cent' },
  { code: 'EUC', mainCurrency: 'EUR', ratio: '100', labelZh: '欧分', labelEn: 'Euro Cent' },
  { code: 'GBC', mainCurrency: 'GBP', ratio: '100', labelZh: '便士', labelEn: 'GB Pence' },
  { code: 'CHC', mainCurrency: 'CHF', ratio: '100', labelZh: '瑞分', labelEn: 'Swiss Centime' },
  { code: 'AUC', mainCurrency: 'AUD', ratio: '100', labelZh: '澳分', labelEn: 'Australian Cent' },
  { code: 'CAC', mainCurrency: 'CAD', ratio: '100', labelZh: '加分', labelEn: 'Canadian Cent' }
] as const

export type CentCurrencyCode = CentCurrencyMeta['code']

export const CENT_CURRENCY_CODES: readonly CentCurrencyCode[] = CENT_CURRENCIES.map((item) => item.code)

export const CENT_CURRENCY_MAP: Readonly<Record<CentCurrencyCode, CentCurrencyMeta>> = {
  USC: CENT_CURRENCIES[0],
  EUC: CENT_CURRENCIES[1],
  GBC: CENT_CURRENCIES[2],
  CHC: CENT_CURRENCIES[3],
  AUC: CENT_CURRENCIES[4],
  CAC: CENT_CURRENCIES[5]
}

export const ALL_CURRENCIES: readonly (StandardCurrencyCode | CentCurrencyCode)[] = [...STANDARD_CURRENCIES, ...CENT_CURRENCY_CODES]

export function isCentCurrency(code: string): code is CentCurrencyCode {
  return Object.prototype.hasOwnProperty.call(CENT_CURRENCY_MAP, code.trim().toUpperCase())
}

export function getMainCurrency(code: string): string {
  const normalized = code.trim().toUpperCase()
  if (isCentCurrency(normalized)) {
    return CENT_CURRENCY_MAP[normalized].mainCurrency
  }
  return normalized
}

export function convertCentToMain(amount: string, currency: string): string {
  const value = new Big(amount)
  if (isCentCurrency(currency)) {
    return value.div(CENT_CURRENCY_MAP[currency.trim().toUpperCase() as CentCurrencyCode].ratio).toFixed()
  }
  return value.toFixed()
}

export function convertMainToCent(amount: string, centCurrency: CentCurrencyCode): string {
  const value = new Big(amount)
  return value.times(CENT_CURRENCY_MAP[centCurrency].ratio).toFixed()
}

export function convertCurrencyToUsd(amount: string, currency: string, mainToUsdRate: string, decimals?: number): string {
  const mainAmount = new Big(convertCentToMain(amount, currency))
  const usdAmount = mainAmount.times(new Big(mainToUsdRate))
  if (typeof decimals === 'number') {
    return usdAmount.round(decimals, Big.roundHalfUp).toFixed(decimals)
  }
  return usdAmount.toFixed()
}

function escapeRegExp(text: string): string {
  return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
}

export function normalizePath(path: string): string {
  return path
    .trim()
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/')
}

export function splitWildcardPath(path: string): SplitWildcardPathResult {
  const cleaned = normalizePath(path)
  if (!cleaned) {
    return { directory: '', name: '', segments: [] }
  }
  const lastSlash = cleaned.lastIndexOf('/')
  if (lastSlash === -1) {
    return { directory: '', name: cleaned, segments: [cleaned] }
  }
  const directory = cleaned.slice(0, lastSlash)
  const name = cleaned.slice(lastSlash + 1)
  return {
    directory,
    name,
    segments: cleaned.split('/').filter(Boolean)
  }
}

export function validateWildcardLength(value: string, maxLength: number = WILDCARD_MAX_LENGTH): WildcardLengthValidation {
  const length = value.length
  const exceededBy = Math.max(0, length - maxLength)
  if (exceededBy > 0) {
    return {
      valid: false,
      length,
      maxLength,
      exceededBy,
      message: `最多可输入 ${maxLength} 个字符`
    }
  }
  return {
    valid: true,
    length,
    maxLength,
    exceededBy: 0
  }
}

export function splitWildcardTokens(input: string | readonly string[]): string[] {
  const rawLines = typeof input === 'string' ? input.split(/\r?\n/) : input
  const tokens: string[] = []
  for (const line of rawLines) {
    const trimmedLine = line.trim()
    if (!trimmedLine) continue
    const parts = trimmedLine.split(',')
    for (const part of parts) {
      const trimmed = part.trim()
      if (trimmed) {
        tokens.push(trimmed)
      }
    }
  }
  return tokens
}

export function formatWildcardTokens(tokens: readonly string[]): string {
  return tokens
    .map((token) => token.trim())
    .filter(Boolean)
    .join(', ')
}

export function normalizeWildcardPattern(pattern: string): string {
  let normalized = pattern.trim()
  if (normalized === '*' || normalized === '/*') {
    return '*'
  }
  if (normalized.startsWith('/')) {
    normalized = normalized.replace(/^\/+/, '')
  }
  if (normalized.endsWith('/')) {
    normalized = `${normalized}*`
  }
  return normalized
}

export function parseWildcardExpression(input: string | readonly string[], maxLength: number = WILDCARD_MAX_LENGTH): WildcardParseResult {
  const rawText = typeof input === 'string' ? input : formatWildcardTokens(input)
  const errors: WildcardValidationError[] = []

  const lengthCheck = validateWildcardLength(rawText, maxLength)
  if (!lengthCheck.valid) {
    errors.push({
      code: 'MAX_LENGTH_EXCEEDED',
      message: lengthCheck.message || `最多可输入 ${maxLength} 个字符`
    })
  }

  const tokens = splitWildcardTokens(input)
  const rules: WildcardRule[] = []

  tokens.forEach((token, index) => {
    if (token.startsWith('!!')) {
      errors.push({
        code: 'DOUBLE_NEGATION',
        message: `不支持连续的 !! 排除符: ${token}`,
        token,
        lineIndex: index
      })
      return
    }

    const negated = token.startsWith('!')
    const body = negated ? token.slice(1).trim() : token
    if (negated && !body) {
      errors.push({
        code: 'EMPTY_NEGATION',
        message: '排除符 ! 后不能为空',
        token,
        lineIndex: index
      })
      return
    }

    const pattern = normalizeWildcardPattern(body)
    rules.push({
      raw: token,
      pattern,
      negated,
      lineIndex: index,
      hasPathSeparator: pattern.includes('/')
    })
  })

  return {
    rules,
    errors,
    normalizedText: formatWildcardTokens(tokens)
  }
}

export function matchWildcardPattern(candidate: string, rawPattern: string, caseSensitive = false): boolean {
  const pattern = normalizeWildcardPattern(rawPattern)
  const target = normalizePath(candidate)

  if (!pattern) return false
  if (pattern === '*') return target.length > 0

  const regexSource = `^${pattern
    .split('*')
    .map((segment) => escapeRegExp(segment))
    .join('.*')}$`
  const regex = new RegExp(regexSource, caseSensitive ? '' : 'i')
  return regex.test(target)
}

export function matchWildcardExpression(
  candidate: string,
  expression: string | readonly string[],
  options: WildcardEvaluateOptions = {}
): boolean {
  const { caseSensitive = false } = options
  const parsed = parseWildcardExpression(expression, options.maxLength ?? Number.MAX_SAFE_INTEGER)
  if (parsed.rules.length === 0) {
    return false
  }

  const target = normalizePath(candidate)
  if (!target) {
    return false
  }

  // CT4 rule (20260320): standalone `!A` means `*, !A`.
  let matched = parsed.rules[0].negated

  for (const rule of parsed.rules) {
    const isHit = matchWildcardPattern(target, rule.pattern, caseSensitive)
    if (rule.negated) {
      if (isHit) {
        matched = false
      }
    } else if (isHit) {
      matched = true
    }
  }

  return matched
}

export function evaluateWildcardExpression<T>(
  items: readonly T[],
  expression: string | readonly string[],
  getPath: (item: T) => string,
  options: WildcardEvaluateOptions = {}
): WildcardEvaluationResult<T> {
  const { caseSensitive = false, maxLength = WILDCARD_MAX_LENGTH } = options
  const parsed = parseWildcardExpression(expression, maxLength)

  if (parsed.rules.length === 0) {
    return {
      matched: [],
      excluded: [...items],
      rules: parsed.rules,
      errors: parsed.errors
    }
  }

  const startsWithNegation = parsed.rules[0].negated
  const matched: T[] = []
  const excluded: T[] = []

  for (const item of items) {
    const target = normalizePath(getPath(item))
    let isMatched = target.length > 0 ? startsWithNegation : false

    if (target.length > 0) {
      for (const rule of parsed.rules) {
        const isHit = matchWildcardPattern(target, rule.pattern, caseSensitive)
        if (rule.negated) {
          if (isHit) {
            isMatched = false
          }
        } else if (isHit) {
          isMatched = true
        }
      }
    }

    if (isMatched) {
      matched.push(item)
    } else {
      excluded.push(item)
    }
  }

  return {
    matched,
    excluded,
    rules: parsed.rules,
    errors: parsed.errors
  }
}

export function isFolderNode(node: WildcardTreeNode): boolean {
  if (typeof node.isLeaf === 'boolean') {
    return !node.isLeaf
  }
  return Array.isArray(node.children)
}

export function pruneEmptyFolders(nodes: readonly WildcardTreeNode[]): WildcardTreeNode[] {
  const result: WildcardTreeNode[] = []
  for (const node of nodes) {
    if (!isFolderNode(node)) {
      result.push({ ...node, isLeaf: true })
      continue
    }
    const prunedChildren = pruneEmptyFolders(node.children || [])
    if (prunedChildren.length > 0) {
      result.push({
        ...node,
        isLeaf: false,
        children: prunedChildren
      })
    }
  }
  return result
}

export function sortWildcardTree(nodes: readonly WildcardTreeNode[]): WildcardTreeNode[] {
  const folders: WildcardTreeNode[] = []
  const leaves: WildcardTreeNode[] = []

  for (const node of nodes) {
    if (isFolderNode(node)) {
      folders.push({
        ...node,
        isLeaf: false,
        children: sortWildcardTree(node.children || [])
      })
    } else {
      leaves.push({ ...node, isLeaf: true })
    }
  }

  // Prototype rule: preserve directory order; sort leaf items inside a directory alphabetically by code/label.
  leaves.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
  return [...folders, ...leaves]
}

export function flattenLeafNodes(nodes: readonly WildcardTreeNode[]): WildcardTreeNode[] {
  const leaves: WildcardTreeNode[] = []
  const visit = (list: readonly WildcardTreeNode[]) => {
    for (const node of list) {
      if (isFolderNode(node)) {
        visit(node.children || [])
      } else {
        leaves.push(node)
      }
    }
  }
  visit(nodes)
  return leaves
}

export function countLeafDescendants(node: WildcardTreeNode): number {
  if (!isFolderNode(node)) {
    return 1
  }
  return (node.children || []).reduce((sum, child) => sum + countLeafDescendants(child), 0)
}

export function getDescendantLeafPaths(node: WildcardTreeNode): string[] {
  if (!isFolderNode(node)) {
    return [normalizePath(node.path)]
  }
  return flattenLeafNodes(node.children || []).map((leaf) => normalizePath(leaf.path))
}

export function collapseSelectedPaths(
  tree: readonly WildcardTreeNode[],
  selectedLeafPaths: readonly string[],
  options: { collapseAllToStar?: boolean } = {}
): string[] {
  const { collapseAllToStar = true } = options
  const pruned = pruneEmptyFolders(tree)
  const selectedSet = new Set(selectedLeafPaths.map((p) => normalizePath(p)).filter(Boolean))

  if (selectedSet.size === 0 || pruned.length === 0) {
    return []
  }

  const allLeaves = flattenLeafNodes(pruned).map((leaf) => normalizePath(leaf.path))
  if (collapseAllToStar && allLeaves.length > 0 && allLeaves.every((leafPath) => selectedSet.has(leafPath))) {
    return ['*']
  }

  const visit = (node: WildcardTreeNode): { allSelected: boolean; tokens: string[] } => {
    if (!isFolderNode(node)) {
      const normalized = normalizePath(node.path)
      const isSelected = selectedSet.has(normalized)
      return {
        allSelected: isSelected,
        tokens: isSelected ? [normalized] : []
      }
    }

    const children = node.children || []
    if (children.length === 0) {
      return { allSelected: false, tokens: [] }
    }

    const childResults = children.map((child) => visit(child))
    const allChildrenSelected = childResults.every((res) => res.allSelected)

    if (allChildrenSelected) {
      return {
        allSelected: true,
        tokens: [`${normalizePath(node.path)}/*`]
      }
    }

    return {
      allSelected: false,
      tokens: childResults.flatMap((res) => res.tokens)
    }
  }

  return pruned.flatMap((node) => visit(node).tokens)
}

export function invertSelectedLeafPaths(tree: readonly WildcardTreeNode[], selectedLeafPaths: readonly string[]): string[] {
  const pruned = pruneEmptyFolders(tree)
  const selectedSet = new Set(selectedLeafPaths.map((p) => normalizePath(p)))
  return flattenLeafNodes(pruned)
    .filter((leaf) => !leaf.disabled)
    .map((leaf) => normalizePath(leaf.path))
    .filter((leafPath) => !selectedSet.has(leafPath))
}

/**
 * Multi-select uncheck boundary rule from prototype (`【多选】级联选择器`):
 * Unchecking leaf `A/A1` removes all duplicate exact occurrences of `A/A1` (both checked & manually typed),
 * while preserving manually entered wildcard tokens such as `A/*`.
 */
export function removeExactLeafFromTokens(tokens: readonly string[], leafPath: string, caseSensitive = false): string[] {
  const target = normalizePath(leafPath)
  const targetComparable = caseSensitive ? target : target.toLowerCase()
  return tokens.filter((token) => {
    const trimmed = token.trim()
    if (trimmed.startsWith('!') || trimmed.includes('*')) {
      return true
    }
    const normalized = normalizePath(trimmed)
    const comparable = caseSensitive ? normalized : normalized.toLowerCase()
    return comparable !== targetComparable
  })
}

export function groupMatchedByCategory(
  tree: readonly WildcardTreeNode[],
  expression: string | readonly string[],
  options: WildcardEvaluateOptions = {}
): {
  groups: { category: string; items: WildcardTreeNode[] }[]
  totalMatched: number
  errors: WildcardValidationError[]
} {
  const pruned = sortWildcardTree(pruneEmptyFolders(tree))
  const allLeaves = flattenLeafNodes(pruned)
  const evaluation = evaluateWildcardExpression(allLeaves, expression, (leaf) => leaf.path, options)

  const categoryOrder: string[] = []
  const categoryMap = new Map<string, WildcardTreeNode[]>()

  for (const root of pruned) {
    const rootName = isFolderNode(root) ? root.label : 'Root'
    if (!categoryMap.has(rootName)) {
      categoryOrder.push(rootName)
      categoryMap.set(rootName, [])
    }
  }

  for (const leaf of evaluation.matched) {
    const split = splitWildcardPath(leaf.path)
    const topCategory = split.segments.length > 1 ? split.segments[0] : 'Root'
    if (!categoryMap.has(topCategory)) {
      categoryOrder.push(topCategory)
      categoryMap.set(topCategory, [])
    }
    categoryMap.get(topCategory)?.push(leaf)
  }

  const groups = categoryOrder
    .map((category) => ({
      category,
      items: categoryMap.get(category) || []
    }))
    .filter((group) => group.items.length > 0)

  return {
    groups,
    totalMatched: evaluation.matched.length,
    errors: evaluation.errors
  }
}

// ============================================================================
// Global Field Validators (`通用信息限制`)
// ============================================================================

export function validatePassword(value: string): FieldValidationResult {
  if (value.length < 8 || value.length > 64) {
    return { valid: false, message: '密码长度需在 8 到 64 个字符之间' }
  }
  for (const ch of value) {
    if (/\s/.test(ch)) {
      return { valid: false, message: '密码格式不正确：不允许包含空格' }
    }
    const isAsciiAlphaNum = /[A-Za-z0-9]/.test(ch)
    if (!isAsciiAlphaNum && !PASSWORD_ALLOWED_CHAR_SET.has(ch)) {
      return { valid: false, message: `密码格式不正确：包含不支持的字符 "${ch}"` }
    }
  }
  return { valid: true }
}

export function validateSymbolCode(value: string): FieldValidationResult {
  if (value.length > 64) {
    return { valid: false, message: '品种代码长度不能超过 64 个字符' }
  }
  if (value.startsWith('!')) {
    return { valid: false, message: '品种代码不允许以 ! 开头' }
  }
  if (SYMBOL_CODE_FORBIDDEN_RE.test(value)) {
    return { valid: false, message: '品种代码不支持字符 <\'>:"/\\|?,*' }
  }
  return { valid: true }
}

export function validateSymbolCategoryName(value: string): FieldValidationResult {
  if (value.length > 256) {
    return { valid: false, message: '品种目录名称长度不能超过 256 个字符' }
  }
  if (SYMBOL_CATEGORY_FORBIDDEN_RE.test(value)) {
    return { valid: false, message: '品种目录名称不支持特殊字符 !/\\?,*' }
  }
  return { valid: true }
}

function countDecimals(value: string): number {
  const trimmed = value.trim()
  const dotIdx = trimmed.indexOf('.')
  if (dotIdx === -1) return 0
  return trimmed.slice(dotIdx + 1).length
}

export function validateTradeVolume(value: string): FieldValidationResult {
  const trimmed = value.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return { valid: false, message: '交易手数必须为非负数值' }
  }
  if (countDecimals(trimmed) > 8) {
    return { valid: false, message: '交易手数最多支持 8 位小数' }
  }
  const num = new Big(trimmed)
  if (num.gt(new Big('999999999'))) {
    return { valid: false, message: '交易手数最大值为 999999999' }
  }
  return { valid: true }
}

export function validateTradePrice(value: string): FieldValidationResult {
  const trimmed = value.trim()
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return { valid: false, message: '交易价格必须为有效数值' }
  }
  if (countDecimals(trimmed) > 16) {
    return { valid: false, message: '交易价格最多支持 16 位小数' }
  }
  return { valid: true }
}

export function validateFieldLimit(field: FieldLimitKey, value: string): FieldValidationResult {
  if (field === 'password') return validatePassword(value)
  if (field === 'symbolCode') return validateSymbolCode(value)
  if (field === 'symbolCategoryName') return validateSymbolCategoryName(value)
  if (field === 'tradeVolume') return validateTradeVolume(value)
  if (field === 'tradePrice') return validateTradePrice(value)
  if (field === 'wildcardExpression') {
    const parsed = parseWildcardExpression(value, WILDCARD_MAX_LENGTH)
    return parsed.errors.length === 0 ? { valid: true } : { valid: false, message: parsed.errors[0].message }
  }

  const spec = FIELD_LIMITS[field]
  if (field === 'phoneAreaCode') {
    if (!/^\+?\d+$/.test(value) || value.length < 2 || value.length > 5) {
      return { valid: false, message: '手机区号仅支持 + 和数字，长度 2-5 位' }
    }
    return { valid: true }
  }
  if (field === 'phoneNumber') {
    if (!/^\d{8,15}$/.test(value)) {
      return { valid: false, message: '手机号码仅支持数字，长度 8-15 位' }
    }
    return { valid: true }
  }
  if (field === 'verificationCode') {
    if (!/^\d{6}$/.test(value)) {
      return { valid: false, message: '验证码必须为 6 位数字' }
    }
    return { valid: true }
  }

  if (typeof spec.minLength === 'number' && value.length < spec.minLength) {
    return { valid: false, message: `长度不能少于 ${spec.minLength} 个字符` }
  }
  if (typeof spec.maxLength === 'number' && value.length > spec.maxLength) {
    return { valid: false, message: `长度不能超过 ${spec.maxLength} 个字符` }
  }
  if (!VISIBLE_OR_SPACE_RE.test(value)) {
    return { valid: false, message: '包含非法不可见控制字符' }
  }
  return { valid: true }
}

// ============================================================================
// PnL Calculation Helpers (using big.js)
// ============================================================================

export type TradeSide = 'BUY' | 'SELL'
export type PnlCalculationType = 'FOREX' | 'CFD' | 'FUTURES' | 'BOND'

export interface BasePnlParams {
  calculationType: PnlCalculationType
  side: TradeSide
  openPrice: string
  closePrice: string
  lots: string
  contractSize?: string
  /** Futures tick value (报价价格) */
  tickValue?: string
  /** Futures tick size (报价大小) */
  tickSize?: string
  /** Bond face value (面值) */
  faceValue?: string
  /** Bond accrued interest per unit (应计利息) */
  accruedInterest?: string
}

export interface PnlRateQuote {
  bid: string
  ask: string
}

export interface PnlConversionParams {
  /** Direct quote/deposit rate: multiply base PnL by rate */
  quoteToDepositRate?: string | PnlRateQuote
  /** Inverse deposit/quote rate: divide base PnL by rate */
  depositToQuoteRate?: string | PnlRateQuote
  /** USD transit conversion when no direct quote exists */
  usdTransit?: {
    quoteToUsdRate: string
    usdToDepositRate: string
  }
  /** Optional deposit currency; cent currencies multiply main-currency result by 100 when mainRateIsForMainCurrency is true */
  depositCurrency?: string
  mainRateIsForMainCurrency?: boolean
  /** Decimal places for final rounding (profit/deposit currency precision) */
  decimals?: number
}

export interface CalculatedPnlResult {
  basePnl: string
  depositPnl: string
}

/**
 * Pure PnL in quote/profit currency.
 * Sell side consistently uses `(openPrice - closePrice)` (resolving the prototype FX sell typo).
 */
export function calculateBasePnl(params: BasePnlParams): string {
  const open = new Big(params.openPrice)
  const close = new Big(params.closePrice)
  const lots = new Big(params.lots)
  const priceDiff = params.side === 'BUY' ? close.minus(open) : open.minus(close)

  switch (params.calculationType) {
    case 'FOREX':
    case 'CFD': {
      const contractSize = new Big(params.contractSize ?? '1')
      return priceDiff.times(contractSize).times(lots).toFixed()
    }
    case 'FUTURES': {
      const tickValue = new Big(params.tickValue ?? '1')
      const tickSize = new Big(params.tickSize ?? '1')
      if (tickSize.eq(0)) {
        throw new Error('tickSize cannot be zero')
      }
      return priceDiff.times(lots).times(tickValue).div(tickSize).toFixed()
    }
    case 'BOND': {
      const faceValue = new Big(params.faceValue ?? '100')
      const contractSize = new Big(params.contractSize ?? '1')
      const accruedInterest = new Big(params.accruedInterest ?? '0')
      const principalPnl = priceDiff.div(100).times(faceValue).times(lots).times(contractSize)
      const interestPart = accruedInterest.times(lots).times(contractSize)
      return principalPnl.plus(interestPart).toFixed()
    }
  }
}

function selectConversionRate(
  rate: string | PnlRateQuote,
  calculationType: PnlCalculationType,
  side: TradeSide,
  basePnl: Big,
  isInverseDivide: boolean
): Big {
  if (typeof rate === 'string') {
    return new Big(rate)
  }

  if (calculationType === 'FOREX') {
    if (side === 'BUY') {
      return new Big(isInverseDivide ? rate.ask : rate.bid)
    }
    return new Big(isInverseDivide ? rate.bid : rate.ask)
  }

  // CFD / Futures / Bond: profit uses ask(mul)/bid(div), loss uses bid(mul)/ask(div)
  const isProfit = basePnl.gte(0)
  if (isProfit) {
    return new Big(isInverseDivide ? rate.bid : rate.ask)
  }
  return new Big(isInverseDivide ? rate.ask : rate.bid)
}

export function convertPnlToDepositCurrency(
  basePnlStr: string,
  calculationType: PnlCalculationType,
  side: TradeSide,
  conversion: PnlConversionParams = {}
): string {
  const basePnl = new Big(basePnlStr)
  let depositPnl = basePnl

  if (conversion.quoteToDepositRate !== undefined) {
    const rate = selectConversionRate(conversion.quoteToDepositRate, calculationType, side, basePnl, false)
    depositPnl = basePnl.times(rate)
  } else if (conversion.depositToQuoteRate !== undefined) {
    const rate = selectConversionRate(conversion.depositToQuoteRate, calculationType, side, basePnl, true)
    if (rate.eq(0)) {
      throw new Error('Conversion rate cannot be zero')
    }
    depositPnl = basePnl.div(rate)
  } else if (conversion.usdTransit) {
    const toUsd = new Big(conversion.usdTransit.quoteToUsdRate)
    const usdToDeposit = new Big(conversion.usdTransit.usdToDepositRate)
    depositPnl = basePnl.times(toUsd).times(usdToDeposit)
  }

  if (conversion.mainRateIsForMainCurrency && conversion.depositCurrency && isCentCurrency(conversion.depositCurrency)) {
    depositPnl = depositPnl.times(100)
  }

  if (typeof conversion.decimals === 'number') {
    return depositPnl.round(conversion.decimals, Big.roundHalfUp).toFixed(conversion.decimals)
  }

  return depositPnl.toFixed()
}

export function calculatePnl(params: BasePnlParams, conversion: PnlConversionParams = {}): CalculatedPnlResult {
  const basePnl = calculateBasePnl(params)
  const depositPnl = convertPnlToDepositCurrency(basePnl, params.calculationType, params.side, conversion)
  return { basePnl, depositPnl }
}

// ============================================================================
// Withdrawal & Credit Out Helpers (`min(balance, freeMargin)`)
// ============================================================================

export function calculateMaxWithdrawable(balance: string, freeMargin: string, decimals?: number): string {
  const bal = new Big(balance)
  const free = new Big(freeMargin)
  if (bal.lte(0) || free.lte(0)) {
    return typeof decimals === 'number' ? new Big(0).toFixed(decimals) : '0'
  }
  const cap = bal.gt(free) ? free : bal
  if (typeof decimals === 'number') {
    return cap.round(decimals, Big.roundDown).toFixed(decimals)
  }
  return cap.toFixed()
}

export interface WithdrawalValidationResult {
  valid: boolean
  maxWithdrawable: string
  message?: string
}

export function validateWithdrawalAmount(
  amount: string,
  balance: string,
  freeMargin: string,
  options: { skipMarginCheck?: boolean; decimals?: number } = {}
): WithdrawalValidationResult {
  const maxWithdrawable = calculateMaxWithdrawable(balance, freeMargin, options.decimals)
  let requested: Big
  try {
    requested = new Big(amount)
  } catch {
    return { valid: false, maxWithdrawable, message: '请输入有效的出金金额' }
  }

  if (requested.lte(0)) {
    return { valid: false, maxWithdrawable, message: '出金金额必须大于 0' }
  }

  if (!options.skipMarginCheck && requested.gt(new Big(maxWithdrawable))) {
    return {
      valid: false,
      maxWithdrawable,
      message: `出金金额不能超过最大可取金额 ${maxWithdrawable}`
    }
  }

  return { valid: true, maxWithdrawable }
}

export function validateCreditOutAmount(
  amount: string,
  credit: string,
  options: { skipCheck?: boolean; decimals?: number } = {}
): { valid: boolean; maxCreditOut: string; message?: string } {
  const creditVal = new Big(credit)
  const maxCreditBig = creditVal.gt(0) ? creditVal : new Big(0)
  const maxCreditOut =
    typeof options.decimals === 'number'
      ? maxCreditBig.round(options.decimals, Big.roundDown).toFixed(options.decimals)
      : maxCreditBig.toFixed()

  let requested: Big
  try {
    requested = new Big(amount)
  } catch {
    return { valid: false, maxCreditOut, message: '请输入有效的信用金扣除金额' }
  }

  if (requested.lte(0)) {
    return { valid: false, maxCreditOut, message: '信用金扣除金额必须大于 0' }
  }

  if (!options.skipCheck && requested.gt(new Big(maxCreditOut))) {
    return {
      valid: false,
      maxCreditOut,
      message: `扣除金额不能超过当前信用金 ${maxCreditOut}`
    }
  }

  return { valid: true, maxCreditOut }
}
