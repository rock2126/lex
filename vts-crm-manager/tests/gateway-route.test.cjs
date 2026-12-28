const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const moduleCache = new Map()

function loadTsModule(relPath) {
  const fullPath = path.resolve(__dirname, '..', relPath)
  if (moduleCache.has(fullPath)) {
    return moduleCache.get(fullPath)
  }
  const source = fs.readFileSync(fullPath, 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    }
  })

  const mod = { exports: {} }
  const customRequire = (specifier) => {
    if (specifier.startsWith('@/')) {
      const candidate = path.resolve(__dirname, '..', 'src', specifier.slice(2))
      if (fs.existsSync(`${candidate}.ts`)) {
        return loadTsModule(path.relative(path.resolve(__dirname, '..'), `${candidate}.ts`))
      }
      if (fs.existsSync(path.join(candidate, 'index.ts'))) {
        return loadTsModule(path.relative(path.resolve(__dirname, '..'), path.join(candidate, 'index.ts')))
      }
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const baseDir = path.dirname(fullPath)
      const resolved = path.resolve(baseDir, specifier)
      if (fs.existsSync(`${resolved}.ts`)) {
        return loadTsModule(path.relative(path.resolve(__dirname, '..'), `${resolved}.ts`))
      }
    }
    return require(specifier)
  }

  moduleCache.set(fullPath, mod.exports)
  const fn = new Function('exports', 'require', 'module', outputText)
  fn(mod.exports, customRequire, mod)
  moduleCache.set(fullPath, mod.exports)
  return mod.exports
}

const gatewayModel = loadTsModule('src/pages/admin/system/gateway/model.ts')
const routingModel = loadTsModule('src/pages/admin/system/routing/model.ts')
const automationModel = loadTsModule('src/pages/admin/system/automation/model.ts')

// ============================================================
// 1. Gateway Model — V2.1.0 Hidden Types, V1.0.0 Order Type Fallback
// ============================================================
test('gateway: hides Split/Dividend/Swap in create dropdown and sync on Trade-only gateways', () => {
  assert.deepEqual(gatewayModel.VISIBLE_CREATE_GATEWAY_TYPES, ['TRADE', 'QUOTE', 'TRADE_QUOTE'])
  assert.equal(gatewayModel.isCreateGatewayTypeVisible('TRADE_QUOTE'), true)
  assert.equal(gatewayModel.isCreateGatewayTypeVisible('SPLIT'), false)
  assert.equal(gatewayModel.isCreateGatewayTypeVisible('DIVIDEND'), false)
  assert.equal(gatewayModel.isCreateGatewayTypeVisible('SWAP'), false)

  assert.equal(gatewayModel.supportsSymbolSyncActions('TRADE'), false)
  assert.equal(gatewayModel.supportsSymbolSyncActions('QUOTE'), true)
  assert.equal(gatewayModel.supportsSymbolSyncActions('TRADE_QUOTE'), true)
})

test('gateway: V1.0.0 order type resolution degrades Limit/Stop to Market or rejects', () => {
  assert.deepEqual(gatewayModel.resolveGatewayOrderType('LIMIT', ['MARKET', 'LIMIT']), {
    allowed: true,
    effectiveOrderType: 'LIMIT'
  })
  assert.deepEqual(gatewayModel.resolveGatewayOrderType('LIMIT', ['MARKET']), {
    allowed: true,
    effectiveOrderType: 'MARKET'
  })
  assert.deepEqual(gatewayModel.resolveGatewayOrderType('STOP', ['MARKET']), {
    allowed: true,
    effectiveOrderType: 'MARKET'
  })
  assert.deepEqual(gatewayModel.resolveGatewayOrderType('STOP', ['LIMIT']), {
    allowed: false,
    rejectReason: '不支持的订单类型'
  })
})

