const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

function loadTs(relPath, customResolve) {
  const absPath = path.resolve(relPath)
  const exports = {}
  const js = ts.transpileModule(fs.readFileSync(absPath, 'utf8'), {
    fileName: absPath,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    }
  }).outputText
  const resolve = (name) => {
    if (customResolve) {
      const resolved = customResolve(name)
      if (resolved !== undefined) return resolved
    }
    if (name === '@/utils/wildcard') {
      return wildcard
    }
    if (name.startsWith('./')) {
      const dir = path.dirname(absPath)
      for (const ext of ['.tsx', '.ts', '.js']) {
        const candidate = path.join(dir, `${name}${ext}`)
        if (fs.existsSync(candidate)) {
          return loadTs(candidate, customResolve)
        }
      }
    }
    return require(name)
  }
  new Function('require', 'exports', js)(resolve, exports)
  return exports
}

const wildcard = loadTs('src/utils/wildcard.ts')

const SAMPLE_TREE = [
  {
    key: 'forex',
    label: 'Forex',
    path: 'Forex',
    children: [
      { key: 'eurusd', label: 'EURUSD', path: 'Forex/EURUSD', isLeaf: true },
      { key: 'audusd', label: 'AUDUSD', path: 'Forex/AUDUSD', isLeaf: true },
      { key: 'usdjpy', label: 'USDJPY', path: 'Forex/USDJPY', isLeaf: true }
    ]
  },
  {
    key: 'metals',
    label: 'Metals',
    path: 'Metals',
    children: [
      { key: 'xauusd', label: 'XAUUSD', path: 'Metals/XAUUSD', isLeaf: true },
      { key: 'xpt!usd', label: 'XPT!USD', path: 'Metals/XPT!USD', isLeaf: true }
    ]
  },
  {
    key: 'real',
    label: 'Real',
    path: 'Real',
    children: [
      {
        key: 'real-asia',
        label: 'Asia',
        path: 'Real/Asia',
        children: [
          { key: 'bee-std', label: 'BEE_STD', path: 'Real/Asia/BEE_STD', isLeaf: true },
          { key: 'bee-pro', label: 'BEE_PRO_1', path: 'Real/Asia/BEE_PRO_1', isLeaf: true },
          { key: 'bee-pro-mu', label: 'BEE_PRO_MU_USD', path: 'Real/Asia/BEE_PRO_MU_USD', isLeaf: true }
        ]
      },
      {
        key: 'real-empty-sub',
        label: 'EmptySub',
        path: 'Real/EmptySub',
        children: []
      }
    ]
  },
  {
    key: 'empty-root',
    label: 'EmptyCategory',
    path: 'EmptyCategory',
    children: []
  }
]

// ============================================================================
// 1. Wildcard matching & LEX syntax rules
// ============================================================================

test('wildcard * and /* match both root-level and nested items, while */ excludes root-level items', () => {
  const candidates = ['EURUSD', 'Forex/EURUSD', 'Real/Asia/BEE_STD', 'Demo/VIP']

  assert.deepEqual(wildcard.evaluateWildcardExpression(candidates, '*', (s) => s).matched, candidates)
  assert.deepEqual(wildcard.evaluateWildcardExpression(candidates, '/*', (s) => s).matched, candidates)
  assert.deepEqual(wildcard.evaluateWildcardExpression(candidates, '*/', (s) => s).matched, [
    'Forex/EURUSD',
    'Real/Asia/BEE_STD',
    'Demo/VIP'
  ])
  assert.deepEqual(wildcard.evaluateWildcardExpression(candidates, '*/*', (s) => s).matched, [
    'Forex/EURUSD',
    'Real/Asia/BEE_STD',
    'Demo/VIP'
  ])
  assert.deepEqual(wildcard.evaluateWildcardExpression(candidates, 'Real/', (s) => s).matched, ['Real/Asia/BEE_STD'])
  assert.deepEqual(wildcard.evaluateWildcardExpression(candidates, 'Real/*', (s) => s).matched, ['Real/Asia/BEE_STD'])
})

