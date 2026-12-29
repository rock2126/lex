export type TradeGranularity = 'DAY' | 'WEEK' | 'MONTH' | 'QUARTER'

export interface TradeAnalysisQueryParams {
  startTime?: string
  endTime?: string
  accountGroupId?: string
  groupPath?: string
  isSimulate?: boolean
  current?: number
  size?: number
}

export interface PlatformProfitSummary {
  accountCount?: string | number
  netDeposit?: string | number
  netEquity?: string | number
  totalProfit?: string | number
  positionCount?: string | number
  floatingProfit?: string | number
  pendingCount?: string | number
  historyCount?: string | number
  tradeCount?: string | number
  handlingFees?: string | number
  interestFees?: string | number
}

export interface SymbolTradeStatRow {
  symbol: string
  personCount: number
  tradeCount: number
  tradingVolume: string
  profit: string
  imgUrl?: string
}

export interface DailyTradeTrendRow {
  date: string
  tradeCount: number
  tradingVolume: string
  profit: string
  handlingFees: string
  interestFees: string
  netDeposit: string
  netEquity: string
  totalPnl: string
}

export interface PositionOrderRecord {
  id: string
  accountId: string
  accountGroupId?: string
  accountGroupCode?: string
  symbol: string
  buySell: 'BUY' | 'SELL'
  volume: string
  openPrice: string
  currentPrice?: string
  profit: string
  handlingFees?: string
  interestFees?: string
  contractSize?: string
  baseCurrency?: string
  usdRate?: string
}

export interface AccountRankRecord {
  accountId: string
  accountGroupCode?: string
  tradeCount: number
  grossWin?: string
  grossLoss?: string
  winCount?: number
  lossCount?: number
  tradingVolume: string
  profit: string
  handlingFees?: string
  interestFees?: string
}