// ============================================================
// 2. Gateway Position Data — big.js Lots / Count / USD Aggregation
// ============================================================
test('gateway position: aggregates filled orders with big.js precision across lots, counts, and USD formulas', () => {
  const orders = [
    // XAUUSD CFD: 5.00 buy @ 4145.26, contractSize 100, rate 1 -> +2072630.00
    {
      id: '1',
      gatewayCode: 'OZ1',
      gatewayName: 'OneZero 01',
      symbol: 'XAUUSD',
      side: 'BUY',
      orderType: 'buy',
      status: 'FILLED',
      lots: '3.00',
      price: '4145.20',
      digits: 2,
      calcMode: 'CFD',
      contractSize: '100',
      usdRate: '1',
      tradeTime: '2026-08-01 10:00:00'
    },
    {
      id: '2',
      gatewayCode: 'OZ1',
      gatewayName: 'OneZero 01',
      symbol: 'XAUUSD',
      side: 'BUY',
      orderType: 'buy',
      status: 'FILLED',
      lots: '2.00',
      price: '4145.35',
      digits: 2,
      calcMode: 'CFD',
      contractSize: '100',
      usdRate: '1',
      tradeTime: '2026-08-01 10:01:00'
    },
    {
      id: '3',
      gatewayCode: 'OZ1',
      gatewayName: 'OneZero 01',
      symbol: 'XAUUSD',
      side: 'SELL',
      orderType: 'sell',
      status: 'FILLED',
      lots: '2.00',
      price: '4145.20',
      digits: 2,
      calcMode: 'CFD',
      contractSize: '100',
      usdRate: '1',
      tradeTime: '2026-08-01 10:02:00'
    },
    // EURUSD FOREX: 0.50 buy, 1.00 sell, contractSize 100000, rate 1.10
    {
      id: '4',
      gatewayCode: 'OZ1',
      gatewayName: 'OneZero 01',
      symbol: 'EURUSD',
      side: 'BUY',
      orderType: 'buy',
      status: 'FILLED',
      lots: '0.50',
      price: '1.10000',
      digits: 5,
      calcMode: 'FOREX',
      contractSize: '100000',
      usdRate: '1.10',
      tradeTime: '2026-08-01 10:03:00'
    },
    {
      id: '5',
      gatewayCode: 'OZ1',
      gatewayName: 'OneZero 01',
      symbol: 'EURUSD',
      side: 'SELL',
      orderType: 'sell',
      status: 'FILLED',
      lots: '1.00',
      price: '1.10020',
      digits: 5,
      calcMode: 'FOREX',
      contractSize: '100000',
      usdRate: '1.10',
      tradeTime: '2026-08-01 10:04:00'
    },
    // ES FUTURES: 2 buy @ 5000, tickPrice 12.5, tickSize 0.25, rate 1 -> 2 * 5000 * 50 = 500000.00
    {
      id: '6',
      gatewayCode: 'OZ1',
      gatewayName: 'OneZero 01',
      symbol: 'ES_FUT',
      side: 'BUY',
      orderType: 'buy',
      status: 'FILLED',
      lots: '2.00',
      price: '5000.00',
      digits: 2,
      calcMode: 'FUTURES',
      contractSize: '1',
      tickPrice: '12.5',
      tickSize: '0.25',
      usdRate: '1',
      tradeTime: '2026-08-01 10:05:00'
    }
  ]

  const result = gatewayModel.aggregateFilledPositions(orders)
  assert.equal(result.rows.length, 3)

  const xau = result.rows.find((r) => r.symbol === 'XAUUSD')
  assert.equal(xau.buyLots, '5.00')
  assert.equal(xau.buyAvgPrice, '4145.26')
  assert.equal(xau.sellLots, '-2.00')
  assert.equal(xau.sellAvgPrice, '4145.20')
  assert.equal(xau.totalLots, '7.00')
  assert.equal(xau.netLots, '3.00')
  assert.equal(xau.buyCount, 2)
  assert.equal(xau.sellCount, 1)
  assert.equal(xau.totalCount, 3)
  assert.equal(xau.buyUsd, '2072630.00')
  assert.equal(xau.sellUsd, '-829040.00')
  assert.equal(xau.netUsd, '1243590.00')
  assert.equal(xau.totalUsd, '2901670.00')

  const eur = result.rows.find((r) => r.symbol === 'EURUSD')
  assert.equal(eur.buyUsd, '55000.00')
  assert.equal(eur.sellUsd, '-110000.00')
  assert.equal(eur.netUsd, '-55000.00')
  assert.equal(eur.totalUsd, '165000.00')

  const fut = result.rows.find((r) => r.symbol === 'ES_FUT')
  assert.equal(fut.buyUsd, '500000.00')

  // Grand totals check (big.js exact sums)
  assert.equal(result.totals.buyLots, '7.50')
  assert.equal(result.totals.sellLots, '-3.00')
  assert.equal(result.totals.totalLots, '10.50')
  assert.equal(result.totals.netLots, '4.50')
  assert.equal(result.totals.totalCount, 6)
  assert.equal(result.totals.buyUsd, '2627630.00')
  assert.equal(result.totals.sellUsd, '-939040.00')
  assert.equal(result.totals.netUsd, '1688590.00')
  assert.equal(result.totals.totalUsd, '3566670.00')
})

