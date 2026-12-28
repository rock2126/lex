const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function loadTsModule(relPath) {
  const exportsObj = {}
  const js = ts.transpileModule(fs.readFileSync(relPath, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true
    }
  }).outputText
  new Function('exports', 'require', js)(exportsObj, require)
  return exportsObj
}

const symbolRules = loadTsModule('src/pages/admin/symbol/rules.ts')
const groupRules = loadTsModule('src/pages/admin/accountGroup/rules.ts')

// ---------------------------------------------------------------------------
// 1. Multi-Config Precedence: Bottom-Most Non-Default Wins (Conflict #2)
// ---------------------------------------------------------------------------
test('account-group symbol precedence: bottom-most non-default rule wins per field', () => {
  const symbolDefault = {
    spreadMode: 'float',
    spreadAdjust: '0',
    tradeLicense: 'ENABLE',
    limitStopLevel: 10
  }
  const rules = [
    { id: 'r1', pattern: '*', isDefault: false, config: { spreadAdjust: '2', limitStopLevel: 15 } },
    { id: 'r2', pattern: 'Forex/*', isDefault: false, config: { spreadAdjust: '5', tradeLicense: 'ONLY_BUY' } },
    // Default rule below r2 must NOT overwrite r2's explicit overrides
    { id: 'r3', pattern: 'Forex/EURUSD', isDefault: true },
    // Later non-default rule overrides spreadAdjust while keeping r2's tradeLicense & r1's limitStopLevel
    { id: 'r4', pattern: 'Forex/EUR*', isDefault: false, config: { spreadAdjust: '-3' } },
    // Non-matching exclusion rule ignored
    { id: 'r5', pattern: 'Forex/*, !Forex/EURUSD', isDefault: false, config: { spreadAdjust: '99' } }
  ]

  const resolved = groupRules.resolveAccountGroupSymbolConfig(symbolDefault, rules, 'Forex/EURUSD')
  assert.equal(resolved.effective.spreadAdjust, '-3')
  assert.equal(resolved.effective.tradeLicense, 'ONLY_BUY')
  assert.equal(resolved.effective.limitStopLevel, 15)
  assert.equal(resolved.winningRuleByField.spreadAdjust, 'r4')
  assert.equal(resolved.winningRuleByField.tradeLicense, 'r2')
  assert.equal(resolved.winningRuleByField.limitStopLevel, 'r1')
  assert.deepEqual(resolved.matchedRuleIds, ['r1', 'r2', 'r3', 'r4'])
})

// ---------------------------------------------------------------------------
// 2. Commission Multi-Config: Sum All Matching with big.js (Conflict #1)
// ---------------------------------------------------------------------------
test('commission multi-config sums all matching rules with exact big.js precision', () => {
  const rules = [
    {
      id: 'c1',
      name: 'Global Base',
      symbolPattern: '*',
      calcType: 'FIXED_AMOUNT',
      payTiming: 'BOTH',
      feeValue: '1.1',
      minFee: '0'
    },
    {
      id: 'c2',
      name: 'Forex Extra',
      symbolPattern: 'Forex/*',
      calcType: 'FIXED_AMOUNT',
      payTiming: 'OPEN',
      feeValue: '2.2',
      minFee: '5' // 2.2 * 1.5 = 3.3 -> clamped up to minFee 5
    },
    {
      id: 'c3',
      name: 'Notional Fee',
      symbolPattern: 'Forex/EURUSD',
      calcType: 'NOTIONAL_PCT',
      payTiming: 'OPEN',
      feeValue: '0.01', // 0.01% of 150000 = 15
      minFee: '0'
    },
    {
      id: 'c4',
      name: 'Close-Only Ignored on OPEN',
      symbolPattern: 'Forex/*',
      calcType: 'FIXED_AMOUNT',
      payTiming: 'CLOSE',
      feeValue: '10',
      minFee: '0'
    },
    {
      id: 'c5',
      name: 'Excluded EURUSD',
      symbolPattern: 'Forex/*, !Forex/EURUSD',
      calcType: 'FIXED_AMOUNT',
      payTiming: 'BOTH',
      feeValue: '99',
      minFee: '0'
    }
  ]

  const res = groupRules.calculateTotalCommission(rules, {
    symbolPath: 'Forex/EURUSD',
    lots: '1.5',
    notionalValue: '150000',
    pointValue: '1',
    stage: 'OPEN'
  })

  // c1 = 1.1 * 1.5 = 1.65, c2 = max(3.3, 5) = 5, c3 = 15 -> sum = 21.65
  assert.equal(res.totalFee, '21.65')
  assert.equal(res.breakdown.length, 3)
  assert.deepEqual(
    res.breakdown.map((b) => [b.ruleId, b.fee]),
    [
      ['c1', '1.65'],
      ['c2', '5'],
      ['c3', '15']
    ]
  )
})

