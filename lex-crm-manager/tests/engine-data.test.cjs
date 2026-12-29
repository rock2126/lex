const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

function loadTsModule(relPath) {
  const fullPath = path.resolve(__dirname, '..', relPath)
  const source = fs.readFileSync(fullPath, 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  })
  const mod = { exports: {} }
  const fn = new Function('exports', 'require', 'module', outputText)
  fn(mod.exports, require, mod)
  return mod.exports
}

const openAccountModel = loadTsModule('src/pages/admin/openAccountSetting/model.ts')
const hotSymbolModel = loadTsModule('src/pages/admin/hotSymbol/model.ts')
const tradeAnalysisModel = loadTsModule('src/pages/admin/tradeAnalysis/model.ts')
const leverageModel = loadTsModule('src/pages/admin/system/leverage/model.ts')
const holdingFeeModel = loadTsModule('src/pages/admin/system/holdingFee/model.ts')
const syncHistoryModel = loadTsModule('src/pages/admin/quoteSource/syncHistory/model.ts')
const priceStatsModel = loadTsModule('src/pages/admin/quoteSource/priceStats/model.ts')

// ============================================================================
// WS-12: Open Account Settings (URL > Native priority, CS URL ?platform=lex)
// ============================================================================
test('openAccountSetting: 20260616 rule prioritizes Company URL over Native config, hides when both empty', () => {
  const nativeConfigs = [
    {
      id: 'cfg-1',
      environment: 'REAL',
      islamic: false,
      accountTypeNames: [{ language: 'en-US', content: 'Standard' }],
      groupIds: ['101'],
      groupCodes: ['Real/STD'],
      defaultOpeningGroups: [{ currency: 'USD', groupId: '101', groupCode: 'Real/STD' }],
      leverages: ['100', '500'],
      initialFunds: []
    }
  ]

  // URL present -> takes precedence over native config
  const withUrl = openAccountModel.resolveOpenAccountEntry(
    'REAL',
    { realOpenUrl: 'https://portal.example.com/open-real' },
    nativeConfigs
  )
  assert.equal(withUrl.mode, 'EMBEDDED_H5_URL')
  assert.equal(withUrl.targetUrl, 'https://portal.example.com/open-real')

  // URL empty -> falls back to native config
  const withoutUrl = openAccountModel.resolveOpenAccountEntry('REAL', { realOpenUrl: '   ' }, nativeConfigs)
  assert.equal(withoutUrl.mode, 'NATIVE_CONFIG')
  assert.equal(withoutUrl.nativeConfigs.length, 1)

  // Both empty for DEMO -> hides button (watch-only)
  const demoEmpty = openAccountModel.resolveOpenAccountEntry('DEMO', {}, nativeConfigs)
  assert.equal(demoEmpty.mode, 'HIDDEN_WATCH_ONLY')
})

test('openAccountSetting: Customer Service URL detects ?platform=lex and legacy typo ?platfom=lex', () => {
  const canonical = openAccountModel.resolveCustomerServiceUrl('https://cs.example.com/chat?platform=lex', {
    language: 'zh-CN',
    darkMode: true,
    platformApp: 'ios'
  })
  assert.equal(canonical.isLexIntegrated, true)
  assert.equal(canonical.usedLegacyTypoKey, false)
  assert.match(canonical.resolvedUrl, /lang=zh-CN/)
  assert.match(canonical.resolvedUrl, /theme=dark/)
  assert.match(canonical.resolvedUrl, /app=ios/)

  const legacy = openAccountModel.resolveCustomerServiceUrl('https://cs.example.com/chat?platfom=lex', {
    language: 'en-US'
  })
  assert.equal(legacy.isLexIntegrated, true)
  assert.equal(legacy.usedLegacyTypoKey, true)

  const external = openAccountModel.resolveCustomerServiceUrl('https://zendesk.example.com/help', {
    language: 'en-US'
  })
  assert.equal(external.isLexIntegrated, false)
  assert.equal(external.resolvedUrl, 'https://zendesk.example.com/help')
})

test('openAccountSetting: enforces English-first non-removable agreement validation', () => {
  const missingFirst = openAccountModel.validateAgreements([
    { id: '1', language: 'zh-CN', title: '协议', url: 'https://a.com' }
  ])
  assert.equal(missingFirst.valid, false)

  const valid = openAccountModel.validateAgreements([
    { id: '1', language: 'en-US', title: 'Terms', url: 'https://a.com/terms' }
  ])
  assert.equal(valid.valid, true)
})

