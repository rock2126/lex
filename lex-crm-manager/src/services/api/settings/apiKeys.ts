import {
  type ActionPermissionMatrix,
  buildAgentOpenApiUrls,
  type ManagerApiKeyCreateResult,
  type ManagerApiKeyPayload,
  type ManagerApiKeyRecord,
  type ManagerApiKeyStatus,
  type ManagerApiKeyType
} from '@/pages/admin/settings/apiKeys/model'
import { type Wave3ApiResult, wave3Get, wave3Mutate } from '@/services/api/security/http'

export type { ManagerApiKeyRecord }

export interface ManagerApiKeyListQuery {
  current?: number
  size?: number
  type?: ManagerApiKeyType
  keyword?: string
  status?: ManagerApiKeyStatus
}

export interface ManagerApiKeyListResult {
  records: ManagerApiKeyRecord[]
  total: number
  managerCount?: number
  tradingCount?: number
}

export interface ManagerApiKeyWebhookTestResult {
  delivered?: boolean
  success?: boolean
  reachable?: boolean
  httpStatus?: number
  statusCode?: number
  status?: number
  latencyMs?: number
  durationMs?: number
  event?: string
  url?: string
  message?: string
  error?: string
}

export interface AgentWhoamiData {
  keyId: string
  tenantId?: string
  name: string
  keyType: ManagerApiKeyType
  status: ManagerApiKeyStatus
  allowTradeRequest?: boolean
  allowCreateAccount?: boolean
  restrictSpecificAccounts?: boolean
  accountGroupScope?: string
  allowedAccountIds?: string[]
  excludedAccountIds?: string[]
  symbolGroupScope?: string
  defaultAccountGroup?: string
  actionPermissions?: ActionPermissionMatrix
  tradeInstructions?: string[]
  orderTypes?: string[]
  ipWhitelistConfigured?: boolean
  webhookConfigured?: boolean
}

export interface AgentWhoamiProbeResult extends Wave3ApiResult<AgentWhoamiData> {
  latencyMs: number
}

interface RawWhoamiEnvelope {
  code?: number
  success?: boolean
  msg?: string
  message?: string
  error?: string
  error_description?: string
  data?: AgentWhoamiData | null
}

export function getAgentOpenApiUrl(origin?: string): string {
  const resolvedOrigin = origin ?? (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '')
  return buildAgentOpenApiUrls(resolvedOrigin).proxyUrl
}

export async function getManagerApiKeyList(params?: ManagerApiKeyListQuery) {
  return wave3Get<ManagerApiKeyListResult>('/api/blade-system/manager-api-key/list', params as Record<string, unknown> | undefined)
}

export async function getManagerApiKeyDetail(id: string) {
  return wave3Get<ManagerApiKeyRecord>('/api/blade-system/manager-api-key/detail', { id })
}

export async function createManagerApiKey(payload: ManagerApiKeyPayload) {
  return wave3Mutate<ManagerApiKeyCreateResult>('/api/blade-system/manager-api-key/create', 'POST', payload)
}

export async function updateManagerApiKey(payload: ManagerApiKeyPayload & { id: string }) {
  return wave3Mutate<ManagerApiKeyRecord>('/api/blade-system/manager-api-key/update', 'POST', payload)
}

export async function toggleManagerApiKeyStatus(id: string, status: ManagerApiKeyStatus) {
  return wave3Mutate<boolean>('/api/blade-system/manager-api-key/status', 'POST', { id, status })
}

export async function rotateManagerApiKeySecret(id: string) {
  return wave3Mutate<ManagerApiKeyCreateResult>('/api/blade-system/manager-api-key/rotate', 'POST', { id })
}

export async function deleteManagerApiKey(id: string) {
  return wave3Mutate<boolean>('/api/blade-system/manager-api-key/remove', 'POST', { id })
}

export async function testManagerApiKeyWebhook(id: string) {
  return wave3Mutate<ManagerApiKeyWebhookTestResult>('/api/blade-system/manager-api-key/test-webhook', 'POST', { id })
}

/**
 * Probes GET /api/agent/v1/whoami directly with the caller-provided API Key.
 * Uses native fetch with `credentials: 'omit'` instead of umiRequest so that:
 * 1) The logged-in admin's `Blade-Auth` and Basic `Authorization` headers are never injected.
 * 2) An invalid-key HTTP 401 response never triggers `requestErrorConfig.ts`'s `onLogout()`.
 * The raw API key is never persisted anywhere.
 */
export async function probeAgentWhoami(rawApiKey: string): Promise<AgentWhoamiProbeResult> {
  const trimmedKey = rawApiKey.trim()
  if (!trimmedKey) {
    return {
      success: false,
      status: 400,
      code: 400,
      message: '请先粘贴要测试的 API Key',
      latencyMs: 0
    }
  }

  const startedAt = Date.now()
  try {
    const response = await fetch('/api/agent/v1/whoami', {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'X-API-Key': trimmedKey
      }
    })
    const latencyMs = Math.max(0, Date.now() - startedAt)
    const status = response.status
    const pendingBackend = status === 404 || status === 405 || status === 501

    let payload: RawWhoamiEnvelope | null = null
    try {
      const text = await response.text()
      if (text) {
        payload = JSON.parse(text) as RawWhoamiEnvelope
      }
    } catch {
      payload = null
    }

    const bodyMessage = payload?.msg || payload?.message || payload?.error_description || payload?.error

    if (!response.ok) {
      const fallback =
        status === 401
          ? '无效的 API Key（HTTP 401）'
          : status === 403
          ? '权限不足（HTTP 403）'
          : pendingBackend
          ? 'Agent Whoami 接口尚未部署（HTTP 404），请等待网关服务更新'
          : `请求失败（HTTP ${status}）`
      return {
        success: false,
        status,
        code: payload?.code ?? status,
        pendingBackend,
        message: bodyMessage || fallback,
        latencyMs
      }
    }

    if (payload && typeof payload === 'object') {
      if ('success' in payload && !payload.success) {
        return {
          success: false,
          status,
          code: payload.code ?? status,
          message: bodyMessage || 'API Key 鉴权校验未通过',
          latencyMs
        }
      }
      if (payload.data && typeof payload.data === 'object') {
        return {
          success: true,
          status,
          code: payload.code ?? status,
          message: bodyMessage,
          data: payload.data,
          latencyMs
        }
      }
    }

    return {
      success: false,
      status,
      code: status,
      message: 'Whoami 接口返回格式异常，未解析到密钥身份信息',
      latencyMs
    }
  } catch (error: unknown) {
    const latencyMs = Math.max(0, Date.now() - startedAt)
    const msg = error instanceof Error ? error.message : '网络请求失败，请检查网关连通性'
    return {
      success: false,
      message: msg,
      latencyMs
    }
  }
}
