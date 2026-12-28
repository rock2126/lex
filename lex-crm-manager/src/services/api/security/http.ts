import type { RequestOptions } from '@umijs/max'
import { request as umiRequest } from '@umijs/max'

export interface Wave3ApiResult<T = undefined> {
  success: boolean
  code?: number
  status?: number
  pendingBackend?: boolean
  message?: string
  data?: T
}

interface HttpErrorShape {
  response?: {
    status?: number
    data?: {
      code?: number
      msg?: string
      message?: string
      error?: string
      error_description?: string
    }
  }
  info?: {
    code?: number
    message?: string
  }
  message?: string
}

function parseHttpError(error: unknown): { status?: number; code?: number; message: string; pendingBackend: boolean } {
  const err = (error ?? {}) as HttpErrorShape
  const status = err.response?.status
  const respData = err.response?.data
  const code = err.info?.code ?? respData?.code ?? status
  const pendingBackend = status === 404 || status === 405 || status === 501
  const fallbackMessage = pendingBackend
    ? '后端服务接口尚未部署（HTTP 404），请等待服务端就绪后重试'
    : err.message || '请求失败，请稍后重试'
  const message =
    err.info?.message || respData?.msg || respData?.message || respData?.error_description || respData?.error || fallbackMessage

  return { status, code, message, pendingBackend }
}

/**
 * Typed GET helper for Wave-3 endpoints: uses `skipErrorHandler: true` so 404 renders a clean
 * pending-backend banner instead of noisy error toasts.
 */
export async function wave3Get<T>(url: string, params?: Record<string, unknown>): Promise<Wave3ApiResult<T>> {
  try {
    const res = await umiRequest<API.Response<T>>(url, {
      method: 'GET',
      params,
      skipErrorHandler: true
    })
    if (res && typeof res === 'object' && 'success' in res) {
      return {
        success: Boolean(res.success),
        code: res.code,
        message: res.msg || res.message,
        data: res.data
      }
    }
    return {
      success: true,
      data: res as unknown as T
    }
  } catch (error: unknown) {
    const parsed = parseHttpError(error)
    return {
      success: false,
      status: parsed.status,
      code: parsed.code,
      pendingBackend: parsed.pendingBackend,
      message: parsed.message
    }
  }
}

/**
 * Fail-closed mutation helper for Wave-3 endpoints. Never fakes success on 404 or network failure.
 */
export async function wave3Mutate<T>(
  url: string,
  method: 'POST' | 'PUT' | 'DELETE',
  data?: unknown,
  extraOptions?: Omit<RequestOptions, 'method' | 'data' | 'skipErrorHandler'>
): Promise<Wave3ApiResult<T>> {
  try {
    const res = await umiRequest<API.Response<T>>(url, {
      method,
      data,
      skipErrorHandler: true,
      ...extraOptions
    })
    if (res && typeof res === 'object' && 'success' in res) {
      return {
        success: Boolean(res.success),
        code: res.code,
        message: res.msg || res.message,
        data: res.data
      }
    }
    return {
      success: false,
      message: '接口返回格式异常，操作未生效'
    }
  } catch (error: unknown) {
    const parsed = parseHttpError(error)
    return {
      success: false,
      status: parsed.status,
      code: parsed.code,
      pendingBackend: parsed.pendingBackend,
      message: parsed.message
    }
  }
}