test('hotSymbol: filters hot symbols by group symbols and falls back guest group to Real/FREE_QUOTE', () => {
  const hot = [
    { id: '1', symbol: 'EURUSD', sortOrder: 1 },
    { id: '2', symbol: 'XAUUSD', sortOrder: 2 },
    { id: '3', symbol: 'BTCUSD', sortOrder: 3 }
  ]
  const visible = hotSymbolModel.filterHotSymbolsForAccountGroup(hot, ['EURUSD', 'BTCUSD'])
  assert.deepEqual(
    visible.map((s) => s.symbol),
    ['EURUSD', 'BTCUSD']
  )

  const reordered = hotSymbolModel.reorderHotSymbols(hot, 2, 0)
  assert.deepEqual(
    reordered.map((s) => s.symbol),
    ['BTCUSD', 'EURUSD', 'XAUUSD']
  )

  const fallback = hotSymbolModel.resolveEffectiveGuestGroup('')
  assert.equal(fallback.groupPath, 'Real/FREE_QUOTE')
  assert.equal(fallback.isFallbackDefault, true)
})

// ============================================================================
// WS-13: Trade Overview & Analysis (position summary, sentiment, history KPIs)
// ============================================================================
test('tradeAnalysis: aggregates position summary, exposure, sentiment and win-rate/payoff with big.js', () => {
  const positions = [
    {
      id: '1',
      accountId: 'A1',
      symbol: 'EURUSD',
      buySell: 'BUY',
      volume: '2.00',
      openPrice: '1.10000',
      profit: '250.50',
      contractSize: '100000',
      usdRate: '1'
    },
    {
      id: '2',
      accountId: 'A2',
      symbol: 'EURUSD',
      buySell: 'SELL',
      volume: '0.50',
      openPrice: '1.10500',
      profit: '-50.25',
      contractSize: '100000',
      usdRate: '1'
    }
  ]

  const summary = tradeAnalysisModel.aggregatePositionSummary(positions)
  assert.equal(summary.length, 1)
  assert.equal(summary[0].netVolume, '1.50')
  assert.equal(summary[0].totalVolume, '2.50')
  assert.equal(summary[0].totalProfit, '200.25')

  const sentiment = tradeAnalysisModel.computePositionSentiment(positions)
  assert.equal(sentiment.buyCountRatioPct, '50.00')
  assert.equal(sentiment.buyVolumeRatioPct, '80.00')

  const hist = tradeAnalysisModel.computeHistoryMetrics(
    [{ date: '2026-01-01', tradeCount: 10, tradingVolume: '12.5', profit: '500', handlingFees: '-20', interestFees: '-5', netDeposit: '1000', netEquity: '1475', totalPnl: '475' }],
    [
      { accountId: 'A1', tradeCount: 6, winCount: 6, lossCount: 0, tradingVolume: '8', profit: '600' },
      { accountId: 'A2', tradeCount: 4, winCount: 0, lossCount: 4, tradingVolume: '4.5', profit: '-100' }
    ]
  )
  assert.equal(hist.winRatePct, '60.00')
  assert.equal(hist.payoffRatio, '4.00')
  assert.equal(hist.netPnl, '475.00')
})

