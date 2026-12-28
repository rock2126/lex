import { request } from '@/utils/request'

import type { RoutingLogItem, RoutingRule, SaveRoutingRulePayload } from './types'

export async function getRoutingRuleList(params?: { keyword?: string; enabled?: boolean }) {
  return request<API.Response<RoutingRule[]>>('/api/trade-core/coreApi/routing/list', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function saveRoutingRule(body: SaveRoutingRulePayload) {
  return request<API.Response<RoutingRule>>('/api/trade-core/coreApi/routing/save', {
    method: 'POST',
    data: body,
    skipErrorHandler: true
  })
}

export async function removeRoutingRule(id: string) {
  return request<API.Response<boolean>>('/api/trade-core/coreApi/routing/remove', {
    method: 'POST',
    data: { id },
    skipErrorHandler: true
  })
}

export async function toggleRoutingRuleStatus(id: string, enabled: boolean) {
  return request<API.Response<boolean>>('/api/trade-core/coreApi/routing/status', {
    method: 'POST',
    data: { id, enabled },
    skipErrorHandler: true
  })
}

export async function reorderRoutingRules(ids: string[]) {
  return request<API.Response<boolean>>('/api/trade-core/coreApi/routing/reorder', {
    method: 'POST',
    data: { ids },
    skipErrorHandler: true
  })
}

export interface RoutingLogQueryParams extends API.PageParam {
  ruleId?: string
  symbol?: string
  accountId?: string
  status?: string
  startTime?: string
  endTime?: string
}

export async function getRoutingLogs(params?: RoutingLogQueryParams) {
  return request<API.Response<API.PageResult<RoutingLogItem>>>('/api/trade-core/coreApi/routing/logs', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}
