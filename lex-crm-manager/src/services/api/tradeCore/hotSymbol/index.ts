import { request } from '@/utils/request'

import type { AddHotSymbolParams, GuestQuoteConfig, HotSymbolItem, SaveGuestConfigParams, SortHotSymbolsParams } from './types'

export type * from './types'

export async function getHotSymbolList() {
  return request<API.Response<HotSymbolItem[]>>('/api/trade-core/coreApi/hotSymbol/list', {
    method: 'GET',
    skipErrorHandler: true
  })
}

export async function addHotSymbol(body: AddHotSymbolParams) {
  return request<API.Response<HotSymbolItem>>('/api/trade-core/coreApi/hotSymbol/save', {
    method: 'POST',
    data: body
  })
}

export async function sortHotSymbols(body: SortHotSymbolsParams) {
  return request<API.Response<void>>('/api/trade-core/coreApi/hotSymbol/sort', {
    method: 'POST',
    data: body
  })
}

export async function removeHotSymbol(id: string) {
  return request<API.Response<void>>('/api/trade-core/coreApi/hotSymbol/remove', {
    method: 'POST',
    data: { id }
  })
}

export async function getGuestQuoteConfig() {
  return request<API.Response<GuestQuoteConfig>>('/api/trade-core/coreApi/hotSymbol/guestConfig', {
    method: 'GET',
    skipErrorHandler: true
  })
}

export async function saveGuestQuoteConfig(body: SaveGuestConfigParams) {
  return request<API.Response<GuestQuoteConfig>>('/api/trade-core/coreApi/hotSymbol/guestConfig/save', {
    method: 'POST',
    data: body
  })
}
