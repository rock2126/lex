import qs from 'qs'

import { formatSymbolConf } from '@/utils/business'
import { request } from '@/utils/request'

export async function openingGroups(clientId: string) {
  return request<API.Response<{ id: string; groupName: string; isSimulate: boolean; currencyUnit: string }[]>>(
    '/api/trade-core/coreApi/account/openingGroups',
    {
      method: 'GET',
      params: { clientId }
    }
  )
}

// 交易账户-新增
export async function AddAccount(body: Account.CreateAccount) {
  return request<API.Response<string>>('/api/trade-core/coreApi/account/save', {
    method: 'POST',
    data: body
  })
}

// 交易账户-修改
export async function UpdateAccount(body: Account.UpdateAccount) {
  return request<API.Response>('/api/trade-core/coreApi/account/update', {
    method: 'POST',
    data: body
  })
}

// 交易账户-充值
export async function rechargeAccount(body: Account.RechargeParams) {
  return request<API.Response>('/api/trade-core/coreApi/account/recharge', {
    method: 'POST',
    data: body
  })
}

// 交易账户-删除
export async function removeAccount(body: API.IdParam) {
  return request<API.Response>(`/api/trade-core/coreApi/account/remove?${qs.stringify(body)}`, {
    method: 'POST'
  })
}

// 资金变更记录-分页
export async function getMoneyRecordsPageList(params: Account.MoneyRecordsPageListParams) {
  return request<API.Response<API.PageResult<Account.MoneyRecordsPageListItem>>>('/api/trade-core/coreApi/account/moneyRecords', {
    method: 'GET',
    params
  })
}

// 交易账户-分页
export async function getAccountPageList(params: Account.AccountPageListParams) {
  return request<API.Response<API.PageResult<Account.AccountPageListItem>>>('/api/trade-core/coreApi/account/list', {
    method: 'GET',
    params: {
      ...params,
      groupIds: params.groupIds?.join(','),
      currencies: params.currencies?.join(','),
      statuses: params.statuses?.join(','),
      newestFirst: true
    }
  })
}

// 交易账户-详情
export async function getAccountDetail(params: API.IdParam) {
  return request<API.Response<Account.AccountPageListItem>>('/api/trade-core/coreApi/account/detail', {
    method: 'GET',
    params
  })
}

// 账号交易品种及配置-集合
export async function getTradeSymbolList(params: Account.TradeSymbolListParams) {
  return request<API.Response<Account.TradeSymbolListItem[]>>('/api/trade-core/coreApi/account/tradeSymbolList', {
    method: 'GET',
    params
  }).then((res) => {
    const records = res.data || []
    if (records.length > 0 && res.data) {
      const list = records.map((item) => {
        const symbolConf = item.symbolConf
        item.symbolConf = formatSymbolConf(symbolConf)
        return item
      })
      res.data = list
    }
    return res
  })
}

// 交易账户统计汇总（真实后端端点）
export async function getAccountCount(accountId: string) {
  return request<API.Response<Account.AccountCountSummary[]>>('/api/trade-core/coreApi/account/count', {
    method: 'GET',
    params: { accountId },
    skipErrorHandler: true
  })
}

// 交易账户盈亏统计（真实后端端点）
export async function getAccountProfit(accountId: string) {
  return request<API.Response<string>>('/api/trade-core/coreApi/account/count/accountProfit', {
    method: 'GET',
    params: { accountId },
    skipErrorHandler: true
  })
}

export type BatchAccountResult = {
  succeeded: string[]
  failed: Array<{ id: string; reason: string }>
}

// 批量修改交易账户（严格 fail-closed，逐条调用真实接口并汇报真实结果）
export async function batchUpdateAccounts(ids: readonly string[], patch: Omit<Account.UpdateAccount, 'id'>): Promise<BatchAccountResult> {
  const succeeded: string[] = []
  const failed: Array<{ id: string; reason: string }> = []
  for (const id of ids) {
    try {
      const res = await UpdateAccount({ id, ...patch })
      if (res?.success) {
        succeeded.push(id)
      } else {
        failed.push({ id, reason: res?.msg || 'Update failed' })
      }
    } catch (err) {
      failed.push({ id, reason: err instanceof Error ? err.message : 'Update failed' })
    }
  }
  return { succeeded, failed }
}

// 批量余额调整（严格 fail-closed）
export async function batchRechargeAccounts(items: readonly Account.RechargeParams[]): Promise<BatchAccountResult> {
  const succeeded: string[] = []
  const failed: Array<{ id: string; reason: string }> = []
  for (const item of items) {
    try {
      const res = await rechargeAccount(item)
      if (res?.success) {
        succeeded.push(item.accountId)
      } else {
        failed.push({ id: item.accountId, reason: res?.msg || 'Recharge failed' })
      }
    } catch (err) {
      failed.push({ id: item.accountId, reason: err instanceof Error ? err.message : 'Recharge failed' })
    }
  }
  return { succeeded, failed }
}

// 批量注销交易账户（严格 fail-closed）
export async function batchRemoveAccounts(ids: readonly string[]): Promise<BatchAccountResult> {
  const succeeded: string[] = []
  const failed: Array<{ id: string; reason: string }> = []
  for (const id of ids) {
    try {
      const res = await removeAccount({ id })
      if (res?.success) {
        succeeded.push(id)
      } else {
        failed.push({ id, reason: res?.msg || 'Close failed' })
      }
    } catch (err) {
      failed.push({ id, reason: err instanceof Error ? err.message : 'Close failed' })
    }
  }
  return { succeeded, failed }
}

// 账户概览与分布数据聚合（仅调用真实存在的后端端点，避免挂载 404）
export async function getAccountOverviewFeed(params?: { pageSize?: number }) {
  const size = params?.pageSize ?? 500
  const [accountsRes, groupsRes, marginCallRes] = await Promise.all([
    getAccountPageList({ current: 1, size }),
    request<API.Response<API.PageResult<AccountGroup.AccountGroupPageListItem>>>('/api/trade-core/coreApi/accountGroup/list', {
      method: 'GET',
      params: { current: 1, size: 500 },
      skipErrorHandler: true
    }),
    request<API.Response<Order.CrossHightListItem[]>>('/api/trade-core/coreApi/orders/crossHigh', {
      method: 'GET',
      skipErrorHandler: true
    })
  ])
  return {
    accounts: accountsRes?.success ? accountsRes.data?.records || [] : [],
    totalAccounts: accountsRes?.success ? Number(accountsRes.data?.total ?? 0) : 0,
    groups: groupsRes?.success ? groupsRes.data?.records || [] : [],
    marginCallList: marginCallRes?.success && Array.isArray(marginCallRes.data) ? marginCallRes.data : [],
    success: Boolean(accountsRes?.success)
  }
}
