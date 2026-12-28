export type LeverageScopeMode = 'volume' | 'symbol_volume' | 'notional' | 'symbol_notional'

export interface LeverageTier {
  id: string
  /** Upper bound string (decimal) or 'INFINITY' for the final unbounded tier */
  to: string
  /** Multiplier for initial margin, e.g. '1.00' */
  initialMarginRate: string
  /** Multiplier for maintenance margin; empty string means no maintenance margin charged for floating leverage */
  maintenanceMarginRate: string
}

export interface ActiveTimeWindow {
  start: string // HH:mm:ss
  end: string // HH:mm:ss
}

export interface LeverageActiveSchedule {
  id: string
  enabled: boolean
  dateFrom: string // YYYY-MM-DD (default 1970-01-01)
  dateTo: string // YYYY-MM-DD (default 2100-01-01)
  /** Empty = All weeks; values 0 (Sun) .. 6 (Sat) */
  weekdays: number[]
  /** Empty = All months; values 1..12 */
  months: number[]
  /** Empty = All dates; values 1..31 */
  dates: number[]
  timeWindows: ActiveTimeWindow[]
}

export interface LeverageSymbolRule {
  id: string
  name: string
  description?: string
  symbolExpression: string
  scope: LeverageScopeMode
  currency?: string
  tiers: LeverageTier[]
  schedules: LeverageActiveSchedule[]
}

export interface LeverageRuleSet {
  id: string
  name: string
  description?: string
  assignedGroups: string
  rules: LeverageSymbolRule[]
  sortOrder: number
  updatedAt?: string
  updatedBy?: string
}

export interface SaveLeverageRuleSetParams {
  id?: string
  name: string
  description?: string
  assignedGroups?: string
  rules: LeverageSymbolRule[]
}
