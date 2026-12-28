const assert = require('node:assert/strict')
const test = require('node:test')
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node' } })

const orderModel = require('../src/pages/admin/order/model.ts')
const quoteModel = require('../src/pages/admin/quoteSource/model.ts')
const corpModel = require('../src/pages/admin/corporateAction/model.ts')

test('order CSV preserves long IDs and neutralizes formula cells', () => {
  const csv = orderModel.buildDisplayedColumnsCsv(
    [{ id: '1234567890123456789', note: ' =1+2' }],
    [{ title: 'ID', accessor: (item) => item.id }, { title: 'Note', accessor: (item) => item.note }]
  )
  assert.equal(csv, "ID,Note\n'1234567890123456789,' =1+2")
})

// =========================================================================
// WS-6: Order Model Tests
// =========================================================================

test('calculateTotalPnl sums pnl + commission + swap with exact big.js precision', () => {
  assert.equal(orderModel.calculateTotalPnl('0.1', '0.2', '0.3', 2), '0.60')
  assert.equal(orderModel.calculateTotalPnl('125.45', '-3.20', '-1.25', 2), '121.00')
  assert.equal(orderModel.calculateTotalPnl('-10.005', '-0.50', '0.005', 2), '-10.50')
  assert.equal(orderModel.calculateTotalPnl(null, undefined, '', 2), '0.00')
})

test('calculateOrderPnl computes FX sell PnL as (open - close) * contractSize * lots', () => {
  // FX Sell: opened at 1.10500, closed lower at 1.10000 -> profit = +0.00500 * 100000 * 1 = +500.00
  const sellProfit = orderModel.calculateOrderPnl({
    calculationType: 'FOREX',
    side: 'SELL',
    openPrice: '1.10500',
    closePrice: '1.10000',
    lots: '1',
    contractSize: '100000',
    profitDecimals: 2
  })
  assert.equal(sellProfit, '500.00')

  // FX Sell loss when closePrice > openPrice
  const sellLoss = orderModel.calculateOrderPnl({
    calculationType: 'FOREX',
    side: 'SELL',
    openPrice: '1.10000',
    closePrice: '1.10250',
    lots: '2',
    contractSize: '100000',
    conversionRate: '0.8',
    conversionMode: 'multiply',
    profitDecimals: 2
  })
  assert.equal(sellLoss, '-400.00')

  // FX Buy: (close - open) * contractSize * lots
  const buyProfit = orderModel.calculateOrderPnl({
    calculationType: 'FOREX',
    side: 'BUY',
    openPrice: '1.10000',
    closePrice: '1.10300',
    lots: '1',
    contractSize: '100000',
    profitDecimals: 2
  })
  assert.equal(buyProfit, '300.00')
})

