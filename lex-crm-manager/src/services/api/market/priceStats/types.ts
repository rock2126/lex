export type PriceAdjustmentBasis = 'FORWARD' | 'BACKWARD' | 'UNADJUSTED'

export interface PriceStatsItem {
  id: string
  symbol: string
  symbolGroup?: string
  assetClass?: 'FOREX' | 'CFD' | 'FUTURES' | 'STOCK' | 'CRYPTO'
  digits: number
  adjustmentBasis: PriceAdjustmentBasis
  todayOpen: string
  prevClose: string
  lastPrice: string
  todayHigh: string
  todayLow: string
  todayVolume: string
  todayTicks: string
  todayChange: string
  todayChangePct: string
  todayAmplitudePct: string
  prevSettlement?: string
  high52W: string
  low52W: string
  allTimeHigh: string
  allTimeLow: string
  return5D: string
  return1M: string
  return6M: string
  return1Y: string
  return5Y: string
  returnSinceListing: string
  returnYTD: string
  maxDrawdownPct: string
  maxDrawdownPeakDate?: string
  maxDrawdownTroughDate?: string
  updatedAt?: string
}

export interface PriceStatsListParams {
  keyword?: string
  assetClass?: string
  adjustmentBasis?: PriceAdjustmentBasis
  current?: number
  size?: number
}