test('sequential evaluation supports add -> exclude -> re-add and comma/newline splitting with trimmed spaces', () => {
  const candidates = ['REAL/BEE_STD', 'REAL/BEE_PRO_1', 'REAL/BEE_PRO_2', 'REAL/BEE_PRO_MU_USD', 'DEMO/BEE_STD']

  const commaExpr = '  REAL/BEE* ,  !REAL/BEE_PRO* , REAL/BEE_PRO_MU_USD  '
  const lineExpr = 'REAL/BEE*\n!REAL/BEE_PRO*\nREAL/BEE_PRO_MU_USD'

  const resComma = wildcard.evaluateWildcardExpression(candidates, commaExpr, (s) => s)
  const resLines = wildcard.evaluateWildcardExpression(candidates, lineExpr, (s) => s)

  assert.deepEqual(resComma.matched, ['REAL/BEE_STD', 'REAL/BEE_PRO_MU_USD'])
  assert.deepEqual(resLines.matched, ['REAL/BEE_STD', 'REAL/BEE_PRO_MU_USD'])
  assert.deepEqual(resComma.excluded, ['REAL/BEE_PRO_1', 'REAL/BEE_PRO_2', 'DEMO/BEE_STD'])
  assert.equal(resComma.errors.length, 0)
})

test('standalone !A means *, !A and ! in middle/end is treated as literal character', () => {
  const candidates = ['Forex/EURUSD', 'Metals/XPT!USD', 'Metals/XPTUSD!', 'REAL/BEE!U12D', 'Demo/Test']

  // Standalone negation starts from full universe (*)
  assert.deepEqual(wildcard.evaluateWildcardExpression(candidates, '!Demo/*', (s) => s).matched, [
    'Forex/EURUSD',
    'Metals/XPT!USD',
    'Metals/XPTUSD!',
    'REAL/BEE!U12D'
  ])

  // LEX allows `*, !Demo/*`
  assert.deepEqual(wildcard.evaluateWildcardExpression(candidates, '*, !Demo/*', (s) => s).matched, [
    'Forex/EURUSD',
    'Metals/XPT!USD',
    'Metals/XPTUSD!',
    'REAL/BEE!U12D'
  ])

  // Literal `!` in middle or end does NOT negate
  assert.equal(wildcard.matchWildcardExpression('Metals/XPT!USD', 'Metals/XPT!USD'), true)
  assert.equal(wildcard.matchWildcardExpression('Metals/XPTUSD!', 'Metals/XPTUSD!'), true)
  assert.equal(wildcard.matchWildcardExpression('REAL/BEE!U12D', 'REAL/BEE!U*D'), true)
  assert.equal(wildcard.matchWildcardExpression('REAL/BEE_U12D', 'REAL/BEE!U*D'), false)
})

test('double negation !! and empty ! produce validation errors', () => {
  const parsedDouble = wildcard.parseWildcardExpression('!!REAL/BEE*')
  assert.equal(parsedDouble.errors.length, 1)
  assert.equal(parsedDouble.errors[0].code, 'DOUBLE_NEGATION')
  assert.equal(parsedDouble.rules.length, 0)

  const parsedEmpty = wildcard.parseWildcardExpression('REAL/*, !')
  assert.equal(parsedEmpty.errors.length, 1)
  assert.equal(parsedEmpty.errors[0].code, 'EMPTY_NEGATION')
  assert.equal(parsedEmpty.rules.length, 1)
})

test('splitWildcardPath splits directory and name on the last slash', () => {
  assert.deepEqual(wildcard.splitWildcardPath('Real/Asia/BEE_STD'), {
    directory: 'Real/Asia',
    name: 'BEE_STD',
    segments: ['Real', 'Asia', 'BEE_STD']
  })
  assert.deepEqual(wildcard.splitWildcardPath('EURUSD'), {
    directory: '',
    name: 'EURUSD',
    segments: ['EURUSD']
  })
})

// ============================================================================
// 2. Folder collapse, empty-folder pruning, sorting & multi-select boundaries
// ============================================================================

