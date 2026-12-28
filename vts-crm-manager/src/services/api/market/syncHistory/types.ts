export type QuoteSyncDataType = 'M1' | 'TICKS'
export type QuoteSyncMode = 'REPLACE' | 'MERGE'
export type QuoteSyncStatus = 'WAITING' | 'SYNCING' | 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILED'

export interface QuoteSyncSymbolRow {
  sourcePattern: string
  targetTransform?: string
}

export interface QuoteSyncTaskConfig {
  server: string
  account: string
  password?: string
  dataType: QuoteSyncDataType
  mode: QuoteSyncMode
  fromTime?: string
  toTime?: string
  onlyQuoteSession: boolean
  symbols: QuoteSyncSymbolRow[]
}

export interface QuoteSyncHistoryItem {
  id: string
  configId?: string
  startTime: string
  endTime?: string
  status: QuoteSyncStatus
  server: string
  account: string
  dataType: QuoteSyncDataType
  mode: QuoteSyncMode
  fromTime?: string
  toTime?: string
  onlyQuoteSession: boolean
  symbolSummary: string
  symbols: QuoteSyncSymbolRow[]
  totalSymbols: number
  successSymbols: number
  failedSymbols: number
  progressPercent?: number
  operator?: string
  errorSummary?: string
}

export type QuoteSyncLogLevel = 'INFO' | 'WARN' | 'ERROR'

export interface QuoteSyncLogEntry {
  id: string
  taskId: string
  timestamp: string
  level: QuoteSyncLogLevel
  tag: string
  message: string
  isAnomaly?: boolean
}

export interface QuoteSyncHistoryParams {
  taskId?: string
  status?: QuoteSyncStatus
  dataType?: QuoteSyncDataType
  current?: number
  size?: number
}
