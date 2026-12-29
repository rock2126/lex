const test = require('node:test')
const assert = require('node:assert/strict')
const Module = require('node:module')
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node' } })
const { summarizeDeals } = require('../src/services/api/tradeAnalysis/history')
const { computeHistoryMetrics } = require('../src/pages/admin/tradeAnalysis/model')
const { filterStructuredLogs, parseStructuredLog } = require('../src/pages/admin/logs/StructuredAuditLog/model')
const { collectCsvRows } = require('../src/utils/filteredCsv')
let request
const original = Module._load
Module._load = function (name, ...args) {
  if (name === '@/utils/request') return { request: (...values) => request(...values) }
  if (name === '@/utils/filteredCsv') return require('../src/utils/filteredCsv')
  return original.call(this, name, ...args)
}
const { getOpenPositionsSnapshot, getTradeStatisticsTrend } = require('../src/services/api/tradeAnalysis')
Module._load = original

test('open positions ignore historical range, preserve group, and include all pages', async () => {
  const seen = []
  request = async (_, { params }) => {
    seen.push(params)
    const records = Array.from({ length: params.current === 1 ? 200 : 1 }, (_, i) => ({
      id: params.current + '-' + i,
      status: 'BAG',
      groupCode: 'Demo',
      buySell: 'SELL'
    }))
    return { success: true, data: { total: '201', records } }
  }
  const result = await getOpenPositionsSnapshot({ startTime: '2026-12-01', endTime: '2026-12-28', accountGroupId: '123' })
  assert.equal(result.data.total, 201)
  assert.equal(result.data.records[0].accountGroupCode, 'Demo')
  assert.deepEqual(
    seen,
    [1, 2].map((current) => ({ status: 'BAG', accountGroupId: '123', current, size: 200 }))
  )
  request = async () => ({ success: true, data: { total: 1, records: [{ id: '1', status: 'FINISH' }] } })
  await assert.rejects(getOpenPositionsSnapshot())
})

test('mixed outcomes aggregate by trading account, not customer or aggregate profit sign', () => {
  const deal = {
    symbol: 'EURUSD',
    groupCode: 'G',
    tradeAccountId: '9007199254740993',
    createTime: '2026-12-28 09:00:00',
    tradingVolume: '0.1',
    handlingFees: '-0.1'
  }
  const result = summarizeDeals([
    { ...deal, id: 'a', profit: '30' },
    { ...deal, id: 'b', profit: '-10' },
    { ...deal, id: 'c', profit: '0', tradeAccountId: '9007199254740994' }
  ])
  const m = computeHistoryMetrics(result.trends, result.ranks)
  assert.equal(m.totalTrades, 3)
  assert.equal(m.winRatePct, '50.00')
  assert.equal(m.payoffRatio, '3.00')
  assert.equal(m.netPnl, '19.70')
  assert.equal(result.ranks.length, 2)
  assert.equal(result.ranks[0].accountId, deal.tradeAccountId)
  assert.equal(result.symbols[0].profit, '20')
  assert.equal(result.symbols[0].tradingVolume, '0.3')
})
test('structured audit matches second-page entity and exports the same filtered set', async () => {
  const rows = await collectCsvRows(async ({ current }) => ({
    success: true,
    data: { total: 2, current, records: [{ id: String(current), title: 'edit', createBy: current === 2 ? 'qa-special' : 'other' }] }
  }))
  const filtered = filterStructuredLogs(
    rows.map((r, i) => parseStructuredLog(r, 'admin', i)),
    { keyword: 'qa-special' }
  )
  assert.deepEqual(
    filtered.map((x) => x.id),
    ['2']
  )
})

test('daily statistics keep the first calendar day and subtract net withdrawals', async () => {
  request = async (_, { params }) => {
    assert.equal(params.startTime, '2026-12-28')
    assert.equal(params.endTime, '2026-12-28')
    return {
      success: true,
      data: { records: [{ showDateStr: '2026-12-28', totalAmount: '100.12', totalWithdraw: '20.11', netValue: '50.00' }] }
    }
  }
  const { data } = await getTradeStatisticsTrend({ startTime: '2026-12-28 00:00:00', endTime: '2026-12-28 23:59:59' })
  assert.equal(data[0].date, '2026-12-28')
  assert.equal(data[0].netDeposit, '80.01')
  assert.equal(data[0].netEquity, '50.00')
})
