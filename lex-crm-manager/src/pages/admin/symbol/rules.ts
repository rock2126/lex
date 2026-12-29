import Big from 'big.js'

export type LocaleCode =
  | 'en-US'
  | 'zh-CN'
  | 'zh-TW'
  | 'es-ES'
  | 'ar-SA'
  | 'id-ID'
  | 'ms-MY'
  | 'vi-VN'
  | 'th-TH'
  | 'fr-FR'
  | 'it-IT'
  | 'tr-TR'
  | 'ru-RU'

export type LocaleOption = {
  code: LocaleCode
  label: string
  required?: boolean
}

export const SUPPORTED_13_LOCALES: readonly LocaleOption[] = [
  { code: 'en-US', label: 'English', required: true },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'es-ES', label: 'Español (西班牙语)' },
  { code: 'ar-SA', label: 'العربية (阿拉伯语)' },
  { code: 'id-ID', label: 'Bahasa Indonesia (印尼语)' },
  { code: 'ms-MY', label: 'Bahasa Melayu (马来语)' },
  { code: 'vi-VN', label: 'Tiếng Việt (越南语)' },
  { code: 'th-TH', label: 'ไทย (泰语)' },
  { code: 'fr-FR', label: 'Français (法语)' },
  { code: 'it-IT', label: 'Italiano (意大利语)' },
  { code: 'tr-TR', label: 'Türkçe (土耳其语)' },
  { code: 'ru-RU', label: 'Русский (俄语)' }
] as const

export const MAX_CATEGORY_DEPTH = 7
export const LEVERAGE_RULE_CAP = 30
export const MAX_SUB_SESSIONS_PER_DAY = 7
export const MINUTES_PER_DAY = 1440
export const INTERNAL_BROKERS_CATEGORY = '_internal_brokers'

export const SYMBOL_BATCH_DISABLED_FIELDS: readonly string[] = ['symbol', 'alias', 'isin', 'localeNames'] as const

