export type GatewayType = 'TRADE' | 'QUOTE' | 'TRADE_QUOTE' | 'SPLIT' | 'DIVIDEND' | 'SWAP'

export type VisibleCreateGatewayType = 'TRADE' | 'QUOTE' | 'TRADE_QUOTE'

export type GatewayOrderType = 'MARKET' | 'LIMIT' | 'STOP'

export type GatewayProviderType = 'ONEZERO' | 'LMAX' | 'CT4' | 'PRIME_XM' | 'FIX_44' | 'CUSTOM'

export type GatewayConnectionStatus = 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED' | 'BUSY' | 'DISABLED'

export type AutoUpdateFrequency = 'REALTIME' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'INTERVAL' | 'DISABLED'

export type SymbolConflictStrategy = 'OVERWRITE' | 'SKIP' | 'MERGE'

export interface GatewayFixCustomParam {
  key: string
  value: string
}

export interface GatewayFixParams {
  host: string
  port: number
  senderCompId: string
  targetCompId: string
  username?: string
  password?: string
  heartbeatIntervalSec: number
  resetOnLogon: boolean
  sslEnabled: boolean
  quoteHost?: string
  quotePort?: number
  quoteSenderCompId?: string
  quoteTargetCompId?: string
  authAccount?: string
  customParams: GatewayFixCustomParam[]
}

export interface GatewaySymbolMapping {
  id: string
  sourceSymbol: string
  sourceSuffix?: string
  targetSymbol: string
  targetSuffix?: string
  volumeMultiplier: string
  priceMultiplier: string
  enabled: boolean
}

export interface GatewayReconnectConfig {
  autoReconnect: boolean
  reconnectIntervalSec: number
  maxRetries: number
  requestTimeoutMs: number
  backfillMissedTradesOnReconnect: boolean
  orderTypes: GatewayOrderType[]
}

export interface GatewayAutoSyncConfig {
  syncHistoryTicks: boolean
  syncHistoryKline: boolean
  syncSymbolInfo: boolean
  conflictStrategy: SymbolConflictStrategy
  autoSyncSymbolsWildcard: string
}

export interface UpdateSymbolInfoConfig {
  enabled: boolean
  frequency: AutoUpdateFrequency
  timeOfDay: string
  dayOfWeek?: number
  dayOfMonth?: number
  monthOfYear?: number
  intervalValue?: number
  intervalUnit?: 'MINUTE' | 'HOUR'
  autoImportNewSymbols: boolean
  targetInitCategory?: string
  syncContractSpecs: boolean
  syncTradingHours: boolean
  syncMargin: boolean
  syncSwap: boolean
}

export interface GatewayRecord {
  id: string
  name: string
  code: string
  gatewayType: GatewayType
  providerType: GatewayProviderType
  enabled: boolean
  priority: number
  connectionStatus: GatewayConnectionStatus
  tradeContextBusy: boolean
  reconnectLatencyMs?: number
  quoteLatencyMs?: number
  lastConnectedAt?: string
  lastDisconnectedAt?: string
  orderTypes: GatewayOrderType[]
  accountGroupWildcard: string
  symbolWildcard: string
  fixParams: GatewayFixParams
  symbolMappings: GatewaySymbolMapping[]
  reconnectConfig: GatewayReconnectConfig
  autoSyncConfig: GatewayAutoSyncConfig
  updateSymbolInfoConfig?: UpdateSymbolInfoConfig
  remark?: string
  updatedAt?: string
}

export type SaveGatewayPayload = Omit<GatewayRecord, 'id' | 'connectionStatus' | 'tradeContextBusy' | 'updatedAt'> & {
  id?: string
}

export type GatewaySymbolDiffStatus = 'UNCHANGED' | 'NEW' | 'REMOVED' | 'MODIFIED'

export interface GatewaySymbolBrowseItem {
  sourceSymbol: string
  mappedSymbol: string
  category: string
  diffStatus: GatewaySymbolDiffStatus
  digits: number
  contractSize: string
  marginCurrency: string
  profitCurrency: string
  minLot: string
  maxLot: string
  lotStep: string
  tradingHoursSummary: string
}

export interface GatewaySymbolSyncRequest {
  gatewayId: string
  symbols: string[]
  onlyImportNew: boolean
  syncHistoryTicks: boolean
  syncHistoryKline: boolean
  syncSymbolInfo: boolean
  conflictStrategy: SymbolConflictStrategy
}

export interface GatewaySymbolImportTask {
  taskId: string
  gatewayId: string
  gatewayName: string
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'STOPPED' | 'FAILED'
  progressPercent: number
  totalCount: number
  importedNewCount: number
  updatedCount: number
  failedCount: number
  message?: string
}

