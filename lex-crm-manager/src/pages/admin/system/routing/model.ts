import Big from 'big.js'

import type {
  RoutingConditionGroupKey,
  RoutingConditionItem,
  RoutingConditionOperator,
  RoutingPreprocessingConfig,
  RoutingRule
} from '@/services/api/tradeEngine'
import { ALL_CURRENCIES, matchWildcardExpression } from '@/utils/wildcard'

export const MAX_ROUTING_RULES = 32
export const DEFAULT_INSTANT_MAX_TIME_DEVIATION_SEC = 7

export interface RoutingFieldDefinition {
  field: string
  label: string
  group: RoutingConditionGroupKey
  tooltip: string
  valueType: 'WILDCARD_GROUP' | 'WILDCARD_SYMBOL' | 'CURRENCY' | 'ENUM' | 'NUMBER' | 'STRING' | 'TIME_RANGE'
  operators: RoutingConditionOperator[]
  options?: Array<{ label: string; value: string }>
}

export const ROUTING_CONDITION_GROUP_LABELS: Record<RoutingConditionGroupKey, string> = {
  ACCOUNT: '账户维度',
  SYMBOL: '品种维度',
  ORDER: '订单维度',
  MARKET: '行情与点差',
  TIME: '时间窗口',
  RISK: '风控指标'
}

export const ROUTING_BATCH1_FIELDS: readonly RoutingFieldDefinition[] = [
  // Group 1: ACCOUNT
  {
    field: 'accountGroup',
    label: '账户组',
    group: 'ACCOUNT',
    tooltip: '匹配交易账户所属账户组路径（支持通配符，如 Real/*, !Demo/*）',
    valueType: 'WILDCARD_GROUP',
    operators: ['MATCH']
  },
  {
    field: 'accountId',
    label: '交易账号',
    group: 'ACCOUNT',
    tooltip: '按具体交易账号精确匹配或逗号分隔多选',
    valueType: 'STRING',
    operators: ['EQ', 'NEQ', 'IN', 'NOT_IN']
  },
  {
    field: 'depositCurrency',
    label: '存款货币',
    group: 'ACCOUNT',
    tooltip: '包含 V2.1.0 分币（USC/EUC/GBC/CHC/AUC/CAC 等）与主币种',
    valueType: 'CURRENCY',
    operators: ['EQ', 'NEQ', 'IN', 'NOT_IN'],
    options: ALL_CURRENCIES.map((c) => ({ label: c, value: c }))
  },
  {
    field: 'leverage',
    label: '账户杠杆',
    group: 'ACCOUNT',
    tooltip: '比较交易账户杠杆倍数（例如 100 / 500）',
    valueType: 'NUMBER',
    operators: ['EQ', 'GT', 'GTE', 'LT', 'LTE', 'BETWEEN']
  },
  // Group 2: SYMBOL
  {
    field: 'symbol',
    label: '交易品种',
    group: 'SYMBOL',
    tooltip: '匹配交易品种路径或代码（支持通配符，如 Forex/*, Metals/XAUUSD）',
    valueType: 'WILDCARD_SYMBOL',
    operators: ['MATCH']
  },
  // Group 3: ORDER
  {
    field: 'orderType',
    label: '订单类型',
    group: 'ORDER',
    tooltip: '市价或挂单类型（buy/sell/buylimit/selllimit/buystop/sellstop）',
    valueType: 'ENUM',
    operators: ['EQ', 'IN', 'NOT_IN'],
    options: [
      { label: 'buy', value: 'buy' },
      { label: 'sell', value: 'sell' },
      { label: 'buylimit', value: 'buylimit' },
      { label: 'selllimit', value: 'selllimit' },
      { label: 'buystop', value: 'buystop' },
      { label: 'sellstop', value: 'sellstop' }
    ]
  },
  {
    field: 'volume',
    label: '请求手数 (Lots)',
    group: 'ORDER',
    tooltip: '使用高精度数值比较单笔订单交易量（手）',
    valueType: 'NUMBER',
    operators: ['GT', 'GTE', 'LT', 'LTE', 'BETWEEN']
  },
  {
    field: 'tradeReason',
    label: '交易来源/原因',
    group: 'ORDER',
    tooltip: '例如 Client / Web / Mobile / Expert / GatewayAPI',
    valueType: 'ENUM',
    operators: ['EQ', 'IN', 'NOT_IN'],
    options: [
      { label: 'Client', value: 'Client' },
      { label: 'Web', value: 'Web' },
      { label: 'Mobile', value: 'Mobile' },
      { label: 'Expert (EA)', value: 'Expert' },
      { label: 'Manager', value: 'Manager' },
      { label: 'GatewayAPI', value: 'GatewayAPI' }
    ]
  },
  // Group 4: MARKET
  {
    field: 'spreadPoints',
    label: '当前点差 (points)',
    group: 'MARKET',
    tooltip: '当前品种实时买卖点差点数',
    valueType: 'NUMBER',
    operators: ['GT', 'GTE', 'LT', 'LTE', 'BETWEEN']
  },
  // Group 5: TIME
  {
    field: 'serverTime',
    label: '服务器时段 (HH:mm)',
    group: 'TIME',
    tooltip: '按服务器每日时间段匹配（例如 00:00 ~ 08:00）',
    valueType: 'TIME_RANGE',
    operators: ['BETWEEN']
  },
  // Group 6: RISK
  {
    field: 'marginLevel',
    label: '保证金比例 (%)',
    group: 'RISK',
    tooltip: '账户当前保证金比例（%）',
    valueType: 'NUMBER',
    operators: ['GT', 'GTE', 'LT', 'LTE', 'BETWEEN']
  },
  {
    field: 'accountExposureUsd',
    label: '账户净敞口 (USD)',
    group: 'RISK',
    tooltip: '账户当前净持仓敞口美元价值',
    valueType: 'NUMBER',
    operators: ['GT', 'GTE', 'LT', 'LTE', 'BETWEEN']
  }
]

