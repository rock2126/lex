import { request } from '@/utils/request'

import type { HoldingFeeChargeEntry, HoldingFeeRule, HoldingFeeStatus, SaveHoldingFeeRuleParams } from './types'

export type * from './types'

export async function getHoldingFeeRuleList() {
  return request<API.Response<HoldingFeeRule[]>>('/api/trade-core/coreApi/holdingFeeRule/list', {
    method: 'GET',
    skipErrorHandler: true
  })
}

export async function saveHoldingFeeRule(body: SaveHoldingFeeRuleParams) {
  return request<API.Response<HoldingFeeRule>>('/api/trade-core/coreApi/holdingFeeRule/save', {
    method: 'POST',
    data: body
  })
}

export async function removeHoldingFeeRule(id: string) {
  return request<API.Response<void>>('/api/trade-core/coreApi/holdingFeeRule/remove', {
    method: 'POST',
    data: { id }
  })
}

export async function toggleHoldingFeeRuleStatus(id: string, status: HoldingFeeStatus) {
  return request<API.Response<HoldingFeeRule>>('/api/trade-core/coreApi/holdingFeeRule/toggleStatus', {
    method: 'POST',
    data: { id, status }
  })
}

export async function sortHoldingFeeRules(ids: string[]) {
  return request<API.Response<void>>('/api/trade-core/coreApi/holdingFeeRule/sort', {
    method: 'POST',
    data: { ids }
  })
}

export async function getOrderHoldingFeeCharges(orderId: string) {
  return request<API.Response<HoldingFeeChargeEntry[]>>('/api/trade-core/coreApi/holdingFeeRule/refundPreview', {
    method: 'GET',
    params: { orderId },
    skipErrorHandler: true
  })
}