test('buildOrderFieldDiffs produces field diffs, audit lines, and enforces V2.1.0 Deal/Order constraints', () => {
  const before = {
    orderType: 'buy',
    openPrice: '1900.50',
    volume: '1.00',
    stopLoss: '1890.00',
    takeProfit: '1920.00',
    commission: '-3.00',
    swap: '-1.50',
    remark: 'init',
    marginRate: '1.00000000',
    profitRate: '0.00000000'
  }
  const after = {
    orderType: 'buy',
    openPrice: '1900.5', // numerically equal to 1900.50 -> must not produce diff
    volume: '1.50',
    stopLoss: '1885.00',
    takeProfit: '1920.00',
    commission: '-4.50',
    swap: '-1.50',
    remark: 'adjusted',
    marginRate: '1.25', // forbidden on deal
    profitRate: '1.10' // forbidden on IN deal
  }

  const dealRes = orderModel.buildOrderFieldDiffs(before, after, {
    entityId: '998877',
    entityKind: 'deal',
    dealDirection: 'IN',
    operationRemark: 'ticket #42'
  })

  assert.equal(dealRes.changed, true)
  assert.deepEqual(
    dealRes.diffs.map((d) => d.field),
    ['volume', 'stopLoss', 'remark', 'commission']
  )
  assert.equal(dealRes.validationErrors.length, 2)
  assert.match(dealRes.auditLines[0], /^#998877, field: volume, previous value: 1\.00, new value: 1\.50, operation remarks: ticket #42$/)

  // Invalid orderType on Deal (limit orders only allowed on Order)
  const invalidDealType = orderModel.buildOrderFieldDiffs(
    { orderType: 'buy' },
    { orderType: 'buylimit' },
    { entityId: '100', entityKind: 'deal', dealDirection: 'OUT' }
  )
  assert.equal(invalidDealType.changed, false)
  assert.equal(invalidDealType.validationErrors.length, 1)

  // Valid buylimit on Order
  const validOrderType = orderModel.buildOrderFieldDiffs(
    { orderType: 'buy' },
    { orderType: 'buylimit' },
    { entityId: '101', entityKind: 'order' }
  )
  assert.equal(validOrderType.changed, true)
  assert.equal(validOrderType.validationErrors.length, 0)
  assert.equal(validOrderType.diffs[0].newValue, 'buylimit')
})

test('pending order formatting, Started/Placed/Partial guards, slippage, custom null sort, ms timestamp, 17 trade reasons', () => {
  assert.equal(orderModel.formatPendingVolume('0', '2.5', 2), '2.50')
  assert.equal(orderModel.formatPendingVolume('0.5', '2.5', 2), '0.50 / 2.50')

  assert.equal(orderModel.getPendingOrderGuards('STARTED', 'LIMIT_BUY_ORDER').canCancel, false)
  assert.equal(orderModel.getPendingOrderGuards('PARTIAL_FILLED', 'LIMIT_BUY_ORDER').canModify, false)
  assert.equal(orderModel.getPendingOrderGuards('PLACED', 'MARKET_ORDER').canCancel, false)
  assert.equal(orderModel.getPendingOrderGuards('ENTRUST', 'LIMIT_BUY_ORDER').canModify, true)
  assert.equal(orderModel.getPendingOrderGuards('ENTRUST', 'LIMIT_BUY_ORDER').canCancel, true)

  // Slippage: buy lower fill = positive; sell higher fill = positive
  assert.equal(orderModel.calculateSlippagePoints('BUY', '1900.25', '1900.22', 2), '+3')
  assert.equal(orderModel.calculateSlippagePoints('SELL', '1900.25', '1900.28', 2), '+3')
  assert.equal(orderModel.calculateSlippagePoints('BUY', '1900.25', '1900.30', 2), '-5')

  // Custom null sort: null at end for descend, at start for ascend
  const rows = [
    { id: '1', sl: null, createTime: '2026-01-01 00:00:01' },
    { id: '2', sl: '100', createTime: '2026-01-01 00:00:02' },
    { id: '3', sl: '200', createTime: '2026-01-01 00:00:03' }
  ]
  const asc = [...rows].sort((a, b) => orderModel.compareWithNullPosition(a, b, (r) => r.sl, 'ascend', true))
  const desc = [...rows].sort((a, b) => orderModel.compareWithNullPosition(a, b, (r) => r.sl, 'descend', true))
  assert.deepEqual(
    asc.map((r) => r.id),
    ['1', '2', '3']
  )
  assert.deepEqual(
    desc.map((r) => r.id),
    ['3', '2', '1']
  )

  assert.match(orderModel.formatMsTimestamp('2026-07-08 12:34:56.789'), /2026-07-08 12:34:56\.789/)
  assert.equal(orderModel.TRADE_REASONS.length, 17)
  assert.equal(orderModel.resolveTradeReasonLabel('FORCE_CLOSE_OFFLINE', true), '强制平仓 - 品种下架')
})

// =========================================================================
// WS-7: Tick & K-line Proofread Rules + Default Range + Wipe Guard
// =========================================================================

test('verifyWipeCode enforces exact case-sensitive XASD29SA guard', () => {
  assert.equal(quoteModel.WIPE_VERIFY_CODE, 'XASD29SA')
  assert.equal(quoteModel.verifyWipeCode('XASD29SA'), true)
  assert.equal(quoteModel.verifyWipeCode('xasd29sa'), false)
  assert.equal(quoteModel.verifyWipeCode(' XASD29SA '), false)
  assert.equal(quoteModel.verifyWipeCode(''), false)
  assert.equal(quoteModel.verifyWipeCode(null), false)
  assert.equal(quoteModel.verifyWipeCode('WRONG123'), false)
})

test('getDefaultQuoteRange returns today 00:00:00 ~ 23:59:59 (V2.1.0)', () => {
  const fixed = new Date(2026, 6, 8, 15, 22, 10)
  const range = quoteModel.getDefaultQuoteRange(fixed)
  assert.equal(range.startDateStr, '2026-07-08 00:00:00')
  assert.equal(range.endDateStr, '2026-07-08 23:59:59')
  assert.equal(range.endTime - range.startTime, 24 * 60 * 60 * 1000 - 1)
})

test('proofreadTicks validates all 6 Tick proofread rules and skips rule 6 in edit mode', () => {
  const ticks = [
    { symbol: 'EURUSD', timestamp: 1000, bid: '1.1000', ask: '1.1005', last: '1.1002', volume: '10', turnover: '100' },
    // Rule 1: timestamp < prev (900 < 1000)
    { symbol: 'EURUSD', timestamp: 900, bid: '1.1000', ask: '1.1005', last: '1.1002', volume: '10', turnover: '100' },
    // Rule 2: negative price
    { symbol: 'EURUSD', timestamp: 1100, bid: '-1.1000', ask: '1.1005', last: '1.1002', volume: '10', turnover: '100' },
    // Rule 3: zero price
    { symbol: 'EURUSD', timestamp: 1200, bid: '0', ask: '1.1005', last: '1.1002', volume: '10', turnover: '100' },
    // Rule 4: negative volume
    { symbol: 'EURUSD', timestamp: 1300, bid: '1.1000', ask: '1.1005', last: '1.1002', volume: '-5', turnover: '100' },
    // Rule 5: negative spread (ask < bid)
    { symbol: 'EURUSD', timestamp: 1400, bid: '1.1010', ask: '1.1005', last: '1.1008', volume: '5', turnover: '100' },
    // Rule 6: gap > 10% (from 1.1008 to 1.5000 is ~36.26%)
    { symbol: 'EURUSD', timestamp: 1500, bid: '1.4995', ask: '1.5005', last: '1.5000', volume: '5', turnover: '100' }
  ]

  const scanIssues = quoteModel.proofreadTicks(ticks, { allowNegativePrice: false, gapThresholdPercent: 10, mode: 'scan' })
  const ruleCodes = new Set(scanIssues.map((i) => i.ruleCode))
  assert.deepEqual([...ruleCodes].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6])

  const editIssues = quoteModel.proofreadTicks(ticks, { allowNegativePrice: false, gapThresholdPercent: 10, mode: 'edit' })
  assert.equal(editIssues.some((i) => i.ruleCode === 6), false)
})

