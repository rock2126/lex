import { request } from '@/utils/request'

import type {
  NativeAccountTypeConfig,
  OpenAccountMetaConfig,
  OpenAccountTypeListParams,
  OpeningGroupOption,
  SaveNativeAccountTypeParams
} from './types'

export type * from './types'

interface RawOpeningGroup {
  id?: string | number
  groupCode?: string
  groupName?: string
  currency?: string
  isSimulate?: boolean
  status?: number | string
  leverage?: string
  defaultLeverage?: string
  defaultDeposit?: string | number
  isOfficialServer?: boolean
}

/** Real existing endpoint: GET /api/trade-core/coreApi/account/openingGroups */
export async function getOpeningGroups(clientId?: string) {
  const res = await request<API.Response<RawOpeningGroup[]>>('/api/trade-core/coreApi/account/openingGroups', {
    method: 'GET',
    params: clientId ? { clientId } : undefined,
    skipErrorHandler: true
  })

  if (!res?.success || !Array.isArray(res.data)) {
    return {
      ...res,
      success: Boolean(res?.success),
      data: [] as OpeningGroupOption[]
    }
  }

  const normalized: OpeningGroupOption[] = res.data.map((item) => {
    const groupId = String(item.id ?? '')
    const rawLeverages = item.leverage
      ? String(item.leverage)
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
      : []

    return {
      id: groupId,
      groupCode: String(item.groupCode || item.groupName || groupId),
      groupName: String(item.groupName || item.groupCode || groupId),
      currency: String(item.currency || 'USD'),
      isSimulate: Boolean(item.isSimulate),
      enabled: item.status === undefined ? true : String(item.status) !== 'DISABLED' && Number(item.status) !== 0,
      leverages: rawLeverages,
      defaultLeverage: item.defaultLeverage ? String(item.defaultLeverage) : rawLeverages[0],
      defaultDeposit: item.defaultDeposit !== undefined ? String(item.defaultDeposit) : undefined,
      isOfficialServer: Boolean(item.isOfficialServer)
    }
  })

  return {
    ...res,
    data: normalized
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