// ============================================================================
// WS-14: Floating Leverage (cap=30, duplicate bounds, schedules, pending continuation)
// ============================================================================
test('leverage: enforces 30-rule cap, duplicate upper-bound check, and schedule combinations', () => {
  const tooMany = Array.from({ length: 31 }, (_, i) => ({
    id: `r-${i}`,
    name: `Rule ${i}`,
    symbolExpression: '*',
    scope: 'volume',
    tiers: [],
    schedules: []
  }))
  assert.equal(leverageModel.validateLeverageRuleCap(tooMany).valid, false)
  assert.equal(leverageModel.validateLeverageRuleCap(tooMany.slice(0, 30)).valid, true)

  const dupTiers = leverageModel.validateLeverageTiers([
    { id: '1', to: '10', initialMarginRate: '1.00', maintenanceMarginRate: '1.00' },
    { id: '2', to: '10.0', initialMarginRate: '2.00', maintenanceMarginRate: '2.00' }
  ])
  assert.equal(dupTiers.valid, false)
  assert.deepEqual(dupTiers.duplicateBounds, ['10'])

  // Forbidden weekday + date combo -> Incorrect settings
  const badSchedule = leverageModel.validateLeverageSchedule({
    id: 's1',
    enabled: true,
    dateFrom: '2025-01-01',
    dateTo: '2026-12-31',
    weekdays: [1, 3],
    months: [],
    dates: [15],
    timeWindows: [{ start: '00:00:00', end: '23:59:59' }]
  })
  assert.equal(badSchedule.valid, false)
  assert.equal(badSchedule.message, 'Incorrect settings')

  // Union merge of overlapping time windows
  const merged = leverageModel.mergeTimeWindows([
    { start: '01:00:00', end: '03:00:00' },
    { start: '02:00:00', end: '05:00:00' }
  ])
  assert.deepEqual(merged, [{ start: '01:00:00', end: '05:00:00' }])
})

test('leverage: evaluates tiered floating margin with 20250805 pending-order continuation rule', () => {
  const tiers = [
    { id: '1', to: '10', initialMarginRate: '1.00', maintenanceMarginRate: '1.00' },
    { id: '2', to: '20', initialMarginRate: '2.00', maintenanceMarginRate: '2.00' },
    { id: '3', to: '30', initialMarginRate: '3.00', maintenanceMarginRate: '3.00' },
    { id: '4', to: 'INFINITY', initialMarginRate: '4.00', maintenanceMarginRate: '4.00' }
  ]

  // Position = 15 lots (10 @ 1.0 + 5 @ 2.0) * 1000 = 10000 + 10000 = 20000
  // Pending = 10 lots continues from 15..25 -> (5 @ 2.0 + 5 @ 3.0) * 1000 = 10000 + 15000 = 25000
  const res = leverageModel.evaluateTieredFloatingMargin({
    tiers,
    positionUnits: '15',
    pendingUnits: '10',
    unitBaseMargin: '1000'
  })

  assert.equal(res.positionMargin, '20000.00')
  assert.equal(res.pendingMargin, '25000.00')
  assert.equal(res.totalMargin, '45000.00')
})

test('leverage: overlapping active rules select the last matching rule (20250825)', () => {
  const rules = [
    {
      id: 'r1',
      name: 'Forex General',
      symbolExpression: 'Forex/*',
      scope: 'volume',
      tiers: [],
      schedules: [] // always active
    },
    {
      id: 'r2',
      name: 'EURUSD Monthly 1st',
      symbolExpression: 'Forex/EURUSD',
      scope: 'volume',
      tiers: [],
      schedules: [
        {
          id: 's1',
          enabled: true,
          dateFrom: '2025-01-01',
          dateTo: '2030-01-01',
          weekdays: [],
          months: [],
          dates: [1],
          timeWindows: [{ start: '00:00:00', end: '23:59:59' }]
        }
      ]
    }
  ]

  const onFirst = leverageModel.selectActiveLeverageRule(rules, 'Forex/EURUSD', new Date(2026, 4, 1, 12, 0, 0))
  assert.equal(onFirst.id, 'r2')

  const onSecond = leverageModel.selectActiveLeverageRule(rules, 'Forex/EURUSD', new Date(2026, 4, 2, 12, 0, 0))
  assert.equal(onSecond.id, 'r1')
})