export const DEFAULT_PREPROCESSING: RoutingPreprocessingConfig = {
  enabled: false,
  fillMode: 'MARKET',
  instantMaxTimeDeviationSec: DEFAULT_INSTANT_MAX_TIME_DEVIATION_SEC,
  instantMaxPositiveSlippagePoints: undefined,
  instantMaxNegativeSlippagePoints: undefined,
  autoConfirm: true,
  checkStopLevel: true,
  rejectOnPriceGap: false
}

export interface RoutingRuleCapCheck {
  allowed: boolean
  remaining: number
  message?: string
}

export function checkRoutingRuleCap(currentCount: number, isEditingExisting: boolean): RoutingRuleCapCheck {
  if (isEditingExisting) {
    return { allowed: true, remaining: Math.max(0, MAX_ROUTING_RULES - currentCount) }
  }
  if (currentCount >= MAX_ROUTING_RULES) {
    return {
      allowed: false,
      remaining: 0,
      message: `路由规则最多允许配置 ${MAX_ROUTING_RULES} 条，请先删除或合并已有规则。`
    }
  }
  return { allowed: true, remaining: MAX_ROUTING_RULES - currentCount }
}

export interface RoutingValidationResult {
  valid: boolean
  errors: string[]
}

export function validateRoutingRule(
  rule: Pick<RoutingRule, 'name' | 'conditions' | 'actionType' | 'targetGatewayId' | 'delayMs' | 'dealerPriority' | 'preprocessing'>,
  existingRuleCount: number,
  isEditingExisting: boolean
): RoutingValidationResult {
  const errors: string[] = []
  const cap = checkRoutingRuleCap(existingRuleCount, isEditingExisting)
  if (!cap.allowed && cap.message) {
    errors.push(cap.message)
  }
  if (!rule.name || !rule.name.trim()) {
    errors.push('请输入路由规则名称')
  }
  if (rule.actionType === 'GATEWAY' && !rule.targetGatewayId) {
    errors.push('路由动作选择「转发网关」时必须选择目标网关')
  }
  if (rule.delayMs < 0 || rule.delayMs > 60000) {
    errors.push('路由延迟须在 0 ~ 60000 ms 之间')
  }
  if (rule.dealerPriority < 0 || rule.dealerPriority > 100) {
    errors.push('Dealer 优先级须在 0 ~ 100 之间')
  }
  if (rule.preprocessing.enabled && rule.preprocessing.fillMode === 'INSTANT') {
    if (rule.preprocessing.instantMaxTimeDeviationSec < 0 || rule.preprocessing.instantMaxTimeDeviationSec > 300) {
      errors.push('Instant 最大时间偏差须在 0 ~ 300 秒之间')
    }
    if (rule.preprocessing.instantMaxPositiveSlippagePoints) {
      try {
        if (new Big(rule.preprocessing.instantMaxPositiveSlippagePoints).lt(0)) {
          errors.push('最大正滑点不能为负数')
        }
      } catch {
        errors.push('最大正滑点必须为合法数字')
      }
    }
    if (rule.preprocessing.instantMaxNegativeSlippagePoints) {
      try {
        if (new Big(rule.preprocessing.instantMaxNegativeSlippagePoints).lt(0)) {
          errors.push('最大负滑点不能为负数')
        }
      } catch {
        errors.push('最大负滑点必须为合法数字')
      }
    }
  }
  return { valid: errors.length === 0, errors }
}

