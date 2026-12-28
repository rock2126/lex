import type {
  ManagerApiKeyCreateResult,
  ManagerApiKeyPayload,
  ManagerApiKeyRecord,
  ManagerApiKeyStatus,
  ManagerApiKeyType
} from '@/pages/admin/settings/apiKeys/model'
import { wave3Get, wave3Mutate } from '@/services/api/security/http'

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