// ============================================================================
// WS-14: Holding Fees (exemption/frequency, unconfigured weekday skip, CSV, refund)
// ============================================================================
test('holdingFee: skips unconfigured weekends vs zero-configured weekends and handles cumulative mode', () => {
  // Opened Friday 2025-07-18, exemption 2 days, cumulative = true, Sat/Sun UNCONFIGURED (null)
  // Fri (day 1, exempt, coeff 1), Sat (skip), Sun (skip), Mon (day 2, exempt, coeff 1), Tue (day 3, first charge, coeff 1)
  // Cumulative multiplier on Tue = 1 + 1 + 1 = 3 => -10 * 3 = -30.00
  const unconfiguredWeekend = holdingFeeModel.simulateHoldingFeeSchedule({
    openDate: '2025-07-18',
    horizonDays: 6,
    exemptionDays: 2,
    chargeFrequencyDays: 0,
    cumulative: true,
    weekdayCoefficients: { 0: null, 1: '1', 2: '1', 3: '1', 4: '1', 5: '1', 6: null },
    dailyUnitFee: '-10'
  })
  assert.equal(unconfiguredWeekend.firstChargeDate, '2025-07-22')
  assert.equal(unconfiguredWeekend.totalFee, '-30.00')

  // Sat/Sun configured as 0: Fri (day 1, coeff 1), Sat (day 2, coeff 0), Sun (day 3, first charge, coeff 0)
  // Cumulative multiplier on Sun = 1 + 0 + 0 = 1 => -10 * 1 = -10.00
  const zeroWeekend = holdingFeeModel.simulateHoldingFeeSchedule({
    openDate: '2025-07-18',
    horizonDays: 5,
    exemptionDays: 2,
    chargeFrequencyDays: 0,
    cumulative: true,
    weekdayCoefficients: { 0: '0', 1: '1', 2: '1', 3: '1', 4: '1', 5: '1', 6: '0' },
    dailyUnitFee: '-10'
  })
  assert.equal(zeroWeekend.firstChargeDate, '2025-07-20')
  assert.equal(zeroWeekend.totalFee, '-10.00')
})

test('holdingFee: parses & exports CSV and computes exact Balance:Charge refund preview', () => {
  const csv = 'Symbol,Buy Holding Fee,Sell Holding Fee\nEURUSD,-1.25,0.5\nXAUUSD,-3.75,-2.00\nEURUSD,-9,9'
  const parsed = holdingFeeModel.parseHoldingFeeSymbolsCsv(csv)
  assert.equal(parsed.items.length, 2)
  assert.equal(parsed.errors.length, 1)

  const exported = holdingFeeModel.exportHoldingFeeSymbolsCsv(parsed.items)
  assert.equal(exported, 'Symbol,Buy Holding Fee,Sell Holding Fee\nEURUSD,-1.25,0.5\nXAUUSD,-3.75,-2.00')

  const refund = holdingFeeModel.buildHoldingFeeRefundPreview('665920', [
    { chargeId: 'c1', orderId: '665920', chargeDate: '2025-07-21', amount: '-4.25', currency: 'USD', remark: 'Holding Fees (#665920)' },
    { chargeId: 'c2', orderId: '665920', chargeDate: '2025-07-22', amount: '-7.75', currency: 'USD', remark: 'Holding Fees (#665920)' },
    { chargeId: 'c3', orderId: '665921', chargeDate: '2025-07-22', amount: '-99.00', currency: 'USD', remark: 'Holding Fees (#665921)' }
  ])
  assert.equal(refund.totalCharged, '-12.00')
  assert.equal(refund.refundAmount, '12.00')
  assert.equal(refund.balanceOrderType, 'Balance:Charge')
  assert.equal(refund.refundRemark, 'Remove Holding Fees (#665920)')
  assert.equal(refund.chargeCount, 2)
})

// ============================================================================
// WS-15: Quote Sync History V2.1.0 & Price Statistics
// ============================================================================
test('syncHistory: checks configured mappings, closed UTC windows, concurrency cap and anomaly navigation', () => {
  const request = {
    sourceCode: 'feed',
    dataType: 'M1',
    mode: 'REPLACE',
    fromTime: '2025-01-01 00:00:00',
    toTime: '2025-01-01 01:00:00',
    onlyQuoteSession: false,
    symbols: [{ sourcePattern: 'TEST.m', targetTransform: 'TEST' }]
  }
  assert.equal(syncHistoryModel.validateSyncTaskConfig(request).valid, true)
  assert.equal(syncHistoryModel.validateSyncTaskConfig({ ...request, mode: 'MERGE' }).valid, false)
  assert.equal(syncHistoryModel.validateSyncTaskConfig(request, 1, 1).valid, false)
  for (const invalid of [
    { sourceCode: '' },
    { symbols: [] },
    { symbols: [{ sourcePattern: '*' }] },
    { dataType: 'TICKS' },
    { onlyQuoteSession: true },
    { toTime: request.fromTime },
    { toTime: '2025-01-09 00:00:00' }
  ]) {
    assert.equal(syncHistoryModel.validateSyncTaskConfig({ ...request, ...invalid }).valid, false)
  }

  assert.equal(syncHistoryModel.resolveStatusAfterStop({ status: 'WAITING', successSymbols: 0 }), 'FAILED')
  assert.equal(syncHistoryModel.resolveStatusAfterStop({ status: 'SYNCING', successSymbols: 0 }), 'FAILED')
  assert.equal(syncHistoryModel.resolveStatusAfterStop({ status: 'SYNCING', successSymbols: 2 }), 'PARTIAL_SUCCESS')

  const logs = [
    { id: '1', taskId: 'T1', timestamp: '10:00:00', level: 'INFO', tag: '任务启动', message: 'start' },
    { id: '2', taskId: 'T1', timestamp: '10:00:05', level: 'ERROR', tag: '同步失败', message: 'missing symbol' },
    { id: '3', taskId: 'T1', timestamp: '10:00:10', level: 'WARN', tag: '部分成功', message: 'partial' }
  ]
  assert.equal(syncHistoryModel.findNextAnomalyIndex(logs, -1, 'next'), 1)
  assert.equal(syncHistoryModel.findNextAnomalyIndex(logs, 1, 'next'), 2)
  assert.equal(syncHistoryModel.findNextAnomalyIndex(logs, 2, 'prev'), 1)
})

