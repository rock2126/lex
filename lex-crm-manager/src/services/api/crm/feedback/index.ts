import { request } from '@/utils/request'

export type FeedbackStatus = 'PENDING' | 'REPLIED' | 'ARCHIVED'

export type FeedbackItem = {
  id: string
  clientId?: string
  clientName?: string
  content: string
  contact?: string
  status?: FeedbackStatus
  replyContent?: string
  replyBy?: string
  replyTime?: string
  createTime: string
}

export type FeedbackListParams = {
  current?: number
  size?: number
  keyword?: string
  clientId?: string
  status?: FeedbackStatus
  startTime?: string
  endTime?: string
}

export type FeedbackReplyParams = {
  id: string
  replyContent: string
}

export type FeedbackArchiveParams = {
  id: string
  status: FeedbackStatus
}

export type FeedbackServiceResult<T> = API.Response<T> & {
  backendPending?: boolean
  statusCode?: number
}

function isEndpointPending(res: unknown): boolean {
  if (!res || typeof res !== 'object') return false
  const record = res as { code?: number; status?: number; statusCode?: number; errorInfo?: { status?: number }; message?: string }
  const code = record.statusCode ?? record.status ?? record.errorInfo?.status ?? record.code
  if (code === 404 || code === 405 || code === 501) return true
  const msg = String(record.message || '')
  return /404|not found|no static resource|no handler/i.test(msg)
}

export async function getFeedbackList(params: FeedbackListParams): Promise<FeedbackServiceResult<API.PageResult<FeedbackItem>>> {
  const res = (await request<API.Response<API.PageResult<FeedbackItem>>>('/api/trade-crm/crmApi/feedback/list', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })) as FeedbackServiceResult<API.PageResult<FeedbackItem>>
  if (!res?.success && isEndpointPending(res)) {
    return {
      ...res,
      success: false,
      backendPending: true
    }
  }
  return res
}

export async function getFeedbackDetail(id: string): Promise<FeedbackServiceResult<FeedbackItem>> {
  const res = (await request<API.Response<FeedbackItem>>('/api/trade-crm/crmApi/feedback/detail', {
    method: 'GET',
    params: { id },
    skipErrorHandler: true
  })) as FeedbackServiceResult<FeedbackItem>
  if (!res?.success && isEndpointPending(res)) {
    return { ...res, success: false, backendPending: true }
  }
  return res
}

export async function replyFeedback(body: FeedbackReplyParams): Promise<FeedbackServiceResult<unknown>> {
  const res = (await request<API.Response<unknown>>('/api/trade-crm/crmApi/feedback/reply', {
    method: 'POST',
    data: body,
    skipErrorHandler: true
  })) as FeedbackServiceResult<unknown>
  if (!res?.success && isEndpointPending(res)) {
    return { ...res, success: false, backendPending: true }
  }
  return res
}

export async function updateFeedbackStatus(body: FeedbackArchiveParams): Promise<FeedbackServiceResult<unknown>> {
  const res = (await request<API.Response<unknown>>('/api/trade-crm/crmApi/feedback/status', {
    method: 'POST',
    data: body,
    skipErrorHandler: true
  })) as FeedbackServiceResult<unknown>
  if (!res?.success && isEndpointPending(res)) {
    return { ...res, success: false, backendPending: true }
  }
  return res
}