// ---------------------------------------------------------------------------
// 3. Margin-Call >= Stop-Out Guard
// ---------------------------------------------------------------------------
test('margin-call >= stop-out guard validates equal, greater, less, and negative inputs', () => {
  assert.equal(groupRules.validateMarginCallAndStopOut('50', '30').valid, true)
  assert.equal(groupRules.validateMarginCallAndStopOut('30', '30').valid, true)
  assert.equal(groupRules.validateMarginCallAndStopOut('30.0001', '30').valid, true)

  const invalidLess = groupRules.validateMarginCallAndStopOut('29.99', '30')
  assert.equal(invalidLess.valid, false)
  assert.match(invalidLess.error, /大于或等于/)

  const invalidNeg = groupRules.validateMarginCallAndStopOut('-1', '-5')
  assert.equal(invalidNeg.valid, false)
})

// ---------------------------------------------------------------------------
// 4. 6 Cent Currencies + 134 Standard Currencies (140 total)
// ---------------------------------------------------------------------------
test('currency catalog contains all 6 cent currencies + 134 standard currencies and converts via big.js', () => {
  assert.equal(groupRules.CENT_CURRENCIES.length, 6)
  assert.equal(groupRules.STANDARD_CURRENCY_CODES.length, 134)
  assert.equal(groupRules.ALL_CURRENCIES.length, 140)

  for (const code of ['USC', 'EUC', 'GBC', 'CHC', 'AUC', 'CAC']) {
    assert.equal(groupRules.isCentCurrency(code), true)
    assert.ok(groupRules.getCurrencyMeta(code))
  }
  assert.equal(groupRules.isCentCurrency('USD'), false)

  const conv = groupRules.convertCentToMainAmount('12345.67', 'USC')
  assert.deepEqual(conv, { mainAmount: '123.4567', mainCurrency: 'USD' })

  const std = groupRules.convertCentToMainAmount('99.50', 'EUR')
  assert.deepEqual(std, { mainAmount: '99.5', mainCurrency: 'EUR' })
})

// ---------------------------------------------------------------------------
// 5. Batch-Edit Diff Extraction (Red Diff-Only Highlight)
// ---------------------------------------------------------------------------
test('batch-edit diff extraction ignores unchanged, reverted, and disabled fields', () => {
  const baseline = {
    symbol: 'EURUSD',
    alias: 'Euro',
    isin: 'US0001',
    symbolDecimal: 5,
    limitStopLevel: 10,
    freezeLevel: 20,
    remark: 'init'
  }
  const edited = {
    symbol: 'GBPUSD', // disabled -> must be stripped
    alias: 'Pound', // disabled -> must be stripped
    isin: 'US9999', // disabled -> must be stripped
    symbolDecimal: 5, // unchanged (or reverted back to 5) -> must be excluded
    limitStopLevel: 15, // changed -> included
    freezeLevel: 20, // unchanged
    remark: 'updated' // changed -> included
  }

  const diff = symbolRules.extractBatchEditDiff(baseline, edited, symbolRules.SYMBOL_BATCH_DISABLED_FIELDS)
  assert.deepEqual(diff.changedKeys.sort(), ['limitStopLevel', 'remark'])
  assert.deepEqual(diff.patch, { limitStopLevel: 15, remark: 'updated' })

  // Reverting all fields produces empty diff
  const emptyDiff = symbolRules.extractBatchEditDiff(baseline, { ...baseline }, symbolRules.SYMBOL_BATCH_DISABLED_FIELDS)
  assert.deepEqual(emptyDiff.changedKeys, [])
  assert.deepEqual(emptyDiff.patch, {})
})