test('gateway position: aggregates unfilled pending & market orders across 6 order types', () => {
  const unfilled = [
    {
      id: 'u1',
      gatewayCode: 'OZ1',
      gatewayName: 'OneZero 01',
      symbol: 'XAUUSD',
      side: 'BUY',
      orderType: 'buylimit',
      status: 'UNFILLED',
      lots: '1.50',
      price: '4000.00',
      digits: 2,
      calcMode: 'CFD',
      contractSize: '10',
      usdRate: '1',
      tradeTime: '2026-08-01 11:00:00'
    },
    {
      id: 'u2',
      gatewayCode: 'OZ1',
      gatewayName: 'OneZero 01',
      symbol: 'XAUUSD',
      side: 'SELL',
      orderType: 'sellstop',
      status: 'UNFILLED',
      lots: '0.50',
      price: '3900.00',
      digits: 2,
      calcMode: 'CFD',
      contractSize: '10',
      usdRate: '1',
      tradeTime: '2026-08-01 11:01:00'
    }
  ]

  const agg = gatewayModel.aggregateUnfilledPositions(unfilled)
  assert.equal(agg.rows.length, 1)
  assert.equal(agg.rows[0].buylimitLots, '1.50')
  assert.equal(agg.rows[0].buylimitCount, 1)
  assert.equal(agg.rows[0].buylimitUsd, '60000.00')
  assert.equal(agg.rows[0].sellstopLots, '0.50')
  assert.equal(agg.rows[0].sellstopUsd, '19500.00')
  assert.equal(agg.totals.buylimitUsd, '60000.00')
  assert.equal(agg.totals.sellstopUsd, '19500.00')
})

// ============================================================
// 3. Gateway History — Timeout & Reject-Rate Alert Evaluation
// ============================================================
test('gateway history: evaluates timeout alerts and reject-rate breaches by minutes or request count', () => {
  const nowMs = Date.parse('2026-08-01T12:00:00Z')
  const records = [
    {
      id: 'h1',
      gatewayId: 'gw1',
      gatewayName: 'OZ1',
      requestTime: '2026-08-01T11:59:00Z',
      accountId: '1001',
      orderId: 'ORD-1',
      status: 'timeout',
      symbol: 'XAUUSD',
      execType: 'Market',
      orderType: 'buy',
      volume: '1.00',
      customerPrice: '2400.00',
      brokerPrice: '2400.00',
      fillMode: 'Market',
      executionPolicy: 'IOC',
      tradeReason: 'Client',
      filledVolume: '0',
      canceledVolume: '0',
      avgFillPrice: '0'
    },
    {
      id: 'h2',
      gatewayId: 'gw1',
      gatewayName: 'OZ1',
      requestTime: '2026-08-01T11:58:00Z',
      accountId: '1001',
      orderId: 'ORD-2',
      status: 'rejected',
      symbol: 'EURUSD',
      execType: 'Market',
      orderType: 'buy',
      volume: '1.00',
      customerPrice: '1.10000',
      brokerPrice: '1.10000',
      fillMode: 'Market',
      executionPolicy: 'IOC',
      tradeReason: 'Client',
      filledVolume: '0',
      canceledVolume: '0',
      avgFillPrice: '0'
    },
    {
      id: 'h3',
      gatewayId: 'gw1',
      gatewayName: 'OZ1',
      requestTime: '2026-08-01T11:57:00Z',
      accountId: '1001',
      orderId: 'ORD-3',
      status: 'filled',
      symbol: 'EURUSD',
      execType: 'Market',
      orderType: 'buy',
      volume: '1.00',
      customerPrice: '1.10000',
      brokerPrice: '1.10000',
      fillMode: 'Market',
      executionPolicy: 'IOC',
      tradeReason: 'Client',
      filledVolume: '1.00',
      canceledVolume: '0',
      avgFillPrice: '1.10000'
    },
    // Outside 5-minute window: should not dilute EURUSD 5-minute rate
    {
      id: 'h4',
      gatewayId: 'gw1',
      gatewayName: 'OZ1',
      requestTime: '2026-08-01T11:40:00Z',
      accountId: '1001',
      orderId: 'ORD-4',
      status: 'filled',
      symbol: 'EURUSD',
      execType: 'Market',
      orderType: 'buy',
      volume: '1.00',
      customerPrice: '1.10000',
      brokerPrice: '1.10000',
      fillMode: 'Market',
      executionPolicy: 'IOC',
      tradeReason: 'Client',
      filledVolume: '1.00',
      canceledVolume: '0',
      avgFillPrice: '1.10000'
    }
  ]

  const minuteEval = gatewayModel.evaluateGatewayHistoryAlerts(
    records,
    {
      monitorTimeout: true,
      monitorRejectRate: true,
      windowType: 'MINUTES',
      windowSize: 5,
      minSuccessRatePercent: '90'
    },
    nowMs
  )
  assert.equal(minuteEval.hasTimeoutAlert, true)
  assert.equal(minuteEval.timeoutCount, 1)
  assert.deepEqual(minuteEval.timeoutOrderIds, ['ORD-1'])
  assert.equal(minuteEval.hasRejectRateAlert, true)
  assert.equal(minuteEval.breachedSymbols.length, 1)
  assert.equal(minuteEval.breachedSymbols[0].symbol, 'EURUSD')
  assert.equal(minuteEval.breachedSymbols[0].successRatePercent, '50.00')

  // Request-count window of 3 includes h2 (rejected), h3 (filled), h4 (filled) -> 66.67% < 90%
  const reqEval = gatewayModel.evaluateGatewayHistoryAlerts(
    records,
    {
      monitorTimeout: false,
      monitorRejectRate: true,
      windowType: 'REQUESTS',
      windowSize: 3,
      minSuccessRatePercent: '90'
    },
    nowMs
  )
  assert.equal(reqEval.hasTimeoutAlert, false)
  assert.equal(reqEval.breachedSymbols[0].successRatePercent, '66.67')
})