export type PositionCalcMode = 'FOREX' | 'FOREX_NO_LEVERAGE' | 'CFD' | 'CFD_INDEX' | 'CFD_LEVERAGE' | 'FUTURES'

export type PositionDisplayDimension = 'LOTS' | 'COUNT' | 'USD'

export type PositionOrderSide = 'BUY' | 'SELL'

export type GatewayHistoryOrderType = 'buy' | 'sell' | 'buylimit' | 'selllimit' | 'buystop' | 'sellstop'

export type GatewayHistoryStatus =
  | 'placed'
  | 'filled'
  | 'partial_filled'
  | 'partial_filled_partial_canceled'
  | 'rejected'
  | 'canceled'
  | 'expired'
  | 'timeout'

export interface GatewayPositionOrderRecord {
  id: string
  gatewayCode: string
  gatewayName: string
  symbol: string
  side: PositionOrderSide
  orderType: GatewayHistoryOrderType
  status: 'FILLED' | 'UNFILLED'
  lots: string
  price: string
  digits: number
  calcMode: PositionCalcMode
  contractSize: string
  tickPrice?: string
  tickSize?: string
  usdRate: string
  tradeTime: string
}

export interface LpReportRecord {
  id: string
  clientId?: string
  name?: string
  groupName?: string
  symbol: string
  buySell?: 'BUY' | 'SELL'
  type?: string
  orderVolume?: string
  tradePrice?: string
  lpOrderId?: string
  lpName?: string
  lpStatus?: string
  lpExecPrice?: string
  lpResponse?: string
  createTime?: string
}

export interface GatewayHistoryRecord {
  id: string
  gatewayId: string
  gatewayName: string
  requestTime: string
  accountId: string
  orderId: string
  status: GatewayHistoryStatus
  symbol: string
  execType: string
  orderType: GatewayHistoryOrderType
  volume: string
  customerPrice: string
  brokerPrice: string
  fillMode: 'Market' | 'Instant'
  executionPolicy: 'FOK' | 'IOC'
  expireTime?: string
  tradeReason: string
  comment?: string
  brokerOrderId?: string
  brokerDealId?: string
  filledVolume: string
  canceledVolume: string
  avgFillPrice: string
  executionTime?: string
  cancelTime?: string
  latencyMs?: number
}

export interface GatewayAlertRuleConfig {
  monitorTimeout: boolean
  monitorRejectRate: boolean
  windowType: 'MINUTES' | 'REQUESTS'
  windowSize: number
  minSuccessRatePercent: string
}

export interface GatewayLogItem {
  id: string
  gatewayId: string
  gatewayName: string
  level: 'INFO' | 'WARN' | 'ERROR'
  eventType: string
  message: string
  latencyMs?: number
  createdAt: string
}

// ============================================================
// Routing Engine (`路由 hbn`)
// ============================================================

export type RoutingConditionGroupKey = 'ACCOUNT' | 'SYMBOL' | 'ORDER' | 'MARKET' | 'TIME' | 'RISK'

export type RoutingConditionOperator = 'MATCH' | 'EQ' | 'NEQ' | 'IN' | 'NOT_IN' | 'GT' | 'GTE' | 'LT' | 'LTE' | 'BETWEEN'

export interface RoutingConditionItem {
  id: string
  group: RoutingConditionGroupKey
  field: string
  operator: RoutingConditionOperator
  value: string
  valueMax?: string
}

export type RoutingActionType = 'GATEWAY' | 'DEALER' | 'INTERNAL_B_BOOK' | 'REJECT'

export type RoutingFillMode = 'MARKET' | 'INSTANT'

export type RoutingPriceMode = 'MARKET_PRICE' | 'REQUEST_PRICE' | 'BEST_LP' | 'VWAP'

export interface RoutingPreprocessingConfig {
  enabled: boolean
  fillMode: RoutingFillMode
  instantMaxTimeDeviationSec: number
  instantMaxPositiveSlippagePoints?: string
  instantMaxNegativeSlippagePoints?: string
  autoConfirm: boolean
  checkStopLevel: boolean
  rejectOnPriceGap: boolean
}

export interface RoutingRule {
  id: string
  name: string
  enabled: boolean
  priority: number
  conditions: RoutingConditionItem[]
  actionType: RoutingActionType
  targetGatewayId?: string
  targetGatewayName?: string
  dealerPriority: number
  delayMs: number
  priceMode: RoutingPriceMode
  preprocessing: RoutingPreprocessingConfig
  remark?: string
  updatedAt?: string
}

export type SaveRoutingRulePayload = Omit<RoutingRule, 'id' | 'updatedAt'> & {
  id?: string
}

