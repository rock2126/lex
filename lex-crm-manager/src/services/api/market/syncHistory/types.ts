export type QuoteSyncDataType = 'M1' | 'TICKS'
export type QuoteSyncMode = 'REPLACE' | 'MERGE'
export type QuoteSyncStatus = 'WAITING' | 'SYNCING' | 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILED'

export interface QuoteSyncSymbolRow {
  sourcePattern: string
  targetTransform?: string
}

export interface QuoteSyncRoute {
  sourceCode: string
  sourceSymbol: string
  symbol: string
  fromTime: string
}

export interface QuoteSyncTaskConfig {
  sourceCode: string
  dataType: 'M1'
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
