import type {
  FirewallAction,
  FirewallConfigOverview,
  FirewallRulePayload,
  FirewallRuleRecord,
  FirewallRuleStatus,
  FirewallScope
} from '@/pages/admin/system/firewall/model'

import { wave3Get, wave3Mutate } from './http'

export interface FirewallRuleListQuery {
  current?: number
  size?: number
  action?: FirewallAction
  scope?: FirewallScope
  ruleStatus?: FirewallRuleStatus
  keyword?: string
}

export interface FirewallRuleListResult {
  records: FirewallRuleRecord[]
  total: number
  currentIp?: string
  blockMessage?: string
  pendingChangeCount?: number
  lastAppliedAt?: string
}

export async function getFirewallRuleList(params?: FirewallRuleListQuery) {
  return wave3Get<FirewallRuleListResult>('/api/blade-system/firewall/list', params as Record<string, unknown> | undefined)
}

export async function getFirewallOverview() {
  return wave3Get<FirewallConfigOverview>('/api/blade-system/firewall/overview')
}

export async function getCurrentClientIp() {
  return wave3Get<{ ip: string }>('/api/blade-system/firewall/current-ip')
}

export async function createFirewallRule(payload: FirewallRulePayload) {
  return wave3Mutate<FirewallRuleRecord>('/api/blade-system/firewall/create', 'POST', payload)
}

export async function updateFirewallRule(payload: FirewallRulePayload & { id: string }) {
  return wave3Mutate<FirewallRuleRecord>('/api/blade-system/firewall/update', 'POST', payload)
}

export async function deleteFirewallRule(id: string) {
  return wave3Mutate<boolean>('/api/blade-system/firewall/remove', 'POST', { id })
}

export async function applyFirewallRules() {
  return wave3Mutate<{ appliedCount: number; appliedAt: string }>('/api/blade-system/firewall/apply', 'POST', {})
}

export async function discardFirewallPendingChanges() {
  return wave3Mutate<boolean>('/api/blade-system/firewall/discard', 'POST', {})
}

export async function updateFirewallBlockMessage(blockMessage: string) {
  return wave3Mutate<boolean>('/api/blade-system/firewall/block-message', 'POST', { blockMessage })
}