test('pruneEmptyFolders removes empty directories and sortWildcardTree preserves directory order while sorting leaves', () => {
  const pruned = wildcard.pruneEmptyFolders(SAMPLE_TREE)
  assert.deepEqual(
    pruned.map((n) => n.label),
    ['Forex', 'Metals', 'Real']
  )
  // Nested empty subfolder Real/EmptySub is pruned too
  assert.deepEqual(
    pruned[2].children.map((n) => n.label),
    ['Asia']
  )

  const sorted = wildcard.sortWildcardTree(pruned)
  // Directory order unchanged: Forex, Metals, Real
  assert.deepEqual(
    sorted.map((n) => n.label),
    ['Forex', 'Metals', 'Real']
  )
  // Leaves inside Forex sorted alphabetically: AUDUSD, EURUSD, USDJPY
  assert.deepEqual(
    sorted[0].children.map((n) => n.label),
    ['AUDUSD', 'EURUSD', 'USDJPY']
  )
  assert.equal(wildcard.countLeafDescendants(sorted[0]), 3)
  assert.equal(wildcard.countLeafDescendants(sorted[2]), 3)
})

test('collapseSelectedPaths collapses full folders to 目录/*, nested trees bottom-up, and all leaves to *', () => {
  // Partial selection stays as leaf paths
  assert.deepEqual(wildcard.collapseSelectedPaths(SAMPLE_TREE, ['Forex/EURUSD', 'Metals/XAUUSD']), ['Forex/EURUSD', 'Metals/XAUUSD'])

  // Selecting all leaves in Forex collapses to Forex/*
  assert.deepEqual(wildcard.collapseSelectedPaths(SAMPLE_TREE, ['Forex/EURUSD', 'Forex/AUDUSD', 'Forex/USDJPY']), ['Forex/*'])

  // Selecting all leaves in Real/Asia (the only non-empty child of Real) collapses all the way up to Real/*
  assert.deepEqual(wildcard.collapseSelectedPaths(SAMPLE_TREE, ['Real/Asia/BEE_STD', 'Real/Asia/BEE_PRO_1', 'Real/Asia/BEE_PRO_MU_USD']), [
    'Real/*'
  ])

  // Selecting every leaf in the entire tree collapses to *
  const allLeaves = wildcard.flattenLeafNodes(wildcard.pruneEmptyFolders(SAMPLE_TREE)).map((n) => n.path)
  assert.deepEqual(wildcard.collapseSelectedPaths(SAMPLE_TREE, allLeaves), ['*'])
})

test('invertSelectedLeafPaths and removeExactLeafFromTokens follow multi-select boundary rules', () => {
  const inverted = wildcard.invertSelectedLeafPaths(SAMPLE_TREE, [
    'Forex/EURUSD',
    'Forex/AUDUSD',
    'Forex/USDJPY',
    'Metals/XAUUSD',
    'Metals/XPT!USD'
  ])
  assert.deepEqual(inverted, ['Real/Asia/BEE_STD', 'Real/Asia/BEE_PRO_1', 'Real/Asia/BEE_PRO_MU_USD'])

  // Unchecking A/A1 removes duplicate exact A/A1 entries, while keeping manually entered A/*
  const tokens = ['A/*', 'A/A1', 'a/a1', 'B/B1', '!C/*']
  assert.deepEqual(wildcard.removeExactLeafFromTokens(tokens, 'A/A1'), ['A/*', 'B/B1', '!C/*'])
})

// ============================================================================
// 3. 512-char limit & Global Field Validators
// ============================================================================

test('512-char limit validator accepts 512 chars and rejects 513 chars', () => {
  const exact512 = 'A'.repeat(512)
  const over513 = 'A'.repeat(513)

  assert.equal(wildcard.WILDCARD_MAX_LENGTH, 512)
  assert.deepEqual(wildcard.validateWildcardLength(exact512), {
    valid: true,
    length: 512,
    maxLength: 512,
    exceededBy: 0
  })

  const overRes = wildcard.validateWildcardLength(over513)
  assert.equal(overRes.valid, false)
  assert.equal(overRes.exceededBy, 1)

  const parsedOver = wildcard.parseWildcardExpression(over513)
  assert.equal(
    parsedOver.errors.some((e) => e.code === 'MAX_LENGTH_EXCEEDED'),
    true
  )
})

