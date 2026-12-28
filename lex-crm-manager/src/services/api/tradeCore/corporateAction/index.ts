import { request } from '@/utils/request'

export type CorporateActionSymbolOption = {
  id: string | number
  symbol: string
  alias?: string
  classify?: string
  contractSize: number
  currency: string
}

export type CorporateActionEvent = {
  id: string
  eventType: 'CASH_DIVIDEND' | 'STOCK_SPLIT' | 'REVERSE_SPLIT' | 'DIVIDEND_AND_SPLIT' | string
  eventName: string
  serverName: string
  symbolType: 'STOCK' | 'STOCK_INDEX' | 'STOCK_ETF'
  symbol: string
  calcTemplate: 'PER_SHARE' | 'PER_LOT'
  exDividendDate: string
  recordDate?: string
  paymentDate?: string
  positionCutoffTime: string
  dividendCurrency: string
  accountCurrency: string
  currencyPrecision: number
  exchangeRate: number | string
  dividendAmount: number | string
  longTaxRate: number | string
  splitRatio?: string | number
  source?: string
  status: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
  snapshotCount: number
  snapshotTime?: string
  reviewRemark?: string
  reviewedBy?: string
  reviewedAt?: string
  createUser?: string
  updateUser?: string
  createTime: string
  updateTime?: string
}

export type CorporateActionAdjustment = {
  id: string
  eventId: string
  eventName: string
  eventStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
  clientId?: string
  userAccount?: string
  tradeAccountId: string
  serverName: string
  positionId: string
  symbol: string
  buySell: 'BUY' | 'SELL'
  orderVolume: number | string
  contractSize: number | string
  dividendAmount: number | string
  taxRate: number | string
  dividendCurrency: string
  accountCurrency: string
  exchangeRate: number | string
  grossAmount: number | string
  taxAmount: number | string
  adjustmentAmount: number | string
  status: 'PENDING' | 'EXECUTED' | 'SKIPPED' | 'FAILED'
  moneyRecordOrderNo?: string
  errorMessage?: string
  executedBy?: string
  executedAt?: string
  createTime: string
}

export type CorporateActionPageResult<T> = {
  records: T[]
  total: number
  current: number
  size: number
}

export type SaveCorporateActionEventParams = {
  id?: string
  eventType?: 'CASH_DIVIDEND' | 'STOCK_SPLIT' | 'REVERSE_SPLIT' | 'DIVIDEND_AND_SPLIT' | string
  eventName: string
  serverName?: string
  symbolType: string
  symbol: string
  calcTemplate: string
  exDividendDate: string
  recordDate?: string
  paymentDate?: string
  positionCutoffTime: string
  dividendCurrency?: string
  accountCurrency?: string
  currencyPrecision?: number
  exchangeRate?: number | string
  dividendAmount?: number | string
  longTaxRate?: number | string
  splitRatio?: string
  source?: string
}

export async function getCorporateActionSymbols(symbolType?: string) {
  return request<API.Response<CorporateActionSymbolOption[]>>('/api/trade-core/coreApi/corporate-action/symbols', {
    method: 'GET',
    params: symbolType ? { symbolType } : undefined
  })
}

export async function getCorporateActionEvents(params?: {
  eventName?: string
  symbolType?: string
  status?: string
  current?: number
  size?: number
}) {
  return request<API.Response<CorporateActionPageResult<CorporateActionEvent>>>('/api/trade-core/coreApi/corporate-action/events', {
    method: 'GET',
    params
  })
}

export async function saveCorporateActionEvent(data: SaveCorporateActionEventParams) {
  return request<API.Response<{ id: string }>>('/api/trade-core/coreApi/corporate-action/events/save', {
    method: 'POST',
    data
  })
}

export async function snapshotCorporateActionEvent(id: string) {
  return request<API.Response<{ eventId: string; snapshotCount: number; inserted: number }>>(
    `/api/trade-core/coreApi/corporate-action/events/${id}/snapshot`,
    { method: 'POST' }
  )
}

export async function submitCorporateActionEvent(id: string) {
  return request<API.Response<boolean>>(`/api/trade-core/coreApi/corporate-action/events/${id}/submit`, {
    method: 'POST'
  })
}

export async function approveCorporateActionEvent(id: string, remark?: string) {
  return request<API.Response<boolean>>(`/api/trade-core/coreApi/corporate-action/events/${id}/approve`, {
    method: 'POST',
    data: { remark }
  })
}

export async function rejectCorporateActionEvent(id: string, remark?: string) {
  return request<API.Response<boolean>>(`/api/trade-core/coreApi/corporate-action/events/${id}/reject`, {
    method: 'POST',
    data: { remark }
  })
}

export async function deleteCorporateActionEvent(id: string) {
  return request<API.Response<boolean>>(`/api/trade-core/coreApi/corporate-action/events/${id}/delete`, {
    method: 'POST'
  })
}

export async function getCorporateActionAdjustments(params?: {
  tradeAccountId?: string
  eventName?: string
  symbol?: string
  buySell?: string
  status?: string
  startTime?: string
  endTime?: string
  eventId?: string
  current?: number
  size?: number
}) {
  return request<API.Response<CorporateActionPageResult<CorporateActionAdjustment>>>(
    '/api/trade-core/coreApi/corporate-action/adjustments',
    {
      method: 'GET',
      params
    }
  )
}

export async function executeCorporateActionAdjustments(data: { adjustmentIds?: string[]; eventId?: string }) {
  return request<API.Response<{ total: number; succeeded: number; skipped: number; failed: number; errors: string[] }>>(
    '/api/trade-core/coreApi/corporate-action/adjustments/execute',
    {
      method: 'POST',
      data
    }
  )
}

export async function skipCorporateActionAdjustment(id: string) {
  return request<API.Response<boolean>>(`/api/trade-core/coreApi/corporate-action/adjustments/${id}/skip`, {
    method: 'POST'
  })
}

export type GatewaySyncResult = {
  triggered: boolean
  noGateway?: boolean
  message?: string
}

// 触发拆合股/现金分红网关同步（Phase 3 后端网关同步端点上线前避免触发无效 404）
export async function triggerCorporateActionGatewaySync(_params?: {
  symbol?: string
  eventTypes?: string[]
}): Promise<API.Response<GatewaySyncResult>> {
  return {
    success: false,
    code: 404,
    msg: 'No split or cash dividend gateway configured',
    message: 'No split or cash dividend gateway configured',
    data: {
      triggered: false,
      noGateway: true
    }
  }
}

// 批量导入公司行动事件
export async function batchImportCorporateActionEvents(
  events: readonly SaveCorporateActionEventParams[]
): Promise<{ succeeded: number; failed: Array<{ row: number; reason: string }> }> {
  let succeeded = 0
  const failed: Array<{ row: number; reason: string }> = []
  for (let i = 0; i < events.length; i += 1) {
    try {
      const res = await saveCorporateActionEvent(events[i])
      if (res?.success) {
        succeeded += 1
      } else {
        failed.push({ row: i + 1, reason: res?.msg || 'Save failed' })
      }
    } catch (err) {
      failed.push({ row: i + 1, reason: err instanceof Error ? err.message : 'Save failed' })
    }
  }
  return { succeeded, failed }
}
