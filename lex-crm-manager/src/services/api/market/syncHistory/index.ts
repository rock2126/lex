import { request } from '@/utils/request'

import type { QuoteSyncHistoryItem, QuoteSyncHistoryParams, QuoteSyncLogEntry, QuoteSyncRoute, QuoteSyncTaskConfig } from './types'

export type * from './types'

export async function getQuoteSyncHistoryList(params?: QuoteSyncHistoryParams) {
  return request<API.Response<API.PageResult<QuoteSyncHistoryItem>>>('/api/trade-market/marketApi/syncHistory/list', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function getQuoteSyncRoutes() {
  return request<API.Response<QuoteSyncRoute[]>>('/api/trade-market/marketApi/syncHistory/routes', {
    method: 'GET',
    skipErrorHandler: true
  })
}

export async function startQuoteSyncTask(body: QuoteSyncTaskConfig) {
  return request<API.Response<QuoteSyncHistoryItem>>('/api/trade-market/marketApi/syncHistory/start', {
    method: 'POST',
    data: body
  })
}

export async function stopQuoteSyncTask(id: string) {
  return request<API.Response<QuoteSyncHistoryItem>>('/api/trade-market/marketApi/syncHistory/stop', {
    method: 'POST',
    data: { id }
  })
}

export async function getQuoteSyncLogs(params: { taskId?: string; onlyAnomaly?: boolean }) {
  return request<API.Response<QuoteSyncLogEntry[]>>('/api/trade-market/marketApi/syncHistory/logs', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}