test('global field validators enforce password, symbol code, category, volume, and price rules', () => {
  // Password: 8-64, no spaces, English special chars allowed
  assert.equal(wildcard.validatePassword('Abc123!@#').valid, true)
  assert.equal(wildcard.validatePassword('short1!').valid, false)
  assert.equal(wildcard.validatePassword('Abc 12345').valid, false)
  assert.equal(wildcard.validatePassword('Abc12345！').valid, false) // Chinese exclamation rejected

  // Symbol code: leading ! rejected, inner ! allowed, forbidden chars rejected
  assert.equal(wildcard.validateSymbolCode('!ABC').valid, false)
  assert.equal(wildcard.validateSymbolCode('A!BC').valid, true)
  assert.equal(wildcard.validateSymbolCode('EUR/USD').valid, false)
  assert.equal(wildcard.validateSymbolCode('EUR*USD').valid, false)

  // Symbol category: !/\?,* rejected
  assert.equal(wildcard.validateSymbolCategoryName('Forex Major').valid, true)
  assert.equal(wildcard.validateSymbolCategoryName('Forex/Major').valid, false)
  assert.equal(wildcard.validateSymbolCategoryName('Forex!').valid, false)

  // Trade volume: max 8 decimals, max 999999999
  assert.equal(wildcard.validateTradeVolume('0.12345678').valid, true)
  assert.equal(wildcard.validateTradeVolume('0.123456789').valid, false)
  assert.equal(wildcard.validateTradeVolume('999999999').valid, true)
  assert.equal(wildcard.validateTradeVolume('999999999.01').valid, false)

  // Trade price: max 16 decimals
  assert.equal(wildcard.validateTradePrice('1.1234567890123456').valid, true)
  assert.equal(wildcard.validateTradePrice('1.12345678901234567').valid, false)

  // Verification code & phone
  assert.equal(wildcard.validateFieldLimit('verificationCode', '123456').valid, true)
  assert.equal(wildcard.validateFieldLimit('verificationCode', '12345').valid, false)
  assert.equal(wildcard.validateFieldLimit('phoneAreaCode', '+86').valid, true)
  assert.equal(wildcard.validateFieldLimit('phoneNumber', '13800138000').valid, true)
})

// ============================================================================
// 4. 134 Standard Currencies + 6 Cent Currencies
// ============================================================================

test('currency tables contain exactly 134 unique standard currencies and 6 cent currencies with precise big.js conversions', () => {
  assert.equal(wildcard.STANDARD_CURRENCIES.length, 134)
  assert.equal(new Set(wildcard.STANDARD_CURRENCIES).size, 134)

  assert.deepEqual(wildcard.CENT_CURRENCY_CODES, ['USC', 'EUC', 'GBC', 'CHC', 'AUC', 'CAC'])
  assert.equal(wildcard.ALL_CURRENCIES.length, 140)

  assert.equal(wildcard.isCentCurrency('USC'), true)
  assert.equal(wildcard.isCentCurrency('usc'), true)
  assert.equal(wildcard.isCentCurrency('USD'), false)

  assert.equal(wildcard.getMainCurrency('USC'), 'USD')
  assert.equal(wildcard.getMainCurrency('EUC'), 'EUR')
  assert.equal(wildcard.getMainCurrency('GBC'), 'GBP')
  assert.equal(wildcard.getMainCurrency('CHC'), 'CHF')
  assert.equal(wildcard.getMainCurrency('AUC'), 'AUD')
  assert.equal(wildcard.getMainCurrency('CAC'), 'CAD')
  assert.equal(wildcard.getMainCurrency('JPY'), 'JPY')

  // Large string precision preserved via big.js
  assert.equal(wildcard.convertCentToMain('900719925474099300', 'USC'), '9007199254740993')
  assert.equal(wildcard.convertMainToCent('12.34', 'EUC'), '1234')
  // 500 EUC -> 5 EUR * 1.10 = 5.50 USD
  assert.equal(wildcard.convertCurrencyToUsd('500', 'EUC', '1.10', 2), '5.50')
})

// ============================================================================
// 5. PnL Calculation (including FX Sell Sign (open - close))
// ============================================================================

