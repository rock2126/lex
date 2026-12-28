export interface HotSymbolItem {
  id: string
  symbol: string
  alias?: string
  symbolGroupName?: string
  sortOrder: number
  createdAt?: string
}

export interface GuestQuoteConfig {
  accountGroupPath: string
  accountGroupId?: string
  updatedAt?: string
  updatedBy?: string
}

export interface AddHotSymbolParams {
  symbol: string
  alias?: string
  symbolGroupName?: string
}

export interface SortHotSymbolsParams {
  ids: string[]
}

export interface SaveGuestConfigParams {
  accountGroupPath: string
  accountGroupId?: string
}
