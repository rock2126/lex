import { request } from '@/utils/request'

export type CustomerDistribution = { label?: string; customers: number }
export type CustomerActivity = {
  day: string
  registrations: number
  openingCustomers: number
  tradingCustomers: number
}
export type CustomerInsights = {
  asOf: string
  overview: Record<'total' | 'verified' | 'loginToday' | 'loginWeek' | 'loginMonth' | 'loginHalfYear', number>
  countries: CustomerDistribution[]
  languages: CustomerDistribution[]
  trend: CustomerActivity[]
}

export function getCustomerInsights(start: string, end: string, extra?: { broker?: string }) {
  return request<API.Response<CustomerInsights>>('/api/trade-crm/crmApi/client/insights', {
    method: 'GET',
    params: { start, end, ...(extra?.broker ? { broker: extra.broker } : {}) }
  })
}

export async function getCustomerSampleList(params?: { current?: number; size?: number; broker?: string }) {
  return request<API.Response<API.PageResult<Customer.ListItem>>>('/api/trade-crm/crmApi/client/list', {
    method: 'GET',
    params: {
      current: params?.current ?? 1,
      size: params?.size ?? 200,
      ...(params?.broker ? { broker: params.broker } : {})
    },
    skipErrorHandler: true
  })
}