// ============================================================
// 4. Routing Engine — 32-Rule Cap, Condition Groups, Instant Deviation
// ============================================================
test('routing: enforces 32-rule cap on create while allowing edit at 32', () => {
  assert.equal(routingModel.MAX_ROUTING_RULES, 32)
  assert.equal(routingModel.checkRoutingRuleCap(31, false).allowed, true)
  assert.equal(routingModel.checkRoutingRuleCap(31, false).remaining, 1)
  assert.equal(routingModel.checkRoutingRuleCap(32, false).allowed, false)
  assert.equal(routingModel.checkRoutingRuleCap(32, true).allowed, true)

  const invalid = routingModel.validateRoutingRule(
    {
      name: 'Overflow Rule',
      conditions: [],
      actionType: 'INTERNAL_B_BOOK',
      delayMs: 0,
      dealerPriority: 10,
      preprocessing: {
        ...routingModel.DEFAULT_PREPROCESSING,
        enabled: true,
        fillMode: 'INSTANT',
        instantMaxTimeDeviationSec: 7
      }
    },
    32,
    false
  )
  assert.equal(invalid.valid, false)
  assert.ok(invalid.errors.some((e) => e.includes('32')))
})

test('routing: matches multi-group conditions (wildcard, cent currency, volume, time window) in priority order', () => {
  const rules = [
    {
      id: 'r2',
      name: 'Fallback B-Book',
      enabled: true,
      priority: 2,
      conditions: [],
      actionType: 'INTERNAL_B_BOOK',
      dealerPriority: 5,
      delayMs: 0,
      priceMode: 'MARKET_PRICE',
      preprocessing: routingModel.DEFAULT_PREPROCESSING
    },
    {
      id: 'r1',
      name: 'VIP Gold Cent A-Book',
      enabled: true,
      priority: 1,
      conditions: [
        { id: 'c1', group: 'ACCOUNT', field: 'accountGroup', operator: 'MATCH', value: 'Real/*, !Real/FREE_QUOTE' },
        { id: 'c2', group: 'ACCOUNT', field: 'depositCurrency', operator: 'IN', value: 'USD,USC' },
        { id: 'c3', group: 'SYMBOL', field: 'symbol', operator: 'MATCH', value: 'Metals/XAU*' },
        { id: 'c4', group: 'ORDER', field: 'volume', operator: 'GTE', value: '1.50' },
        { id: 'c5', group: 'TIME', field: 'serverTime', operator: 'BETWEEN', value: '08:00', valueMax: '22:00' },
        { id: 'c6', group: 'RISK', field: 'marginLevel', operator: 'GT', value: '120' }
      ],
      actionType: 'GATEWAY',
      targetGatewayId: 'gw_oz',
      targetGatewayName: 'OneZero Bridge 01',
      dealerPriority: 50,
      delayMs: 100,
      priceMode: 'BEST_LP',
      preprocessing: {
        ...routingModel.DEFAULT_PREPROCESSING,
        enabled: true,
        fillMode: 'INSTANT',
        instantMaxTimeDeviationSec: 7,
        instantMaxPositiveSlippagePoints: '15',
        instantMaxNegativeSlippagePoints: '5'
      }
    }
  ]

  const hitCtx = {
    accountGroup: 'Real/VIP',
    accountId: '88001',
    depositCurrency: 'USC',
    leverage: '200',
    symbol: 'Metals/XAUUSD',
    orderType: 'buy',
    volume: '2.00',
    tradeReason: 'Client',
    spreadPoints: '12',
    serverTime: '14:30',
    marginLevel: '250.5',
    accountExposureUsd: '50000'
  }
  const hit = routingModel.evaluateRoutingRules(rules, hitCtx)
  assert.equal(hit.matched, true)
  assert.equal(hit.rule.id, 'r1')

  // Outside time window -> falls through to r2
  const missTime = routingModel.evaluateRoutingRules(rules, { ...hitCtx, serverTime: '23:15' })
  assert.equal(missTime.matched, true)
  assert.equal(missTime.rule.id, 'r2')
})