test('PnL helpers use (close - open) for BUY and (open - close) for SELL across FOREX, CFD, FUTURES, BOND', () => {
  // FOREX BUY: (1.1050 - 1.1000) * 100000 * 1 = +500
  const fxBuy = wildcard.calculatePnl(
    {
      calculationType: 'FOREX',
      side: 'BUY',
      openPrice: '1.1000',
      closePrice: '1.1050',
      lots: '1',
      contractSize: '100000'
    },
    { decimals: 2 }
  )
  assert.equal(fxBuy.basePnl, '500')
  assert.equal(fxBuy.depositPnl, '500.00')

  // FOREX SELL: (open - close) * contractSize * lots -> open 1.1050, close 1.1000 => PROFIT +500
  const fxSellProfit = wildcard.calculatePnl(
    {
      calculationType: 'FOREX',
      side: 'SELL',
      openPrice: '1.1050',
      closePrice: '1.1000',
      lots: '1',
      contractSize: '100000'
    },
    { decimals: 2 }
  )
  assert.equal(fxSellProfit.basePnl, '500')
  assert.equal(fxSellProfit.depositPnl, '500.00')

  // FOREX SELL loss: open 1.1000, close 1.1050 => LOSS -500
  const fxSellLoss = wildcard.calculatePnl(
    {
      calculationType: 'FOREX',
      side: 'SELL',
      openPrice: '1.1000',
      closePrice: '1.1050',
      lots: '1',
      contractSize: '100000'
    },
    { decimals: 2 }
  )
  assert.equal(fxSellLoss.basePnl, '-500')
  assert.equal(fxSellLoss.depositPnl, '-500.00')

  // FOREX USD/JPY sell converted to USD via deposit/quote bid (150.00):
  // (151.50 - 150.00) * 100000 * 1 = 150000 JPY / 150 = 1000.00 USD
  const usdjpySell = wildcard.calculatePnl(
    {
      calculationType: 'FOREX',
      side: 'SELL',
      openPrice: '151.50',
      closePrice: '150.00',
      lots: '1',
      contractSize: '100000'
    },
    {
      depositToQuoteRate: { bid: '150.00', ask: '150.05' },
      decimals: 2
    }
  )
  assert.equal(usdjpySell.basePnl, '150000')
  assert.equal(usdjpySell.depositPnl, '1000.00')

  // CFD SELL with USD transit & cent deposit currency (USC)
  const cfdSell = wildcard.calculatePnl(
    {
      calculationType: 'CFD',
      side: 'SELL',
      openPrice: '200',
      closePrice: '190',
      lots: '2',
      contractSize: '10'
    },
    {
      usdTransit: { quoteToUsdRate: '1.1', usdToDepositRate: '1' },
      depositCurrency: 'USC',
      mainRateIsForMainCurrency: true,
      decimals: 2
    }
  )
  // (200 - 190) * 10 * 2 = 200 -> * 1.1 = 220 USD -> * 100 = 22000.00 USC
  assert.equal(cfdSell.basePnl, '200')
  assert.equal(cfdSell.depositPnl, '22000.00')

  // FUTURES BUY: (5050 - 5000) * 2 * 12.5 / 0.25 = 5000
  const futuresBuy = wildcard.calculatePnl(
    {
      calculationType: 'FUTURES',
      side: 'BUY',
      openPrice: '5000',
      closePrice: '5050',
      lots: '2',
      tickValue: '12.5',
      tickSize: '0.25'
    },
    { decimals: 2 }
  )
  assert.equal(futuresBuy.depositPnl, '5000.00')

  // BOND: (102 - 100)/100 * 1000 * 1 * 1 + 5 * 1 * 1 = 25.00
  const bondBuy = wildcard.calculatePnl(
    {
      calculationType: 'BOND',
      side: 'BUY',
      openPrice: '100',
      closePrice: '102',
      lots: '1',
      contractSize: '1',
      faceValue: '1000',
      accruedInterest: '5'
    },
    { decimals: 2 }
  )
  assert.equal(bondBuy.depositPnl, '25.00')
})

// ============================================================================
// 6. Withdrawal Cap min(balance, freeMargin) & Credit Out
// ============================================================================