const INVALID_CATEGORY_NAME_REGEX = /[!/\\?,*]/
const INVALID_SYMBOL_CODE_REGEX = /[<>':"/\\|?,*\s]/

export type LocaleNameMap = Partial<Record<LocaleCode, string>>

export type CategoryTreeNode = {
  id: string
  parentId?: string
  title: string
  localeNames?: LocaleNameMap
  iconUrl?: string
  status?: 'ENABLE' | 'DISABLED'
  sortOrder?: number
  symbolCount?: number
  openPositionCount?: number
  children?: CategoryTreeNode[]
}

export type ValidationResult = {
  valid: boolean
  error?: string
  warning?: string
}

export function resolveLocalizedName(localeNames: LocaleNameMap | undefined, fallbackTitle: string, currentLocale: string): string {
  if (!localeNames) return fallbackTitle
  const direct = localeNames[currentLocale as LocaleCode]
  if (direct && direct.trim()) return direct.trim()
  if (localeNames['en-US'] && localeNames['en-US'].trim()) return localeNames['en-US'].trim()
  const firstNonEmpty = Object.values(localeNames).find((v) => typeof v === 'string' && v.trim().length > 0)
  return firstNonEmpty?.trim() || fallbackTitle
}

export function getCategoryNodeDepth(tree: readonly CategoryTreeNode[], targetId: string, currentDepth = 1): number {
  for (const node of tree) {
    if (String(node.id) === String(targetId)) {
      return currentDepth
    }
    if (node.children?.length) {
      const found = getCategoryNodeDepth(node.children, targetId, currentDepth + 1)
      if (found > 0) return found
    }
  }
  return 0
}

export function getSubtreeHeight(node: CategoryTreeNode): number {
  if (!node.children || node.children.length === 0) return 1
  let maxChild = 0
  for (const child of node.children) {
    const h = getSubtreeHeight(child)
    if (h > maxChild) maxChild = h
  }
  return 1 + maxChild
}

export function findCategoryNode(tree: readonly CategoryTreeNode[], targetId: string): CategoryTreeNode | undefined {
  for (const node of tree) {
    if (String(node.id) === String(targetId)) return node
    if (node.children?.length) {
      const found = findCategoryNode(node.children, targetId)
      if (found) return found
    }
  }
  return undefined
}

export function getSiblingNodes(tree: readonly CategoryTreeNode[], parentId?: string): CategoryTreeNode[] {
  if (!parentId || parentId === '0') {
    return [...tree]
  }
  const parent = findCategoryNode(tree, parentId)
  return parent?.children ? [...parent.children] : []
}

export function collectSubtreeOpenPositions(node: CategoryTreeNode): number {
  let total = Number(node.openPositionCount || 0)
  if (node.children?.length) {
    for (const child of node.children) {
      total += collectSubtreeOpenPositions(child)
    }
  }
  return total
}

export function validateCategoryCreateDepth(tree: readonly CategoryTreeNode[], parentId?: string): ValidationResult {
  if (!parentId || parentId === '0') {
    return { valid: true }
  }
  const parentDepth = getCategoryNodeDepth(tree, parentId)
  if (parentDepth <= 0) {
    return { valid: false, error: '父级目录不存在' }
  }
  if (parentDepth + 1 > MAX_CATEGORY_DEPTH) {
    return { valid: false, error: `已达到最大支持层级（${MAX_CATEGORY_DEPTH}级）` }
  }
  return { valid: true }
}

export function validateCategoryMoveDepth(tree: readonly CategoryTreeNode[], dragId: string, newParentId?: string): ValidationResult {
  const dragNode = findCategoryNode(tree, dragId)
  if (!dragNode) {
    return { valid: false, error: '目录不存在' }
  }
  if (dragNode.title === INTERNAL_BROKERS_CATEGORY) {
    return { valid: false, error: '系统保留分类 _internal_brokers 不可移动' }
  }
  if (newParentId && newParentId !== '0') {
    if (String(newParentId) === String(dragId) || findCategoryNode(dragNode.children || [], newParentId)) {
      return { valid: false, error: '不能将目录移动到自身或子目录下' }
    }
    const parentDepth = getCategoryNodeDepth(tree, newParentId)
    const subtreeHeight = getSubtreeHeight(dragNode)
    if (parentDepth + subtreeHeight > MAX_CATEGORY_DEPTH) {
      return { valid: false, error: `已达到最大支持层级（${MAX_CATEGORY_DEPTH}级）` }
    }
  }
  return { valid: true }
}

export function validateCategoryLocaleNames(params: {
  localeNames: LocaleNameMap
  siblings: readonly CategoryTreeNode[]
  editingId?: string
}): ValidationResult {
  const { localeNames, siblings, editingId } = params
  const enName = (localeNames['en-US'] || '').trim()
  if (!enName) {
    return { valid: false, error: 'English 类别名称为必填项' }
  }

  for (const [locale, rawVal] of Object.entries(localeNames)) {
    const val = (rawVal || '').trim()
    if (!val) continue
    if (val.length > 256) {
      return { valid: false, error: `${locale} 目录名称不可超过 256 个字符` }
    }
    if (INVALID_CATEGORY_NAME_REGEX.test(val)) {
      return { valid: false, error: `${locale} 目录名称不支持 !/\\?,* 特殊字符` }
    }
    const normalized = val.toLowerCase()
    for (const sibling of siblings) {
      if (editingId && String(sibling.id) === String(editingId)) continue
      const siblingTitle = (sibling.title || '').trim().toLowerCase()
      if (siblingTitle === normalized) {
        return { valid: false, error: `同级别目录名称 "${val}" 已存在` }
      }
      if (sibling.localeNames) {
        for (const sibLocaleVal of Object.values(sibling.localeNames)) {
          if ((sibLocaleVal || '').trim().toLowerCase() === normalized) {
            return { valid: false, error: `同级别目录名称 "${val}" 已存在` }
          }
        }
      }
    }
  }
  return { valid: true }
}

export function checkCategoryPositionGuard(node: CategoryTreeNode, action: 'delete' | 'disable'): ValidationResult {
  if (node.title === INTERNAL_BROKERS_CATEGORY) {
    return { valid: false, error: '系统保留分类 _internal_brokers 不可编辑或删除' }
  }
  const openPos = collectSubtreeOpenPositions(node)
  if (action === 'delete' && openPos > 0) {
    return { valid: false, error: '该目录下的品种存在持仓订单，无法删除！' }
  }
  if (action === 'disable' && openPos > 0) {
    return {
      valid: true,
      warning: `该目录下存在 ${openPos} 笔持仓订单。禁用目录将隐藏客户端展示，但不影响现有品种的平仓和交易状态。`
    }
  }
  return { valid: true }
}

export function reorderTreeSiblings(
  tree: readonly CategoryTreeNode[],
  nodeId: string,
  direction: 'up' | 'down'
): { tree: CategoryTreeNode[]; moved: boolean } {
  let moved = false
  const walk = (nodes: readonly CategoryTreeNode[]): CategoryTreeNode[] => {
    const idx = nodes.findIndex((n) => String(n.id) === String(nodeId))
    if (idx !== -1) {
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1
      if (targetIdx < 0 || targetIdx >= nodes.length) {
        return nodes.map((n) => ({ ...n }))
      }
      const next = nodes.map((n) => ({ ...n }))
      const [item] = next.splice(idx, 1)
      next.splice(targetIdx, 0, item)
      moved = true
      return next.map((n, order) => ({ ...n, sortOrder: order }))
    }
    return nodes.map((n) => ({
      ...n,
      children: n.children ? walk(n.children) : undefined
    }))
  }
  return { tree: walk(tree), moved }
}

export function moveCategoryTreeNode(
  tree: readonly CategoryTreeNode[],
  dragId: string,
  dropId: string,
  dropPosition: 'inside' | 'before' | 'after'
): { tree: CategoryTreeNode[]; error?: string } {
  const dragNode = findCategoryNode(tree, dragId)
  const dropNode = findCategoryNode(tree, dropId)
  if (!dragNode || !dropNode) {
    return { tree: [...tree], error: '节点不存在' }
  }
  const targetParentId = dropPosition === 'inside' ? dropNode.id : dropNode.parentId || '0'
  const depthCheck = validateCategoryMoveDepth(tree, dragId, targetParentId)
  if (!depthCheck.valid) {
    return { tree: [...tree], error: depthCheck.error }
  }

  let extracted: CategoryTreeNode | undefined
  const removeNode = (nodes: readonly CategoryTreeNode[]): CategoryTreeNode[] => {
    const res: CategoryTreeNode[] = []
    for (const n of nodes) {
      if (String(n.id) === String(dragId)) {
        extracted = { ...n, parentId: targetParentId }
        continue
      }
      res.push({
        ...n,
        children: n.children ? removeNode(n.children) : undefined
      })
    }
    return res
  }

  const pruned = removeNode(tree)
  if (!extracted) return { tree: [...tree], error: '无法提取节点' }

  const insertNode = (nodes: readonly CategoryTreeNode[]): CategoryTreeNode[] => {
    const res: CategoryTreeNode[] = []
    for (const n of nodes) {
      if (String(n.id) === String(dropId)) {
        if (dropPosition === 'before') {
          res.push(extracted as CategoryTreeNode)
          res.push({ ...n })
        } else if (dropPosition === 'after') {
          res.push({ ...n })
          res.push(extracted as CategoryTreeNode)
        } else {
          res.push({
            ...n,
            children: [...(n.children || []), extracted as CategoryTreeNode]
          })
        }
      } else {
        res.push({
          ...n,
          children: n.children ? insertNode(n.children) : undefined
        })
      }
    }
    return res
  }

  return { tree: insertNode(pruned) }
}

// ============================================================================
// Symbol Wildcard (* / !) Search & Ranking
// ============================================================================

export function isInvalidSymbolWildcardQuery(query: string): boolean {
  const trimmed = query.trim()
  if (!trimmed) return false
  return /^[!*]+$/.test(trimmed)
}

function escapeRegexLiteral(input: string): string {
  return input.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
}

function compileSinglePattern(pattern: string): RegExp {
  const parts = pattern.split('*').map(escapeRegexLiteral)
  return new RegExp(`^${parts.join('.*')}$`, 'i')
}

export function matchSymbolWildcard(text: string, rawQuery: string): { matched: boolean; exact: boolean; index: number } {
  const query = rawQuery.trim()
  if (!query) return { matched: true, exact: false, index: 0 }
  if (isInvalidSymbolWildcardQuery(query)) {
    return { matched: false, exact: false, index: -1 }
  }

  const isNegated = query.startsWith('!')
  const pattern = isNegated ? query.slice(1) : query
  const hasWildcard = pattern.includes('*')
  const candidate = text.trim()

  let positiveMatch = false
  let index = -1
  let exact = false

  if (hasWildcard) {
    const regex = compileSinglePattern(pattern)
    positiveMatch = regex.test(candidate)
    if (positiveMatch) {
      const firstLiteral = pattern.split('*').find((p) => p.length > 0) || ''
      index = firstLiteral ? candidate.toLowerCase().indexOf(firstLiteral.toLowerCase()) : 0
      exact = candidate.toLowerCase() === pattern.toLowerCase()
    }
  } else {
    index = candidate.toLowerCase().indexOf(pattern.toLowerCase())
    positiveMatch = index !== -1
    exact = candidate.toLowerCase() === pattern.toLowerCase()
  }

  if (isNegated) {
    return { matched: !positiveMatch, exact: false, index: positiveMatch ? -1 : 0 }
  }
  return { matched: positiveMatch, exact, index }
}

/**
 * LEX ASCII+100 alphabetical comparison:
 * English letters get ASCII + 100 so digits/symbols sort before letters cleanly.
 */
export function compareSymbolCodeAsciiPlus100(a: string, b: string): number {
  const toWeight = (ch: string): number => {
    const code = ch.charCodeAt(0)
    const isLetter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
    return isLetter ? code + 100 : code
  }
  const len = Math.min(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const diff = toWeight(a[i]) - toWeight(b[i])
    if (diff !== 0) return diff
  }
  return a.length - b.length
}

export function buildFullSymbolCode(symbol: string, suffix?: string): string {
  const s = (symbol || '').trim()
  const sf = (suffix || '').trim()
  if (!sf) return s
  return s.toLowerCase().endsWith(sf.toLowerCase()) ? s : `${s}${sf}`
}

export function buildCopiedSymbolCode(symbol: string, suffix: string | undefined, existingFullCodes: readonly string[]): string {
  const existingSet = new Set(existingFullCodes.map((c) => c.trim().toLowerCase()))
  let n = 1
  while (true) {
    const candidateBase = `${symbol.trim()} (${n})`
    const full = buildFullSymbolCode(candidateBase, suffix)
    if (!existingSet.has(full.toLowerCase())) {
      return candidateBase
    }
    n += 1
  }
}

export function validateSymbolCodeAndSuffix(
  symbol: string,
  suffix?: string,
  existingFullCodes: readonly string[] = [],
  currentFullCode?: string
): ValidationResult {
  const s = (symbol || '').trim()
  const sf = (suffix || '').trim()
  if (!s) return { valid: false, error: '请输入品种代码' }
  if (s.length > 64) return { valid: false, error: '品种代码不可超过 64 个字符' }
  if (s.startsWith('!')) return { valid: false, error: '品种代码不可以 ! 开头' }
  if (INVALID_SYMBOL_CODE_REGEX.test(s)) {
    return { valid: false, error: '品种代码不支持特殊字符 <\'>:"/\\|?,* 及空格' }
  }
  if (sf.length > 10) return { valid: false, error: '代码后缀最多支持 10 个字符' }
  if (sf && INVALID_SYMBOL_CODE_REGEX.test(sf)) {
    return { valid: false, error: '代码后缀不支持特殊字符 <\'>:"/\\|?,* 及空格' }
  }
  const full = buildFullSymbolCode(s, sf)
  const fullLower = full.toLowerCase()
  const currentLower = (currentFullCode || '').trim().toLowerCase()
  if (fullLower !== currentLower && existingFullCodes.some((c) => c.trim().toLowerCase() === fullLower)) {
    return { valid: false, error: `品种 ${full} 已存在，请更换品种代码或品种后缀！` }
  }
  return { valid: true }
}

// ============================================================================
// 3-Tier Price Adjust / Filter / Gap / Stop & Freeze Level / Volume
// ============================================================================

export type ThreeTierPriceFilter = {
  l1Points?: number | string
  l1Ticks?: number | string
  l2Points?: number | string
  l2Ticks?: number | string
  l3Points?: number | string
}

export function validateThreeTierPriceFilter(filter: ThreeTierPriceFilter): ValidationResult {
  const l1 = Number(filter.l1Points || 0)
  const l2 = Number(filter.l2Points || 0)
  const l3 = Number(filter.l3Points || 0)

  if (l1 < 0 || l2 < 0 || l3 < 0) {
    return { valid: false, error: '价格过滤参数不可为负数' }
  }
  if (l1 > 0 && l2 > 0 && !(l1 < l2)) {
    return { valid: false, error: '价格过滤参数应满足 L1 < L2 < L3！' }
  }
  if (l2 > 0 && l3 > 0 && !(l2 < l3)) {
    return { valid: false, error: '价格过滤参数应满足 L1 < L2 < L3！' }
  }
  if (l1 > 0 && l3 > 0 && !(l1 < l3)) {
    return { valid: false, error: '价格过滤参数应满足 L1 < L2 < L3！' }
  }
  return { valid: true }
}

export type ChartDrawMode = 'BID' | 'ASK' | 'LAST' | 'MID'

export function isPriceFilterForceDisabled(chartMode: ChartDrawMode, marketDepth: number): boolean {
  return marketDepth > 0 || chartMode === 'LAST' || chartMode === 'MID'
}

export type ThreeTierPriceInput = {
  bid: string
  ask: string
  last?: string
  decimals: number
  priceOffsetPoints?: string
  spreadMode: 'float' | 'fixed'
  fixedSpreadPoints?: string
  chartMode: ChartDrawMode
  groupSpreadAdjustPoints?: string
  groupBidOffsetPoints?: string
  groupAskOffsetPoints?: string
}

export type ThreeTierPriceResult = {
  tier1Bid: string
  tier1Ask: string
  tier2Bid: string
  tier2Ask: string
  finalBid: string
  finalAsk: string
}

export function computeThreeTierAdjustedPrice(input: ThreeTierPriceInput): ThreeTierPriceResult {
  const point = new Big(10).pow(-input.decimals)
  const offset = new Big(input.priceOffsetPoints || '0').times(point)

  // Tier 1: Symbol price offset (applied uniformly to bid/ask/last; used to store K-line & ticks)
  const tier1Bid = new Big(input.bid).plus(offset)
  const tier1Ask = new Big(input.ask).plus(offset)

  // Tier 2: Fixed spread adjustment (if fixed spread mode)
  let tier2Bid = tier1Bid
  let tier2Ask = tier1Ask
  if (input.spreadMode === 'fixed') {
    const fixedPts = new Big(input.fixedSpreadPoints || '0')
    const fixedDiff = fixedPts.times(point)
    if (input.chartMode === 'BID') {
      tier2Bid = tier1Bid
      tier2Ask = tier2Bid.plus(fixedDiff)
    } else if (input.chartMode === 'ASK') {
      tier2Ask = tier1Ask
      tier2Bid = tier2Ask.minus(fixedDiff)
    } else if (input.chartMode === 'MID') {
      const mid = tier1Bid.plus(tier1Ask).div(2)
      const halfFloor = fixedPts.div(2).round(0, Big.roundDown).times(point)
      tier2Bid = mid.minus(halfFloor)
      tier2Ask = tier2Bid.plus(fixedDiff)
    } else {
      // LAST mode: keep bid/ask spread centered around bid
      tier2Ask = tier2Bid.plus(fixedDiff)
    }
  }

  // Tier 3: Account-group spread scaling / bid-ask offset
  let finalBid = tier2Bid
  let finalAsk = tier2Ask
  const groupAdjustPts = new Big(input.groupSpreadAdjustPoints || '0')
  const groupBidOffset = new Big(input.groupBidOffsetPoints || '0').times(point)
  const groupAskOffset = new Big(input.groupAskOffsetPoints || '0').times(point)

  if (!groupAdjustPts.eq(0) || !groupBidOffset.eq(0) || !groupAskOffset.eq(0)) {
    if (input.chartMode === 'BID') {
      finalAsk = tier2Ask.plus(groupAdjustPts.times(point))
    } else if (input.chartMode === 'ASK') {
      finalBid = tier2Bid.minus(groupAdjustPts.times(point))
    } else if (input.chartMode === 'LAST') {
      finalBid = tier2Bid.minus(groupBidOffset)
      finalAsk = tier2Ask.plus(groupAskOffset)
    } else if (input.chartMode === 'MID') {
      const halfFloor = groupAdjustPts.div(2).round(0, Big.roundDown).times(point)
      const prevSpread = tier2Ask.minus(tier2Bid)
      finalBid = tier2Bid.minus(halfFloor)
      finalAsk = finalBid.plus(prevSpread).plus(groupAdjustPts.times(point))
    }
  }

  return {
    tier1Bid: tier1Bid.toFixed(input.decimals),
    tier1Ask: tier1Ask.toFixed(input.decimals),
    tier2Bid: tier2Bid.toFixed(input.decimals),
    tier2Ask: tier2Ask.toFixed(input.decimals),
    finalBid: finalBid.toFixed(input.decimals),
    finalAsk: finalAsk.toFixed(input.decimals)
  }
}

export function validateStopAndFreezeLevel(stopLevel: number | string, freezeLevel: number | string): ValidationResult {
  const stop = Number(stopLevel || 0)
  const freeze = Number(freezeLevel || 0)
  if (!Number.isInteger(stop) || stop < 0) {
    return { valid: false, error: '停损级别必须为大于等于 0 的整数' }
  }
  if (!Number.isInteger(freeze) || freeze < 0) {
    return { valid: false, error: '冻结级别必须为大于等于 0 的整数' }
  }
  return { valid: true }
}

export function validateVolumeRelation(minTrade: string, maxTrade: string, tradeStep: string): ValidationResult {
  try {
    const min = new Big(minTrade)
    const max = new Big(maxTrade)
    const step = new Big(tradeStep)
    if (min.lte(0) || max.lte(0) || step.lte(0)) {
      return { valid: false, error: '最小交易量、最大交易量和步长必须大于 0' }
    }
    if (min.gt(max)) {
      return { valid: false, error: '最小交易量不得超过最大交易量！' }
    }
    if (!min.mod(step).eq(0) || !max.mod(step).eq(0)) {
      return { valid: false, error: '最小交易量或最大交易量应是交易量步长的整数倍！' }
    }
    return { valid: true }
  } catch {
    return { valid: false, error: '交易量参数格式不正确' }
  }
}

export function validateLeverageTierCount(rows: readonly unknown[]): ValidationResult {
  if (rows.length > LEVERAGE_RULE_CAP) {
    return { valid: false, error: `浮动杠杆层级最多支持 ${LEVERAGE_RULE_CAP} 条` }
  }
  return { valid: true }
}

// ============================================================================
// Multi-Session Hours & Daily Market Init Time Validation
// ============================================================================

export type SessionRange = {
  start: number // minutes from 00:00 (0..1440)
  end: number // minutes from 00:00 (0..1440)
}

export function parseHHmmToMinutes(hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec((hhmm || '').trim())
  if (!match) return -1
  const h = Number(match[1])
  const m = Number(match[2])
  if (h === 24 && m === 0) return 1440
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1
  return h * 60 + m
}

export function formatMinutesToHHmm(minutes: number): string {
  const clamped = Math.max(0, Math.min(MINUTES_PER_DAY, Math.floor(minutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function validateMultiSessions(quoteSessions: readonly SessionRange[], tradeSessions?: readonly SessionRange[]): ValidationResult {
  if (quoteSessions.length > MAX_SUB_SESSIONS_PER_DAY) {
    return { valid: false, error: `每日最多支持 ${MAX_SUB_SESSIONS_PER_DAY} 个子时段` }
  }
  if (tradeSessions && tradeSessions.length > MAX_SUB_SESSIONS_PER_DAY) {
    return { valid: false, error: `每日最多支持 ${MAX_SUB_SESSIONS_PER_DAY} 个子时段` }
  }

  const checkMonotonic = (sessions: readonly SessionRange[]): ValidationResult => {
    if (sessions.length === 0) return { valid: true }
    let prevEnd = -1
    let firstStart = -1
    let lastEnd = -1
    for (const s of sessions) {
      if (s.start < 0 || s.end > MINUTES_PER_DAY || s.start >= s.end) {
        return { valid: false, error: '子时段起止时间不合法（开始时间必须小于结束时间）' }
      }
      if (prevEnd !== -1 && s.start < prevEnd) {
        return { valid: false, error: '子时段之间不允许出现交叉！' }
      }
      if (firstStart === -1) firstStart = s.start
      lastEnd = s.end
      prevEnd = s.end
    }
    if (lastEnd - firstStart > MINUTES_PER_DAY) {
      return { valid: false, error: '所有时段所跨越的时间长度不可超过 24 小时' }
    }
    return { valid: true }
  }

  const qCheck = checkMonotonic(quoteSessions)
  if (!qCheck.valid) return qCheck

  if (tradeSessions && tradeSessions.length > 0) {
    const tCheck = checkMonotonic(tradeSessions)
    if (!tCheck.valid) return tCheck
    // Every trade sub-session must be covered by at least one quote sub-session
    for (const ts of tradeSessions) {
      const covered = quoteSessions.some((qs) => ts.start >= qs.start && ts.end <= qs.end)
      if (!covered) {
        return { valid: false, error: '交易时段应为行情时段的子集！' }
      }
    }
  }
  return { valid: true }
}

export function validateDailyInitTime(initTimeHHmm: string, weeklyQuoteSessions: readonly (readonly SessionRange[])[]): ValidationResult {
  const initMin = parseHHmmToMinutes(initTimeHHmm)
  if (initMin < 0 || initMin >= MINUTES_PER_DAY) {
    return { valid: false, error: '每日行情初始化时间格式不正确（需为 HH:mm）' }
  }

  const isAllDay = (day: readonly SessionRange[]): boolean => day.length === 1 && day[0].start === 0 && day[0].end === MINUTES_PER_DAY

  const nonEmptyNonFullDays = weeklyQuoteSessions.filter((day) => day.length > 0 && !isAllDay(day))

  // Rule 2: If all 7 days are full-day (00:00~24:00) or empty, init time MUST be 00:00
  if (nonEmptyNonFullDays.length === 0) {
    if (initMin !== 0) {
      return { valid: false, error: '7天行情均为全天或空时，初始化时间只允许为 00:00' }
    }
    return { valid: true }
  }

  // Rule 1 & 3: Ignore full-day entries; check overlap against every partial day's quote window [firstStart, lastEnd]
  for (const day of nonEmptyNonFullDays) {
    const firstStart = day[0].start
    const lastEnd = day[day.length - 1].end
    if (initMin >= firstStart && initMin <= lastEnd) {
      return { valid: false, error: '初始化时间不能与行情时段重叠' }
    }
  }
  return { valid: true }
}

export function getNextInitTimeCountdown(initTimeHHmm: string, nowHHmm: string): { hours: number; minutes: number; message: string } {
  const initMin = parseHHmmToMinutes(initTimeHHmm)
  const nowMin = parseHHmmToMinutes(nowHHmm)
  if (initMin < 0 || nowMin < 0) {
    return { hours: 0, minutes: 0, message: '距离下次行情初始化还有 0 时 0 分' }
  }
  const diff = initMin > nowMin ? initMin - nowMin : MINUTES_PER_DAY - nowMin + initMin
  const hours = Math.floor(diff / 60)
  const minutes = diff % 60
  return {
    hours,
    minutes,
    message: `距离下次行情初始化还有 ${hours} 时 ${minutes} 分`
  }
}

// ============================================================================
// Batch Edit Diff Extraction (Red Diff-Only Highlight)
// ============================================================================

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== typeof b || a === null || b === null) return false
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false
    }
    return true
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const objA = a as Record<string, unknown>
    const objB = b as Record<string, unknown>
    const keysA = Object.keys(objA).filter((k) => objA[k] !== undefined)
    const keysB = Object.keys(objB).filter((k) => objB[k] !== undefined)
    if (keysA.length !== keysB.length) return false
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(objB, k)) return false
      if (!deepEqual(objA[k], objB[k])) return false
    }
    return true
  }
  return false
}

export function extractBatchEditDiff<T extends Record<string, unknown>>(
  baseline: T,
  edited: T,
  disabledFields: readonly string[] = []
): { patch: Partial<T>; changedKeys: string[] } {
  const disabledSet = new Set(disabledFields)
  const patch: Partial<T> = {}
  const changedKeys: string[] = []

  const allKeys = Array.from(new Set([...Object.keys(baseline), ...Object.keys(edited)]))
  for (const key of allKeys) {
    if (disabledSet.has(key)) continue
    const beforeVal = baseline[key]
    const afterVal = edited[key]
    if (!deepEqual(beforeVal, afterVal)) {
      patch[key as keyof T] = afterVal as T[keyof T]
      changedKeys.push(key)
    }
  }
  return { patch, changedKeys }
}