// ============================================================
// 5. Automation Engine — Nested AND/OR Evaluator & Action Validation
// ============================================================
test('automation: evaluates nested AND/OR condition tree with big.js and wildcard matching', () => {
  // Root AND:
  //   1) accountGroup wildcard "Real/*, !Real/FREE_QUOTE"
  //   2) OR:
  //        a) balance >= 50000
  //        b) AND:
  //             i) depositCurrency IN "USD,USC"
  //             ii) equity >= 10000.50
  const tree = {
    id: 'root',
    kind: 'GROUP',
    combinator: 'AND',
    children: [
      { id: 'l1', kind: 'LEAF', field: 'accountGroup', operator: 'WILDCARD', value: 'Real/*, !Real/FREE_QUOTE' },
      {
        id: 'g_or',
        kind: 'GROUP',
        combinator: 'OR',
        children: [
          { id: 'l2', kind: 'LEAF', field: 'balance', operator: 'GTE', value: '50000' },
          {
            id: 'g_and',
            kind: 'GROUP',
            combinator: 'AND',
            children: [
              { id: 'l3', kind: 'LEAF', field: 'depositCurrency', operator: 'IN', value: 'USD,USC' },
              { id: 'l4', kind: 'LEAF', field: 'equity', operator: 'GTE', value: '10000.50' }
            ]
          }
        ]
      }
    ]
  }

  assert.equal(automationModel.getConditionTreeDepth(tree), 4)

  const baseCtx = {
    accountGroup: 'Real/Standard',
    depositCurrency: 'USC',
    balance: '8000.00',
    equity: '10000.50',
    freeMargin: '5000',
    marginLevel: '300',
    leverage: '100',
    accountStatus: 'ENABLE',
    openPositionCount: '2',
    inactiveDays: '0',
    country: 'SG',
    tags: '活跃,VIP'
  }

  // Matches via inner AND branch
  assert.equal(automationModel.evaluateAutomationConditionTree(tree, baseCtx), true)

  // Equity slightly below threshold -> fails inner AND & balance < 50000 -> false
  assert.equal(automationModel.evaluateAutomationConditionTree(tree, { ...baseCtx, equity: '10000.49' }), false)

  // High balance passes OR even with non-USD currency
  assert.equal(
    automationModel.evaluateAutomationConditionTree(tree, {
      ...baseCtx,
      depositCurrency: 'EUR',
      balance: '50000.00',
      equity: '1000.00'
    }),
    true
  )

  // Excluded accountGroup fails root AND
  assert.equal(
    automationModel.evaluateAutomationConditionTree(tree, { ...baseCtx, accountGroup: 'Real/FREE_QUOTE' }),
    false
  )
})

test('automation: validates balance amounts, webhook URLs, and nesting depth', () => {
  const okRule = {
    name: 'VIP Auto Upgrade',
    conditionTree: automationModel.createDefaultConditionTree(),
    actions: [
      { id: 'a1', type: 'BALANCE', operation: 'CREDIT_IN', amount: '250.50', currency: 'USD', comment: 'VIP bonus' },
      {
        id: 'a2',
        type: 'WEBHOOK',
        method: 'POST',
        url: 'https://hooks.vts.example.com/auto',
        timeoutMs: 3000,
        retryCount: 1,
        headers: [],
        payloadTemplate: '{}'
      }
    ],
    cooldownSec: 60
  }
  assert.equal(automationModel.validateAutomationRule(okRule).valid, true)

  const badWebhook = automationModel.validateAutomationRule({
    ...okRule,
    actions: [{ ...okRule.actions[1], url: 'ftp://invalid.example.com/hook' }]
  })
  assert.equal(badWebhook.valid, false)

  const badBalance = automationModel.validateAutomationRule({
    ...okRule,
    actions: [{ ...okRule.actions[0], amount: '-10' }]
  })
  assert.equal(badBalance.valid, false)
})