export interface RoutingLogItem {
  id: string
  ruleId: string
  ruleName: string
  orderId: string
  accountId: string
  symbol: string
  orderType: string
  volume: string
  matchedAction: RoutingActionType
  targetGatewayName?: string
  dealerPriority?: number
  delayMs: number
  status: 'ROUTED' | 'FALLBACK' | 'REJECTED'
  reason?: string
  createdAt: string
}

// ============================================================
// Automation Engine (`自动化 hbn`)
// ============================================================

export type AutomationPhase = 'PHASE_1_ACCOUNT'

export type AutomationTriggerEvent =
  | 'ACCOUNT_CREATED'
  | 'ACCOUNT_DEPOSIT'
  | 'ACCOUNT_WITHDRAW'
  | 'ACCOUNT_BALANCE_CHANGED'
  | 'ACCOUNT_MARGIN_LEVEL'
  | 'ACCOUNT_STOP_OUT'
  | 'ACCOUNT_EQUITY_THRESHOLD'
  | 'ACCOUNT_INACTIVE_DAYS'

export type AutomationCombinator = 'AND' | 'OR'

export type AutomationOperator = 'EQ' | 'NEQ' | 'GT' | 'GTE' | 'LT' | 'LTE' | 'IN' | 'NOT_IN' | 'CONTAINS' | 'WILDCARD'

export type AutomationConditionField =
  | 'accountGroup'
  | 'depositCurrency'
  | 'balance'
  | 'equity'
  | 'freeMargin'
  | 'marginLevel'
  | 'leverage'
  | 'accountStatus'
  | 'openPositionCount'
  | 'inactiveDays'
  | 'country'
  | 'tags'

export interface AutomationConditionLeaf {
  id: string
  kind: 'LEAF'
  field: AutomationConditionField
  operator: AutomationOperator
  value: string
}

export interface AutomationConditionGroup {
  id: string
  kind: 'GROUP'
  combinator: AutomationCombinator
  children: AutomationConditionNode[]
}

export type AutomationConditionNode = AutomationConditionGroup | AutomationConditionLeaf

export type AutomationActionType = 'CONFIG' | 'BALANCE' | 'POSITION' | 'WEBHOOK'

export interface AutomationConfigAction {
  id: string
  type: 'CONFIG'
  targetField: 'ACCOUNT_GROUP' | 'LEVERAGE' | 'TRADE_LICENSE' | 'STATUS' | 'TAG'
  targetValue: string
}

export interface AutomationBalanceAction {
  id: string
  type: 'BALANCE'
  operation: 'DEPOSIT_ADJUST' | 'WITHDRAW_ADJUST' | 'CREDIT_IN' | 'CREDIT_OUT'
  amount: string
  currency: string
  comment: string
}

export interface AutomationPositionAction {
  id: string
  type: 'POSITION'
  operation: 'CLOSE_ALL' | 'CANCEL_PENDING' | 'HEDGE_TRANSFER'
  symbolWildcard: string
  comment?: string
}

export interface AutomationWebhookAction {
  id: string
  type: 'WEBHOOK'
  method: 'POST' | 'PUT'
  url: string
  timeoutMs: number
  retryCount: number
  headers: Array<{ key: string; value: string }>
  payloadTemplate: string
}

export type AutomationAction = AutomationConfigAction | AutomationBalanceAction | AutomationPositionAction | AutomationWebhookAction

export interface AutomationRule {
  id: string
  name: string
  enabled: boolean
  phase: AutomationPhase
  triggerEvent: AutomationTriggerEvent
  accountGroupWildcard: string
  conditionTree: AutomationConditionGroup
  actions: AutomationAction[]
  cooldownSec: number
  maxExecutionsPerAccount?: number
  remark?: string
  updatedAt?: string
}

export type SaveAutomationRulePayload = Omit<AutomationRule, 'id' | 'updatedAt'> & {
  id?: string
}

export interface AutomationExecutionLog {
  id: string
  ruleId: string
  ruleName: string
  triggerEvent: AutomationTriggerEvent
  accountId: string
  accountGroup: string
  matched: boolean
  actionSummary: string
  status: 'SUCCESS' | 'PARTIAL_FAILED' | 'FAILED' | 'SKIPPED'
  errorMessage?: string
  durationMs: number
  executedAt: string
}

// ============================================================
// Common Response Helper Types
// ============================================================

export interface TradeEngineErrorShape {
  success?: boolean
  code?: number
  msg?: string
  message?: string
  errorInfo?: {
    status?: number
    code?: number
    error?: string
    message?: string
    msg?: string
  }
}

export interface PendingBackendCheckResult {
  pendingBackend: boolean
  message: string
}
