import { request } from '@/utils/request'

import type { PriceStatsItem, PriceStatsListParams } from './types'

export type * from './types'

export async function getPriceStatsList(params?: PriceStatsListParams) {
  return request<API.Response<API.PageResult<PriceStatsItem>>>('/api/trade-market/marketApi/priceStats/list', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function recalculatePriceStats(symbols?: string[]) {
  return request<API.Response<number>>('/api/trade-market/marketApi/priceStats/recalculate', {
    method: 'POST',
    data: { symbols }
  })
}
