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
  source?: string
  kind: LogKind
  account?: string
}

type LogPage = API.Response<API.PageResult<LogRecord>>

async function requestLogPage(kind: LogKind, url: string, params: Record<string, unknown>): Promise<LogPage> {
  const response = await request<LogPage>(url, { method: 'GET', params })
  if (Array.isArray(response.data?.records)) {
    response.data.records = response.data.records.map((row) => ({
      id: row.id,
      createTime: row.createTime,
      title: logSummary(row),
      exceptionName: row.exceptionName,
      logLevel: row.logLevel,
      status: row.status,
      sendChannel: row.sendChannel,
      createBy: row.createBy,
      serviceId: row.serviceId,
      method: row.method,
      requestUri: row.requestUri?.split(/[?#]/, 1)[0],
      remoteIp: row.remoteIp,
      time: row.time,
      type: row.type,
      params: kind === 'email' || kind === 'sms' ? undefined : row.params
    }))
  }
  return response
}

export async function getLogPage(kind: LogKind, params: LogQueryParams, account?: string): Promise<LogPage> {
  const { current = 1, size, pageSize, startTime, endTime, title, createBy } = params
  const paging = { current, size: size || pageSize || 20 }
  const start = startTime && `${startTime} 00:00:00`
  const end = endTime && `${endTime} 23:59:59`
  if (kind === 'email') {
    return requestLogPage(kind, '/api/blade-email/emailApi/emailSend/list', {
      ...paging,
      startTime: start,
      endTime: end,
      title: title || undefined
    })
  }
  if (kind === 'personal' && (!account?.trim() || account === 'ALLALL')) {
    return { success: true, msg: '', message: '', data: { ...paging, records: [], total: 0, pages: 0 } }
  }
  const filters: Record<string, unknown> = {
    ...paging,
    ...(createBy && { createBy_like: createBy }),
    ...(start && { createTime_ge: start }),
    ...(end && { createTime_le: end })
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
  return requestLogPage(kind, `/api/blade-log/${type}/list`, filters)
}

export async function getStructuredAuditLogs(params: StructuredLogQueryParams) {
  const query: LogQueryParams = {
    current: params.current || 1,
    size: params.size || 50,
    startTime: params.startTime,
    endTime: params.endTime,
    title: params.keyword,
    createBy: params.source
  }
  return getLogPage(params.kind, query, params.account)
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
