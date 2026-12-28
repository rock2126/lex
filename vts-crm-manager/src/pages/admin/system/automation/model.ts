import Big from 'big.js'

import type {
  AutomationAction,
  AutomationConditionField,
  AutomationConditionGroup,
  AutomationConditionLeaf,
  AutomationConditionNode,
  AutomationOperator,
  AutomationRule,
  AutomationTriggerEvent
} from '@/services/api/tradeEngine'
import { ALL_CURRENCIES, matchWildcardExpression } from '@/utils/wildcard'

export const MAX_CONDITION_NESTING_DEPTH = 4

export const AUTOMATION_TRIGGER_OPTIONS: Array<{ label: string; value: AutomationTriggerEvent }> = [
  { label: '开户成功 (Account Created)', value: 'ACCOUNT_CREATED' },
  { label: '存款入账 (Account Deposit)', value: 'ACCOUNT_DEPOSIT' },
  { label: '取款出金 (Account Withdraw)', value: 'ACCOUNT_WITHDRAW' },
  { label: '余额变更 (Balance Changed)', value: 'ACCOUNT_BALANCE_CHANGED' },
  { label: '保证金比例阈值 (Margin Level)', value: 'ACCOUNT_MARGIN_LEVEL' },
  { label: '触发强平 (Stop Out)', value: 'ACCOUNT_STOP_OUT' },
  { label: '净值阈值 (Equity Threshold)', value: 'ACCOUNT_EQUITY_THRESHOLD' },
  { label: '连续未活跃天数 (Inactive Days)', value: 'ACCOUNT_INACTIVE_DAYS' }
]

export interface AutomationFieldSpec {
  field: AutomationConditionField
  label: string
  numeric: boolean
  operators: AutomationOperator[]
  options?: Array<{ label: string; value: string }>
}

export const AUTOMATION_FIELD_SPECS: readonly AutomationFieldSpec[] = [
  { field: 'accountGroup', label: '账户组路径', numeric: false, operators: ['WILDCARD', 'EQ', 'NEQ', 'IN'] },
  {
    field: 'depositCurrency',
    label: '存款货币',
    numeric: false,
    operators: ['EQ', 'NEQ', 'IN', 'NOT_IN'],
    options: ALL_CURRENCIES.map((c) => ({ label: c, value: c }))
  },
  { field: 'balance', label: '账户余额', numeric: true, operators: ['EQ', 'GT', 'GTE', 'LT', 'LTE'] },
  { field: 'equity', label: '账户净值', numeric: true, operators: ['EQ', 'GT', 'GTE', 'LT', 'LTE'] },
  { field: 'freeMargin', label: '可用保证金', numeric: true, operators: ['EQ', 'GT', 'GTE', 'LT', 'LTE'] },
  { field: 'marginLevel', label: '保证金比例 (%)', numeric: true, operators: ['GT', 'GTE', 'LT', 'LTE'] },
  { field: 'leverage', label: '账户杠杆', numeric: true, operators: ['EQ', 'GT', 'GTE', 'LT', 'LTE'] },
  {
    field: 'accountStatus',
    label: '账户状态',
    numeric: false,
    operators: ['EQ', 'NEQ', 'IN'],
    options: [
      { label: '启用 (ENABLE)', value: 'ENABLE' },
      { label: '禁用 (DISABLED)', value: 'DISABLED' },
      { label: '已到期 (EXPIRED)', value: 'EXPIRED' },
      { label: '已注销 (CLOSED)', value: 'CLOSED' }
    ]
  },
  { field: 'openPositionCount', label: '当前持仓数', numeric: true, operators: ['EQ', 'GT', 'GTE', 'LT', 'LTE'] },
  { field: 'inactiveDays', label: '未活跃天数', numeric: true, operators: ['GT', 'GTE', 'LT', 'LTE'] },
  { field: 'country', label: '国家/地区', numeric: false, operators: ['EQ', 'NEQ', 'IN', 'NOT_IN'] },
  { field: 'tags', label: '客户标签', numeric: false, operators: ['CONTAINS', 'IN', 'NOT_IN'] }
]

export function createDefaultConditionTree(): AutomationConditionGroup {
  return {
    id: `grp_root_${Date.now()}`,
    kind: 'GROUP',
    combinator: 'AND',
    children: [
      {
        id: `leaf_${Date.now()}`,
        kind: 'LEAF',
        field: 'balance',
        operator: 'GTE',
        value: '1000'
      }
    ]
  }
}

export interface AutomationAccountContext {
  accountGroup: string
  depositCurrency: string
  balance: string
  equity: string
  freeMargin: string
  marginLevel: string
  leverage: string
  accountStatus: string
  openPositionCount: string
  inactiveDays: string
  country: string
  tags: string
}

