import { request } from '@/utils/request'

export type Period = 'DAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR'
export type Direction = 'deposit' | 'withdrawal' | 'credit_in' | 'credit_out'
export type FundingQuery = {
  period: Period
  start: string
  end: string
  currency?: string
  keyword?: string
  groups?: string[]
  type?: string
}
export type FundingOptions = { groups: { id: string; name: string }[]; canReadEntries: boolean }
type Amount = { direction: Direction; currency: string; amount: string }
type Flow = Amount & { orders: number; customers: number }
export type FundingReport = {
  totals: (Flow & { lifetime: string; today: string })[]
  trend: (Flow & { firstDate: string })[]
  distribution: (Amount & { groupId: string; groupName: string; accounts: number; band: number })[]
}
export type FundingEntry = {
  id: string
  accountId: string
  accountName?: string
  clientId: string
  clientName?: string
  groupName: string
  currency: string
  orderNo?: string
  amount: string
  balance: string
  type: string
  kycStatus?: string
  actor?: string
  actorType?: 'client' | 'manager' | 'crm' | 'system'
  actorName?: string
  remark?: string
  created: string
}

const base = '/api/trade-payment/paymentApi/report/funding'
const params = (query: FundingQuery) => ({ ...query, groups: query.groups?.join(',') || undefined })
export const fundingOptions = () => request<API.Response<FundingOptions>>(base + '/options', { method: 'GET' })
export const fundingSummary = (query: FundingQuery) =>
  request<API.Response<FundingReport>>(base + '/summary', { method: 'GET', params: params(query) })
export const fundingEntries = (query: FundingQuery, current: number, size: number) =>
  request<API.Response<API.PageResult<FundingEntry>>>(base + '/entries', { method: 'GET', params: { ...params(query), current, size } })