test('withdrawal cap enforces min(balance, freeMargin) floored at 0 with big.js precision', () => {
  assert.equal(wildcard.calculateMaxWithdrawable('1000.50', '600.25'), '600.25')
  assert.equal(wildcard.calculateMaxWithdrawable('500.00', '900.00'), '500')
  assert.equal(wildcard.calculateMaxWithdrawable('-100', '500'), '0')
  assert.equal(wildcard.calculateMaxWithdrawable('500', '-50'), '0')
  assert.equal(wildcard.calculateMaxWithdrawable('9007199254740993.999', '9007199254740993.129', 2), '9007199254740993.12')

  const rejected = wildcard.validateWithdrawalAmount('700', '1000', '600')
  assert.equal(rejected.valid, false)
  assert.equal(rejected.maxWithdrawable, '600')

  const allowed = wildcard.validateWithdrawalAmount('600', '1000', '600')
  assert.equal(allowed.valid, true)

  // Skip margin check flag allows manager override when positive
  const override = wildcard.validateWithdrawalAmount('1500', '1000', '600', { skipMarginCheck: true })
  assert.equal(override.valid, true)

  // Non-positive withdrawal always rejected even with override
  assert.equal(wildcard.validateWithdrawalAmount('-10', '1000', '600', { skipMarginCheck: true }).valid, false)

  // Credit Out validation
  assert.equal(wildcard.validateCreditOutAmount('200', '300').valid, true)
  assert.equal(wildcard.validateCreditOutAmount('350', '300').valid, false)
  assert.equal(wildcard.validateCreditOutAmount('350', '300', { skipCheck: true }).valid, true)
})

// ============================================================================
// 7. React Component SSR Smoke Tests (WildcardCascader & WildcardPreviewModal)
// ============================================================================

test('WildcardCascader renders input, placeholder, and validation error for invalid expressions', () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { WildcardCascader } = loadTs('src/components/Admin/WildcardCascader/WildcardCascader.tsx')

  const okHtml = renderToStaticMarkup(
    React.createElement(WildcardCascader, {
      treeData: SAMPLE_TREE,
      value: 'Forex/*, !Forex/USDJPY',
      multiple: true
    })
  )
  assert.match(okHtml, /Forex\/\*, !Forex\/USDJPY/)
  assert.match(okHtml, /toggle-cascader/)

  const errHtml = renderToStaticMarkup(
    React.createElement(WildcardCascader, {
      treeData: SAMPLE_TREE,
      value: '!!Forex/*'
    })
  )
  assert.match(errHtml, /不支持连续的 !! 排除符/)
})

test('groupMatchedByCategory & WildcardPreviewModal group effective symbols with accurate count', () => {
  const grouped = wildcard.groupMatchedByCategory(SAMPLE_TREE, 'Forex/*, Metals/*, !Metals/XPT!USD')
  assert.equal(grouped.totalMatched, 4)
  assert.deepEqual(
    grouped.groups.map((g) => ({ category: g.category, labels: g.items.map((i) => i.label) })),
    [
      { category: 'Forex', labels: ['AUDUSD', 'EURUSD', 'USDJPY'] },
      { category: 'Metals', labels: ['XAUUSD'] }
    ]
  )

  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { WildcardPreviewModal } = loadTs('src/components/Admin/WildcardCascader/WildcardPreviewModal.tsx', (name) => {
    if (name === 'antd') {
      const antd = require('antd')
      return {
        ...antd,
        Modal: ({ open, title, children }) =>
          open ? React.createElement('div', { 'data-testid': 'wildcard-modal' }, title, children) : null
      }
    }
    return undefined
  })

  const modalHtml = renderToStaticMarkup(
    React.createElement(WildcardPreviewModal, {
      open: true,
      onClose: () => {},
      expression: 'Forex/*, Metals/*, !Metals/XPT!USD',
      treeData: SAMPLE_TREE
    })
  )
  assert.match(modalHtml, /浏览生效品种/)
  assert.match(modalHtml, /生效品种（4）/)
  assert.match(modalHtml, /Forex/)
  assert.match(modalHtml, /title="Forex\/EURUSD"/)
  assert.match(modalHtml, /title="Metals\/XAUUSD"/)
  assert.doesNotMatch(modalHtml, /title="Metals\/XPT!USD"/)
})