test('tick archive preserves duplicate millisecond rows and decimal precision through CSV and edit requests', () => {
  const rows = [
    '61000,10,11,FEED,EUR.raw,60005,NORMAL',
    '61000,10.110000000000000001,12,FEED,EUR.raw,60005,NORMAL,11,3,33,1'
  ].map(quoteModel.decodeTickRow)
  assert.deepEqual(rows.map((row) => row.id), ['0', '1'])
  assert.deepEqual([rows[0].last, rows[0].volume, rows[0].turnover, rows[0].direction], ['10', '0', '0', 2])
  assert.throws(() => quoteModel.decodeTickRow('61000,10,11', 0))
  const csv = quoteModel.exportTicksCsv(rows.map((row) => ({ ...row, symbol: 'EURUSD', source: row.quoteSourceCode })))
  const result = quoteModel.parseTicksCsv(csv, new Set(['EURUSD']))
  assert.equal(result.skipped, 0)
  assert.equal(result.records.length, 2)
  assert.deepEqual(quoteModel.toTickInput(result.records[1], 0), {
    timestamp: '61000',
    bid: '10.110000000000000001',
    ask: '12',
    last: '11',
    volume: '3',
    turnover: '33',
    direction: '1'
  })
})

test('invalid Tick CSV fields are rejected instead of substituting last price or neutral direction', () => {
  const csv = [
    'timestamp,symbol,bid,ask,direction,last',
    '61000,EURUSD,invalid,11,1,11',
    '61000,EURUSD,10,11,3,11',
    '61000,OTHER,10,11,1,11',
    ',EURUSD,10,11,1,11',
    '61000,EURUSD,,,1,0.000000000000000001'
  ].join('\n')
  const result = quoteModel.parseTicksCsv(csv, new Set(['EURUSD']))
  assert.equal(result.skipped, 4)
  assert.equal(result.records.length, 1)
  const tick = result.records[0]
  assert.equal(quoteModel.toTickInput(tick, 0).ask, '0.000000000000000001')
  assert.equal(quoteModel.toTickInput(tick, 3600000), null)
  assert.equal(quoteModel.toTickInput({ ...tick, timestamp: 3600000 }, 0), null)
  assert.equal(quoteModel.toTickInput({ ...tick, bid: '3', ask: '2' }, 0), null)
  assert.equal(quoteModel.toTickInput({ ...tick, volume: '-1' }, 0), null)
})

