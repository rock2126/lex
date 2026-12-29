export type HoldingFeeChargeMode = 'POINTS' | 'BASE_CURRENCY' | 'PROFIT_CURRENCY' | 'MARGIN_CURRENCY' | 'DEPOSIT_CURRENCY'

export type HoldingFeeStatus = 'ENABLED' | 'DISABLED'

/** 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat. null means day is unconfigured (skipped in exemption/frequency) */
export type WeekdayCoefficientMap = Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, string | null>>

export interface HoldingFeeSymbolItem {
  symbol: string
  buyFee: string
  sellFee: string
}

export interface HoldingFeeRule {
  id: string
  name: string
  status: HoldingFeeStatus
  accountGroupExpression: string
  includeAccounts: string
  excludeAccounts: string
  chargeMode: HoldingFeeChargeMode
  exemptionDays: number
  chargeFrequencyDays: number
  cumulative: boolean
  weekdayCoefficients: WeekdayCoefficientMap
  chargeTime: string // HH:mm
  serverTimeZone?: string
  skipBalanceCheck: boolean
  remark?: string
  symbols: HoldingFeeSymbolItem[]
  sortOrder: number
  createdAt?: string
  updatedAt?: string
  createdBy?: string
}

export interface SaveHoldingFeeRuleParams {
  id?: string
  name: string
  status: HoldingFeeStatus
  accountGroupExpression: string
  includeAccounts: string
  excludeAccounts: string
  chargeMode: HoldingFeeChargeMode
  exemptionDays: number
  chargeFrequencyDays: number
  cumulative: boolean
  weekdayCoefficients: WeekdayCoefficientMap
  chargeTime: string
  serverTimeZone?: string
  skipBalanceCheck: boolean
  remark?: string
  symbols: HoldingFeeSymbolItem[]
}

export interface HoldingFeeChargeEntry {
  chargeId: string
  orderId: string
  chargeDate: string
  amount: string // negative charge in account currency, e.g. '-12.00'
  currency: string
  remark: string
}

export interface HoldingFeeRefundPreview {
  orderId: string
  totalCharged: string
  refundAmount: string
  balanceOrderType: 'Balance:Charge'
  refundRemark: string
  chargeCount: number
  currency: string
}