// ---------------------------------------------------------------------------
// 6. 7-Level Category Tree Validation + 13 Locales + Open-Position Guard
// ---------------------------------------------------------------------------
test('7-level category tree validation enforces max depth 7, 13 locales EN required, and open-position guards', () => {
  assert.equal(symbolRules.SUPPORTED_13_LOCALES.length, 13)
  assert.equal(symbolRules.MAX_CATEGORY_DEPTH, 7)

  // Build 7-level nested chain: L1 -> L2 -> ... -> L7
  let node = { id: '7', parentId: '6', title: 'L7', openPositionCount: 2, children: [] }
  for (let level = 6; level >= 1; level--) {
    node = { id: String(level), parentId: String(level - 1), title: `L${level}`, children: [node] }
  }
  const tree = [node]

  // Creating under L6 (depth 7) is valid
  assert.equal(symbolRules.validateCategoryCreateDepth(tree, '6').valid, true)
  // Creating under L7 (would be depth 8) is rejected
  const depth8 = symbolRules.validateCategoryCreateDepth(tree, '7')
  assert.equal(depth8.valid, false)
  assert.match(depth8.error, /7级/)

  // EN required check
  const missingEn = symbolRules.validateCategoryLocaleNames({
    localeNames: { 'zh-CN': '外汇' },
    siblings: []
  })
  assert.equal(missingEn.valid, false)

  // Invalid characters rejected
  const badChar = symbolRules.validateCategoryLocaleNames({
    localeNames: { 'en-US': 'Forex*Bad' },
    siblings: []
  })
  assert.equal(badChar.valid, false)

  // Sibling duplicate across locales rejected
  const dup = symbolRules.validateCategoryLocaleNames({
    localeNames: { 'en-US': 'Metals', 'zh-CN': '外汇' },
    siblings: [{ id: 's1', title: 'Forex', localeNames: { 'en-US': 'Forex', 'zh-CN': '外汇' } }]
  })
  assert.equal(dup.valid, false)

  // Open-position guard blocks delete on ancestor L1 (subtree has 2 open positions)
  const delGuard = symbolRules.checkCategoryPositionGuard(node, 'delete')
  assert.equal(delGuard.valid, false)
  assert.match(delGuard.error, /持仓订单/)

  // Disable returns warning rather than hard block
  const disGuard = symbolRules.checkCategoryPositionGuard(node, 'disable')
  assert.equal(disGuard.valid, true)
  assert.match(disGuard.warning, /2 笔持仓/)
})

// ---------------------------------------------------------------------------
// 7. Additional WS-5 Pure Guards (3-tier price, sessions, init time, cap=30, 8-char code, expiry, transfer)
// ---------------------------------------------------------------------------
test('3-tier price filter/adjust, daily init time, multi-session hours, leverage cap=30', () => {
  // L1 < L2 < L3 validation
  assert.equal(symbolRules.validateThreeTierPriceFilter({ l1Points: 100, l2Points: 300, l3Points: 500 }).valid, true)
  assert.equal(symbolRules.validateThreeTierPriceFilter({ l1Points: 300, l2Points: 300, l3Points: 500 }).valid, false)

  // 3-tier price adjustment with big.js
  const priced = symbolRules.computeThreeTierAdjustedPrice({
    bid: '1.10000',
    ask: '1.10010',
    decimals: 5,
    priceOffsetPoints: '5',
    spreadMode: 'fixed',
    fixedSpreadPoints: '20',
    chartMode: 'BID',
    groupSpreadAdjustPoints: '-4'
  })
  assert.equal(priced.tier1Bid, '1.10005')
  assert.equal(priced.tier2Ask, '1.10025')
  assert.equal(priced.finalBid, '1.10005')
  assert.equal(priced.finalAsk, '1.10021')

  // Multi-session hours: trade subset of quote & non-overlapping
  assert.equal(
    symbolRules.validateMultiSessions(
      [
        { start: 540, end: 690 },
        { start: 780, end: 900 }
      ],
      [{ start: 570, end: 690 }]
    ).valid,
    true
  )
  assert.equal(
    symbolRules.validateMultiSessions([{ start: 540, end: 690 }], [{ start: 500, end: 690 }]).valid,
    false
  )

  // Daily init time: all-day -> must be 00:00; partial day -> cannot overlap quote window
  const allDayWeek = Array.from({ length: 7 }, () => [{ start: 0, end: 1440 }])
  assert.equal(symbolRules.validateDailyInitTime('00:00', allDayWeek).valid, true)
  assert.equal(symbolRules.validateDailyInitTime('08:00', allDayWeek).valid, false)

  const partialWeek = [[{ start: 540, end: 690 }, { start: 810, end: 900 }]]
  assert.equal(symbolRules.validateDailyInitTime('08:45', partialWeek).valid, true)
  assert.equal(symbolRules.validateDailyInitTime('10:00', partialWeek).valid, false)

  // Leverage cap = 30
  assert.equal(symbolRules.LEVERAGE_RULE_CAP, 30)
  assert.equal(symbolRules.validateLeverageTierCount(new Array(30).fill({})).valid, true)
  assert.equal(symbolRules.validateLeverageTierCount(new Array(31).fill({})).valid, false)

  // Wildcard & copy symbol naming
  assert.equal(symbolRules.isInvalidSymbolWildcardQuery('***'), true)
  assert.equal(symbolRules.matchSymbolWildcard('EURUSD', 'EUR*').matched, true)
  assert.equal(symbolRules.matchSymbolWildcard('EURUSD', '!EUR*').matched, false)
  assert.equal(
    symbolRules.buildCopiedSymbolCode('EURUSD', '.pro', ['EURUSD.pro', 'EURUSD (1).pro']),
    'EURUSD (2)'
  )
})