test('proofreadKlines validates all 6 K-line proofread rules, cascade timeframes, and CSV upsert', () => {
  const klines = [
    { symbol: 'EURUSD', klineTime: 1000, open: '1.1000', high: '1.1050', low: '1.0950', close: '1.1020', tickVolume: '5', volume: '10', turnover: '100' },
    // Rule 1: klineTime <= prev (1000 <= 1000)
    { symbol: 'EURUSD', klineTime: 1000, open: '1.1020', high: '1.1060', low: '1.1010', close: '1.1040', tickVolume: '5', volume: '10', turnover: '100' },
    // Rule 2: high < open
    { symbol: 'EURUSD', klineTime: 2000, open: '1.1040', high: '1.1010', low: '1.1000', close: '1.1020', tickVolume: '5', volume: '10', turnover: '100' },
    // Rule 3: negative close
    { symbol: 'EURUSD', klineTime: 3000, open: '1.1020', high: '1.1050', low: '-0.5000', close: '-0.1000', tickVolume: '5', volume: '10', turnover: '100' },
    // Rule 4: zero open
    { symbol: 'EURUSD', klineTime: 4000, open: '0', high: '1.1050', low: '0', close: '1.1020', tickVolume: '5', volume: '10', turnover: '100' },
    // Rule 5: negative tickVolume
    { symbol: 'EURUSD', klineTime: 5000, open: '1.1020', high: '1.1050', low: '1.1000', close: '1.1030', tickVolume: '-1', volume: '10', turnover: '100' },
    // Rule 6: gap > 10% between prev close (1.1030) and curr open (1.4000)
    { symbol: 'EURUSD', klineTime: 6000, open: '1.4000', high: '1.4100', low: '1.3900', close: '1.4050', tickVolume: '5', volume: '10', turnover: '100' }
  ]

  const scanIssues = quoteModel.proofreadKlines(klines, { allowNegativePrice: false, gapThresholdPercent: 10, mode: 'scan' })
  const ruleCodes = new Set(scanIssues.map((i) => i.ruleCode))
  assert.deepEqual([...ruleCodes].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6])

  const editIssues = quoteModel.proofreadKlines(klines, { allowNegativePrice: false, gapThresholdPercent: 10, mode: 'edit' })
  assert.equal(editIssues.some((i) => i.ruleCode === 6), false)

  // S1 / M1 cascade recalc targets
  assert.deepEqual(quoteModel.getCascadeTimeframes('1sec'), ['s5', 's15', 's30'])
  assert.equal(quoteModel.getCascadeTimeframes('1min').includes('5min'), true)
  assert.deepEqual(quoteModel.getCascadeTimeframes('5min'), [])

  // CSV Upsert
  const upsertRes = quoteModel.upsertKlinesFromCsv(
    [{ symbol: 'EURUSD', klineTime: 1000, open: '1.10', high: '1.12', low: '1.09', close: '1.11' }],
    [
      'symbol,timestamp,open,high,low,close',
      'EURUSD,1000,1.10,1.15,1.09,1.14', // updates existing
      'EURUSD,2000,1.14,1.16,1.13,1.15', // inserts new
      'EURUSD,3000,abc,1.16,1.13,1.15' // invalid number -> skipped
    ].join('\n'),
    'EURUSD'
  )
  assert.equal(upsertRes.updated, 1)
  assert.equal(upsertRes.inserted, 1)
  assert.equal(upsertRes.skipped, 1)
  assert.equal(upsertRes.merged[0].close, '1.14')
})

// =========================================================================
// WS-7: Corporate Actions (9 Proofread Rules + Split/Reverse-Split + CSV)
// =========================================================================

