import { request } from '@/utils/request'

export type LogKind = 'admin' | 'client' | 'system-error' | 'sms' | 'email' | 'personal'
export type LogRecord = {
  id?: string | number
  createTime?: string
  title?: string
  exceptionName?: string
  logData?: string
  logId?: string
  status?: string
  sendChannel?: string
  createBy?: string
  serviceId?: string
  method?: string
  requestUri?: string
  remoteIp?: string
  time?: string | number
  logLevel?: string
  [key: string]: unknown
}

export type LogQueryParams = {
  current?: number
  size?: number
  pageSize?: number
  startTime?: string
  endTime?: string
  title?: string
  createBy?: string
  dateRangeNoTime?: [string, string]
}

export type StructuredLogQueryParams = {
  current?: number
  size?: number
  startTime?: string
  endTime?: string
  keyword?: string
  level?: 'ALL' | 'INFO' | 'WARN' | 'ERROR'
  source?: string
  kind?: LogKind
  account?: string
}

export async function getLogPage(kind: LogKind, params: LogQueryParams, account?: string) {
  const { current = 1, size, pageSize, startTime, endTime, title, createBy } = params
  const paging = { current, size: size || pageSize || 20 }
  if (kind === 'email') {
    return request<API.Response<API.PageResult<LogRecord>>>('/api/blade-email/emailApi/emailSend/list', {
      method: 'GET',
      params: { ...paging, startTime, endTime, title }
    })
  }
  if (kind === 'personal' && !account) return { success: true, data: { records: [], total: 0 } }
  const filters: Record<string, unknown> = {
    ...paging,
    ...(createBy && { createBy_like: createBy }),
    ...(startTime && { createTime_ge: `${startTime} 00:00:00` }),
    ...(endTime && { createTime_le: `${endTime} 23:59:59` })
  }
  // Each journal stores its summary differently; SMS/error tables have no title column.
  if (title) {
    const summaryColumn = kind === 'system-error' ? 'exceptionName_like' : kind === 'sms' ? 'logData_like' : 'title_like'
    filters[summaryColumn] = title
  }
  if (kind === 'admin') filters.requestUri_notlike = 'Client/'
  if (kind === 'client') filters.requestUri_like = 'Client/'
  if (kind === 'sms') filters.logId_equal = 'sms'
  if (kind === 'personal') {
    delete filters.createBy_like
    filters.createBy_equal = account
  }
  // Generic log controllers bind query values through Condition/QueryWrapper.
  const type = kind === 'system-error' ? 'error' : kind === 'sms' ? 'usual' : 'api'
  return request<API.Response<API.PageResult<LogRecord>>>(`/api/blade-log/${type}/list`, { method: 'GET', params: filters })
}

export async function getStructuredAuditLogs(params: StructuredLogQueryParams) {
  const kind: LogKind = params.kind || 'admin'
  const query: LogQueryParams = {
    current: params.current || 1,
    size: params.size || 50,
    startTime: params.startTime,
    endTime: params.endTime,
    title: params.keyword,
    createBy: params.source
  }
  if (params.level === 'ERROR') {
    return getLogPage('system-error', query, params.account)
  }
  return getLogPage(kind, query, params.account)
}

export function logSummary(record: LogRecord): string {
  if (record.title) return String(record.title)
  if (record.exceptionName) return String(record.exceptionName)
  if (record.logData) {
    try {
      const parsed = JSON.parse(String(record.logData)) as { description?: unknown }
      return String(parsed.description || record.logId || '')
    } catch {
      return String(record.logId || '')
    }
  }
  return ''
}
