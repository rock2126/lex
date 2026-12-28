import { request } from '@/utils/request'

import type { LeverageRuleSet, SaveLeverageRuleSetParams } from './types'

export type * from './types'

export async function getLeverageRuleList() {
  return request<API.Response<LeverageRuleSet[]>>('/api/trade-core/coreApi/leverageRule/list', {
    method: 'GET',
    skipErrorHandler: true
  })
}

export async function saveLeverageRuleSet(body: SaveLeverageRuleSetParams) {
  return request<API.Response<LeverageRuleSet>>('/api/trade-core/coreApi/leverageRule/save', {
    method: 'POST',
    data: body
  })
}

export async function removeLeverageRuleSet(id: string) {
  return request<API.Response<void>>('/api/trade-core/coreApi/leverageRule/remove', {
    method: 'POST',
    data: { id }
  })
}

export async function sortLeverageRuleSets(ids: string[]) {
  return request<API.Response<void>>('/api/trade-core/coreApi/leverageRule/sort', {
    method: 'POST',
    data: { ids }
  })
}

export async function assignLeverageRuleGroups(id: string, assignedGroups: string) {
  return request<API.Response<LeverageRuleSet>>('/api/trade-core/coreApi/leverageRule/assignGroups', {
    method: 'POST',
    data: { id, assignedGroups }
  })
}

export async function removeLeverageRuleGroups(id: string, groupPaths: string[]) {
  return request<API.Response<LeverageRuleSet>>('/api/trade-core/coreApi/leverageRule/removeGroups', {
    method: 'POST',
    data: { id, groupPaths }
  })
}