function evaluateLeaf(leaf: AutomationConditionLeaf, ctx: AutomationAccountContext): boolean {
  const raw = ctx[leaf.field]
  const actual = raw === undefined || raw === null ? '' : String(raw).trim()
  const expected = String(leaf.value || '').trim()
  const spec = AUTOMATION_FIELD_SPECS.find((s) => s.field === leaf.field)

  if (leaf.operator === 'WILDCARD') {
    return matchWildcardExpression(actual, expected)
  }

  if (leaf.operator === 'CONTAINS') {
    return actual.toLowerCase().includes(expected.toLowerCase())
  }

  if (leaf.operator === 'IN' || leaf.operator === 'NOT_IN') {
    const allowed = expected
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    const actualItems = actual
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    const hit = actualItems.some((item) => allowed.includes(item))
    return leaf.operator === 'IN' ? hit : !hit
  }

  if (spec?.numeric) {
    try {
      const a = new Big(actual || '0')
      const b = new Big(expected)
      if (leaf.operator === 'EQ') return a.eq(b)
      if (leaf.operator === 'NEQ') return !a.eq(b)
      if (leaf.operator === 'GT') return a.gt(b)
      if (leaf.operator === 'GTE') return a.gte(b)
      if (leaf.operator === 'LT') return a.lt(b)
      if (leaf.operator === 'LTE') return a.lte(b)
    } catch {
      return false
    }
  }

  if (leaf.operator === 'EQ') return actual.toLowerCase() === expected.toLowerCase()
  if (leaf.operator === 'NEQ') return actual.toLowerCase() !== expected.toLowerCase()
  return false
}

export function evaluateAutomationConditionTree(node: AutomationConditionNode, ctx: AutomationAccountContext): boolean {
  if (node.kind === 'LEAF') {
    return evaluateLeaf(node, ctx)
  }
  if (!node.children || node.children.length === 0) {
    return true
  }
  if (node.combinator === 'AND') {
    return node.children.every((child) => evaluateAutomationConditionTree(child, ctx))
  }
  return node.children.some((child) => evaluateAutomationConditionTree(child, ctx))
}

export function getConditionTreeDepth(node: AutomationConditionNode, currentDepth = 1): number {
  if (node.kind === 'LEAF') return currentDepth
  if (!node.children || node.children.length === 0) return currentDepth
  return Math.max(...node.children.map((child) => getConditionTreeDepth(child, currentDepth + 1)))
}

export function validateWebhookUrl(url: string): { valid: boolean; message?: string } {
  const trimmed = url.trim()
  if (!trimmed) return { valid: false, message: '请输入 Webhook URL' }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, message: 'Webhook URL 仅支持 HTTP 或 HTTPS 协议' }
    }
    return { valid: true }
  } catch {
    return { valid: false, message: 'Webhook URL 格式无效' }
  }
}

export interface AutomationValidationResult {
  valid: boolean
  errors: string[]
}

export function validateAutomationRule(
  rule: Pick<AutomationRule, 'name' | 'conditionTree' | 'actions' | 'cooldownSec'>
): AutomationValidationResult {
  const errors: string[] = []
  if (!rule.name || !rule.name.trim()) {
    errors.push('请输入自动化规则名称')
  }
  const depth = getConditionTreeDepth(rule.conditionTree)
  if (depth > MAX_CONDITION_NESTING_DEPTH) {
    errors.push(`条件嵌套层级不能超过 ${MAX_CONDITION_NESTING_DEPTH} 层`)
  }
  if (!rule.actions || rule.actions.length === 0) {
    errors.push('至少配置一个执行动作')
  }
  if (rule.cooldownSec < 0) {
    errors.push('冷却时间不能为负数')
  }
  for (const act of rule.actions || []) {
    if (act.type === 'BALANCE') {
      try {
        const amt = new Big(act.amount)
        if (amt.lte(0)) {
          errors.push('资金调整动作金额必须大于 0')
        }
      } catch {
        errors.push('资金调整动作金额必须为有效数字字符串')
      }
    } else if (act.type === 'WEBHOOK') {
      const check = validateWebhookUrl(act.url)
      if (!check.valid && check.message) {
        errors.push(check.message)
      }
    } else if (act.type === 'CONFIG' && !act.targetValue.trim()) {
      errors.push('账户配置动作目标值不能为空')
    }
  }
  return { valid: errors.length === 0, errors }
}

export function summarizeAutomationAction(action: AutomationAction): string {
  if (action.type === 'CONFIG') {
    return `配置变更: ${action.targetField} → ${action.targetValue}`
  }
  if (action.type === 'BALANCE') {
    return `资金调整: ${action.operation} ${action.amount} ${action.currency}`
  }
  if (action.type === 'POSITION') {
    return `持仓操作: ${action.operation} (${action.symbolWildcard || '*'})`
  }
  return `Webhook: ${action.method} ${action.url}`
}