export interface RoutingEvaluationContext {
  accountGroup: string
  accountId: string
  depositCurrency: string
  leverage: string
  symbol: string
  orderType: string
  volume: string
  tradeReason: string
  spreadPoints: string
  serverTime: string // HH:mm
  marginLevel: string
  accountExposureUsd: string
}

function compareBig(left: string, right: string): number {
  return new Big(left).cmp(new Big(right))
}

function parseMinutes(hhmm: string): number {
  const parts = hhmm.trim().split(':')
  if (parts.length < 2) return -1
  const h = Number(parts[0])
  const m = Number(parts[1])
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1
  return h * 60 + m
}

export function matchRoutingCondition(cond: RoutingConditionItem, ctx: RoutingEvaluationContext): boolean {
  const rawFieldVal = ctx[cond.field as keyof RoutingEvaluationContext]
  const actual = rawFieldVal === undefined || rawFieldVal === null ? '' : String(rawFieldVal).trim()
  const expected = String(cond.value || '').trim()

  if (cond.operator === 'MATCH') {
    return matchWildcardExpression(actual, expected)
  }

  if (cond.field === 'serverTime' && cond.operator === 'BETWEEN') {
    const cur = parseMinutes(actual)
    const start = parseMinutes(expected)
    const end = parseMinutes(cond.valueMax || '23:59')
    if (cur < 0 || start < 0 || end < 0) return false
    return cur >= start && cur <= end
  }

  if (cond.operator === 'EQ') return actual.toLowerCase() === expected.toLowerCase()
  if (cond.operator === 'NEQ') return actual.toLowerCase() !== expected.toLowerCase()
  if (cond.operator === 'IN' || cond.operator === 'NOT_IN') {
    const list = expected
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    const hit = list.includes(actual.toLowerCase())
    return cond.operator === 'IN' ? hit : !hit
  }

  try {
    if (cond.operator === 'GT') return compareBig(actual, expected) > 0
    if (cond.operator === 'GTE') return compareBig(actual, expected) >= 0
    if (cond.operator === 'LT') return compareBig(actual, expected) < 0
    if (cond.operator === 'LTE') return compareBig(actual, expected) <= 0
    if (cond.operator === 'BETWEEN') {
      const upper = String(cond.valueMax || expected).trim()
      return compareBig(actual, expected) >= 0 && compareBig(actual, upper) <= 0
    }
  } catch {
    return false
  }
  return false
}

export interface RoutingMatchResult {
  matched: boolean
  rule?: RoutingRule
}

export function evaluateRoutingRules(rules: readonly RoutingRule[], ctx: RoutingEvaluationContext): RoutingMatchResult {
  const sorted = [...rules].filter((r) => r.enabled).sort((a, b) => a.priority - b.priority)
  for (const rule of sorted) {
    const allMatch = rule.conditions.every((cond) => matchRoutingCondition(cond, ctx))
    if (allMatch) {
      return { matched: true, rule }
    }
  }
  return { matched: false }
}

export function reorderRoutingRuleList(list: readonly RoutingRule[], index: number, direction: 'up' | 'down'): RoutingRule[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || index >= list.length || targetIndex < 0 || targetIndex >= list.length) {
    return [...list]
  }
  const copy = [...list]
  const current = copy[index]
  copy[index] = copy[targetIndex]
  copy[targetIndex] = current
  return copy.map((item, idx) => ({ ...item, priority: idx + 1 }))
}
