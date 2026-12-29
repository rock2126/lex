import { request } from '@/utils/request'

import type {
  GatewayAlertRuleConfig,
  GatewayHistoryRecord,
  GatewayLogItem,
  GatewayPositionOrderRecord,
  GatewayRecord,
  GatewaySymbolBrowseItem,
  GatewaySymbolImportTask,
  GatewaySymbolSyncRequest,
  LpReportRecord,
  SaveGatewayPayload,
  UpdateSymbolInfoConfig
} from './types'

// ============================================================
// Existing Real Backend Endpoints
// ============================================================

export async function browseGatewaySymbols(gatewayId: string) {
  return request<API.Response<Pick<GatewaySymbolBrowseItem, 'sourceSymbol' | 'mappedSymbol'>[]>>(
    '/api/trade-market/marketApi/gateway/symbols/browse',
    {
      method: 'GET',
      params: { gatewayId },
      skipErrorHandler: true
    }
  )
}

export interface HedgeReportQueryParams extends API.PageParam {
  symbol?: string
  lpName?: string
  lpStatus?: string
  startDate?: string
  endDate?: string
}

export async function getHedgeReportPage(params?: HedgeReportQueryParams) {
  return request<API.Response<API.PageResult<LpReportRecord>>>('/api/trade-operation/operationApi/hedge/report', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

// ============================================================
// Wave-3 Gateway Management Endpoints (`/api/trade-market/marketApi/gateway/*`)
// ============================================================

export async function getGatewayList(params?: { keyword?: string; gatewayType?: string; enabled?: boolean }) {
  return request<API.Response<GatewayRecord[]>>('/api/trade-market/marketApi/gateway/list', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function saveGateway(body: SaveGatewayPayload) {
  return request<API.Response<GatewayRecord>>('/api/trade-market/marketApi/gateway/save', {
    method: 'POST',
    data: body,
    skipErrorHandler: true
  })
}

export async function removeGateway(id: string) {
  return request<API.Response<boolean>>('/api/trade-market/marketApi/gateway/remove', {
    method: 'POST',
    data: { id },
    skipErrorHandler: true
  })
}

export async function toggleGatewayStatus(id: string, enabled: boolean) {
  return request<API.Response<boolean>>('/api/trade-market/marketApi/gateway/status', {
    method: 'POST',
    data: { id, enabled },
    skipErrorHandler: true
  })
}

export async function reorderGateways(ids: string[]) {
  return request<API.Response<boolean>>('/api/trade-market/marketApi/gateway/reorder', {
    method: 'POST',
    data: { ids },
    skipErrorHandler: true
  })
}

export async function reconnectGateway(id: string) {
  return request<API.Response<{ connected: boolean; reconnectLatencyMs: number }>>('/api/trade-market/marketApi/gateway/reconnect', {
    method: 'POST',
    data: { id },
    skipErrorHandler: true
  })
}

export async function saveGatewayUpdateSymbolInfo(gatewayId: string, config: UpdateSymbolInfoConfig) {
  return request<API.Response<boolean>>('/api/trade-market/marketApi/gateway/update-symbol-info', {
    method: 'POST',
    data: { gatewayId, ...config },
    skipErrorHandler: true
  })
}

export async function startGatewaySymbolSync(body: GatewaySymbolSyncRequest) {
  return request<API.Response<GatewaySymbolImportTask>>('/api/trade-market/marketApi/gateway/symbols/sync', {
    method: 'POST',
    data: body,
    skipErrorHandler: true
  })
}

export async function getGatewaySymbolSyncStatus(gatewayId: string, taskId: string) {
  return request<API.Response<GatewaySymbolImportTask>>('/api/trade-market/marketApi/gateway/symbols/sync/status', {
    method: 'GET',
    params: { gatewayId, taskId },
    skipErrorHandler: true
  })
}

export async function stopGatewaySymbolSync(gatewayId: string, taskId: string) {
  return request<API.Response<boolean>>('/api/trade-market/marketApi/gateway/symbols/sync/stop', {
    method: 'POST',
    data: { gatewayId, taskId },
    skipErrorHandler: true
  })
}

export interface GatewayPositionQueryParams {
  gatewayCodes?: string
  symbol?: string
  status?: 'FILLED' | 'UNFILLED'
  startTime?: string
  endTime?: string
}

export async function getGatewayPositions(params?: GatewayPositionQueryParams) {
  return request<API.Response<GatewayPositionOrderRecord[]>>('/api/trade-market/marketApi/gateway/positions', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export interface GatewayHistoryQueryParams extends API.PageParam {
  gatewayId?: string
  symbol?: string
  orderType?: string
  status?: string
  startTime?: string
  endTime?: string
}

export async function getGatewayHistory(params?: GatewayHistoryQueryParams) {
  return request<API.Response<API.PageResult<GatewayHistoryRecord>>>('/api/trade-market/marketApi/gateway/history', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export interface GatewayAlerts {
  config: GatewayAlertRuleConfig
  timeoutCount: number
  breachedSymbols: { symbol: string; totalRequests: number; rejectedCount: number; successRatePercent: string }[]
}

export async function getGatewayAlertConfig(params: GatewayHistoryQueryParams) {
  return request<API.Response<GatewayAlerts>>('/api/trade-market/marketApi/gateway/history/alert-config', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function saveGatewayAlertConfig(body: GatewayAlertRuleConfig) {
  return request<API.Response<boolean>>('/api/trade-market/marketApi/gateway/history/alert-config', {
    method: 'POST',
    data: body,
    skipErrorHandler: true
  })
}

export interface GatewayLogQueryParams extends API.PageParam {
  gatewayId?: string
  level?: string
  keyword?: string
}

export async function getGatewayLogs(params?: GatewayLogQueryParams) {
  return request<API.Response<API.PageResult<GatewayLogItem>>>('/api/trade-market/marketApi/gateway/logs', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}