test('syncHistory: displays Chinese stages and skips successful summaries when navigating anomalies', () => {
  const summary = { tag: 'END', level: 'INFO', isAnomaly: false, message: '成功 2 个，失败 0 个' }
  const failed = { tag: 'SYMBOL', level: 'ERROR', message: '源：GBPUSD，目标：GBPUSDm，读取超时' }
  assert.equal(syncHistoryModel.isAnomalySyncLog(summary), false)
  assert.equal(syncHistoryModel.findNextAnomalyIndex([summary, failed], -1, 'next'), 1)
  assert.equal(syncHistoryModel.syncLogLabel('START'), '任务启动')
  assert.equal(syncHistoryModel.syncLogLabel('M1'), '分段写入完成')
  assert.equal(syncHistoryModel.syncLogLabel('SYMBOL'), '品种同步失败')
  assert.equal(syncHistoryModel.syncLogLabel('STOP'), '任务已停止')
  assert.equal(syncHistoryModel.syncLogLabel('旧版事件'), '旧版事件')
})

test('priceStats: selects adjustment priority and computes returns + max drawdown accurately with big.js', () => {
  assert.equal(priceStatsModel.selectAdjustmentBasis({ hasForwardAdjusted: true, hasBackwardAdjusted: true }), 'FORWARD')
  assert.equal(priceStatsModel.selectAdjustmentBasis({ hasForwardAdjusted: false, hasBackwardAdjusted: true }), 'BACKWARD')
  assert.equal(priceStatsModel.selectAdjustmentBasis({ hasForwardAdjusted: false, hasBackwardAdjusted: false }), 'UNADJUSTED')

  const bars = [
    { date: '2024-12-31', open: '100', high: '100', low: '98', close: '100' },
    { date: '2025-03-01', open: '100', high: '120', low: '100', close: '115' },
    { date: '2025-06-01', open: '115', high: '116', low: '90', close: '95' },
    { date: '2025-12-31', open: '95', high: '112', low: '94', close: '110' },
    { date: '2026-01-05', open: '110', high: '115', low: '105', close: '112' }
  ]

  const stats = priceStatsModel.computePriceStatisticsFromBars(bars, 2)
  // Peak 120 on 2025-03-01 -> Trough 90 on 2025-06-01 => (90 - 120) / 120 * 100 = -25.00%
  assert.equal(stats.maxDrawdown.maxDrawdownPct, '-25.00')
  assert.equal(stats.maxDrawdown.peakDate, '2025-03-01')
  assert.equal(stats.maxDrawdown.troughDate, '2025-06-01')
  // Latest close 112 vs prev close 110 => +1.82%, amplitude (115 - 105) / 110 * 100 = 9.09%
  assert.equal(stats.todayChange, '2.00')
  assert.equal(stats.todayChangePct, '1.82')
  assert.equal(stats.todayAmplitudePct, '9.09')
  // Since listing: (112 - 100) / 100 = 12.00%
  assert.equal(stats.returnSinceListing, '12.00')
  assert.equal(stats.allTimeHigh, '120.00')
  assert.equal(stats.allTimeLow, '90.00')
})