test('account group directories show only Demo and Real, including after restoring an old tree', () => {
  const defaults = groupRules.createDefaultGroupDirectories()
  assert.deepEqual(defaults.map((node) => node.name), ['Demo', 'Real'])
  const vip = { id: 'dir-vip', parentId: 'root-real', name: 'VIP', rootType: 'Real', children: [] }
  const restored = groupRules.createDefaultGroupDirectories([
    { id: 'root-contest', rootType: 'Contest', name: 'Contest', isRoot: true },
    { ...defaults[1], children: [vip] },
    { id: 'root-prop', rootType: 'Prop', name: 'Prop', isRoot: true }
  ])
  assert.deepEqual(restored, [defaults[0], { ...defaults[1], children: [vip] }])
})

test('account group imports reject retired roots without converting them to Real', () => {
  for (const rootType of ['Demo', 'Real', 'Contest', 'Prop']) {
    const result = groupRules.parseAccountGroupsJson(JSON.stringify({ groupCode: 'VIP', rootType, currencyUnit: 'USD' }))
    const supported = rootType === 'Demo' || rootType === 'Real'
    assert.equal(result.valid, supported)
    assert.deepEqual(result.records.map((row) => row.rootType), supported ? [rootType] : [])
  }
})

test('expiry across Demo/Real/Contest/Prop, 8-char case-sensitive confirm code, and transfer-group conflicts', () => {
  // Expiry applies to all 4 root types; Contest requires start < end
  for (const rt of ['Demo', 'Real', 'Prop']) {
    assert.equal(
      groupRules.validateAccountGroupExpiry({ rootType: rt, expiryDays: 90, expiryBasis: 'LAST_TRADE' }).valid,
      true
    )
  }
  assert.equal(
    groupRules.validateAccountGroupExpiry({
      rootType: 'Contest',
      contestStartTime: '2026-01-01T00:00:00Z',
      contestEndTime: '2026-02-01T00:00:00Z'
    }).valid,
    true
  )
  assert.equal(
    groupRules.validateAccountGroupExpiry({
      rootType: 'Contest',
      contestStartTime: '2026-02-01T00:00:00Z',
      contestEndTime: '2026-01-01T00:00:00Z'
    }).valid,
    false
  )

  // 8-char random case-sensitive code
  const code = groupRules.generateConfirmCode8()
  assert.equal(code.length, 8)
  assert.equal(groupRules.verifyConfirmCode8(code, code), true)
  assert.equal(groupRules.verifyConfirmCode8('AbCd1234', 'abcd1234'), false)

  // Transfer-group conflict summary: hard block on currency, merged warnings on root/mode/unsupported symbols
  const blocked = groupRules.evaluateTransferGroupConflicts(
    [{ accountId: '1', currencyUnit: 'EUR', rootType: 'Real', orderMode: 'LOCKED_POSITION', openPositionSymbols: [] }],
    { groupId: 'g1', groupCode: 'Real/USD', currencyUnit: 'USD', rootType: 'Real', orderMode: 'LOCKED_POSITION', supportedSymbolPatterns: ['*'] }
  )
  assert.equal(blocked.allowed, false)
  assert.equal(blocked.hardBlocks.length, 1)

  const warnings = groupRules.evaluateTransferGroupConflicts(
    [
      {
        accountId: '2',
        currencyUnit: 'USD',
        rootType: 'Demo',
        orderMode: 'NETTING',
        openPositionSymbols: ['Forex/EURUSD', 'Metals/XAUUSD']
      }
    ],
    {
      groupId: 'g2',
      groupCode: 'Real/FX',
      currencyUnit: 'USD',
      rootType: 'Real',
      orderMode: 'LOCKED_POSITION',
      supportedSymbolPatterns: ['Forex/*']
    }
  )
  assert.equal(warnings.allowed, true)
  assert.equal(warnings.confirmWarnings.length, 3)
  assert.deepEqual(warnings.unsupportedSymbols, ['Metals/XAUUSD'])
})
