import { request } from '@/utils/request'

export function getClientCapabilities() {
  return request<API.Response<{ manageClients: boolean; closeClients: boolean; closeAccounts: boolean; openAccounts: boolean }>>(
    '/api/trade-crm/crmApi/client/capabilities',
    { method: 'GET' }
  )
}

export type ClosureAction = 'REQUEST' | 'REVOKE' | 'COMPLETE'

export function changeClosure(clientId: string, action: ClosureAction, ticket?: string) {
  return request<API.Response<string>>('/api/trade-crm/crmApi/client/closure', {
    method: 'POST',
    params: { clientId, action, ticket }
  })
}