test('proofreadCorporateActions validates all 9 rules with separate split/dividend scans and 360-day future check', () => {
  const refDate = '2026-07-08'
  const records = [
    // Rule 1: two split records sharing exDividendDate
    { symbol: 'AAPL', eventType: 'STOCK_SPLIT', exDividendDate: '2026-08-01', recordDate: '2026-08-02', splitRatio: '4/1' },
    { symbol: 'AAPL', eventType: 'REVERSE_SPLIT', exDividendDate: '2026-08-01', recordDate: '2026-08-03', splitRatio: '1/2' },
    // Rule 2: two cash dividend records sharing paymentDate
    { symbol: 'MSFT', eventType: 'CASH_DIVIDEND', exDividendDate: '2026-08-10', recordDate: '2026-08-11', paymentDate: '2026-08-20', dividendAmount: '0.75', dividendCurrency: 'USD' },
    { symbol: 'MSFT', eventType: 'CASH_DIVIDEND', exDividendDate: '2026-08-12', recordDate: '2026-08-13', paymentDate: '2026-08-20', dividendAmount: '0.80', dividendCurrency: 'USD' },
    // Rule 3: negative dividendAmount
    { symbol: 'GOOG', eventType: 'CASH_DIVIDEND', exDividendDate: '2026-08-15', paymentDate: '2026-08-25', dividendAmount: '-0.50', dividendCurrency: 'USD' },
    // Rule 4 & 5: cash dividend missing dividendAmount, paymentDate, and dividendCurrency
    { symbol: 'AMZN', eventType: 'CASH_DIVIDEND', exDividendDate: '2026-08-16', dividendAmount: '0' },
    // Rule 6: split missing splitRatio
    { symbol: 'NVDA', eventType: 'STOCK_SPLIT', exDividendDate: '2026-08-17', splitRatio: '' },
    // Rule 7: combined DIVIDEND_AND_SPLIT missing splitRatio
    { symbol: 'META', eventType: 'DIVIDEND_AND_SPLIT', exDividendDate: '2026-08-18', paymentDate: '2026-08-28', dividendAmount: '0.50', dividendCurrency: 'USD', splitRatio: '0' },
    // Rule 8: missing exDividendDate
    { symbol: 'TSLA', eventType: 'STOCK_SPLIT', exDividendDate: '', splitRatio: '3/1' },
    // Rule 9: date > 360 days after 2026-07-08 (2027-08-01 is > 360 days away)
    { symbol: 'NFLX', eventType: 'STOCK_SPLIT', exDividendDate: '2027-08-01', splitRatio: '2/1' }
  ]

  const scanIssues = corpModel.proofreadCorporateActions(records, { mode: 'scan', referenceDate: refDate })
  const ruleCodes = new Set(scanIssues.map((i) => i.ruleCode))
  assert.deepEqual([...ruleCodes].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9])

  // Rule 9 is skipped in edit mode
  const editIssues = corpModel.proofreadCorporateActions(records, { mode: 'edit', referenceDate: refDate })
  assert.equal(editIssues.some((i) => i.ruleCode === 9), false)

  // Split ratio formatting & CSV round-trip
  assert.equal(corpModel.formatSplitRatioLabel('4/1', 'STOCK_SPLIT', true), '1 拆 4')
  assert.equal(corpModel.formatSplitRatioLabel('1/4', 'REVERSE_SPLIT', true), '4 合 1')

  const csv = corpModel.exportCorporateActionsCsv([
    { symbol: 'AAPL', eventType: 'CASH_DIVIDEND', exDividendDate: '2026-08-10', dividendAmount: '0.25', dividendCurrency: 'USD', paymentDate: '2026-08-15' },
    { symbol: 'TSLA', eventType: 'REVERSE_SPLIT', exDividendDate: '2026-09-01', splitRatio: '1/5' }
  ])
  assert.match(csv, /^symbol,type,ex-dividend date,record date,dividend,currency,payment date,split,source,update time,update from/)
  const parsed = corpModel.parseCorporateActionsCsv(csv)
  assert.equal(parsed.records.length, 2)
  assert.equal(parsed.records[0].eventType, 'CASH_DIVIDEND')
  assert.equal(parsed.records[1].eventType, 'REVERSE_SPLIT')
  assert.equal(parsed.records[1].splitRatio, '1/5')
})
