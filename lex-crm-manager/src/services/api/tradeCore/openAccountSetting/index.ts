import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import { request } from '@/utils/request'

import type {
  NativeAccountTypeConfig,
  OpenAccountMetaConfig,
  OpenAccountTypeListParams,
  OpeningGroupOption,
  SaveNativeAccountTypeParams
} from './types'

export type * from './types'

export async function getOpeningGroups() {
  const groups: OpeningGroupOption[] = []
  let current = 1
  while (true) {
    const res = await getAccountGroupPageList({ current, size: 100 })
    if (!res.success || !Array.isArray(res.data?.records)) {
      return { ...res, success: false, data: [] }
    }
    for (const item of res.data.records) {
      if (item.id === undefined || item.id === null) continue
      const id = String(item.id)
      groups.push({
        id,
        groupCode: item.groupCode || item.groupName || id,
        groupName: item.groupName || item.groupCode || id,
        currency: item.currencyUnit || '',
        isSimulate: Boolean(item.isSimulate),
        enabled: item.status === 'ENABLE',
        defaultLeverage: item.defaultLeverage?.toString(),
        defaultDeposit: item.defaultDeposit?.toString()
      })
    }
    if (current >= (res.data.pages ?? 1) || !res.data.records.length) return { ...res, data: groups }
    current++
  }
}

export async function getOpenAccountMetaConfig() {
  return request<API.Response<OpenAccountMetaConfig>>('/api/trade-core/coreApi/openAccountSetting/detail', {
    method: 'GET',
    skipErrorHandler: true
  })
}

export async function saveOpenAccountMetaConfig(body: Partial<OpenAccountMetaConfig>) {
  return request<API.Response<OpenAccountMetaConfig>>('/api/trade-core/coreApi/openAccountSetting/saveMeta', {
    method: 'POST',
    data: body
  })
}

export async function getNativeAccountTypeList(params?: OpenAccountTypeListParams) {
  return request<API.Response<NativeAccountTypeConfig[]>>('/api/trade-core/coreApi/openAccountSetting/accountTypes', {
    method: 'GET',
    params,
    skipErrorHandler: true
  })
}

export async function saveNativeAccountType(body: SaveNativeAccountTypeParams) {
  return request<API.Response<NativeAccountTypeConfig>>('/api/trade-core/coreApi/openAccountSetting/accountTypes/save', {
    method: 'POST',
    data: body
  })
}

export async function removeNativeAccountType(id: string) {
  return request<API.Response<void>>('/api/trade-core/coreApi/openAccountSetting/accountTypes/remove', {
    method: 'POST',
    data: { id }
  })
}
