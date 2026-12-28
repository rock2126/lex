import { request } from '@/utils/request'

import type { AutomationExecutionLog, AutomationRule, AutomationWebhookAction, SaveAutomationRulePayload } from './types'

export async function getAutomationRuleList(params?: { keyword?: string; triggerEvent?: string; enabled?: boolean }) {
  return request<API.Response<AutomationRule[]>>('/api/trade-core/coreApi/automation/list', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function saveAutomationRule(body: SaveAutomationRulePayload) {
  return request<API.Response<AutomationRule>>('/api/trade-core/coreApi/automation/save', {
    method: 'POST',
    data: body,
    skipErrorHandler: true
  })
}

export async function removeAutomationRule(id: string) {
  return request<API.Response<boolean>>('/api/trade-core/coreApi/automation/remove', {
    method: 'POST',
    data: { id },
    skipErrorHandler: true
  })
}

export async function toggleAutomationRuleStatus(id: string, enabled: boolean) {
  return request<API.Response<boolean>>('/api/trade-core/coreApi/automation/status', {
    method: 'POST',
    data: { id, enabled },
    skipErrorHandler: true
  })
}

export async function testAutomationWebhook(body: Omit<AutomationWebhookAction, 'id' | 'type'>) {
  return request<API.Response<{ statusCode: number; latencyMs: number; responsePreview?: string }>>(
    '/api/trade-core/coreApi/automation/webhook/test',
    {
      method: 'POST',
      data: body,
      skipErrorHandler: true
    }
  )
}

export interface AutomationLogQueryParams extends API.PageParam {
  ruleId?: string
  accountId?: string
  triggerEvent?: string
  status?: string
  startTime?: string
  endTime?: string
}

export async function getAutomationLogs(params?: AutomationLogQueryParams) {
  return request<API.Response<API.PageResult<AutomationExecutionLog>>>('/api/trade-core/coreApi/automation/logs', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}
