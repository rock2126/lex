const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const dayjs = require('dayjs')

function load(path, resolve = require) {
  const exports = {}
  const js = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    fileName: path,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
  }).outputText
  new Function('require', 'exports', js)(resolve, exports)
  return exports
}

const { recent, net, series, breakdown } = load('src/pages/admin/payment/report/customerDepositWithdrawlReport/analysis.ts')

test('ten natural periods start on calendar boundaries including Sundays and January quarters', () => {
  const now = dayjs('2026-01-04')
  const starts = { DAY: '2025-12-26', WEEK: '2025-11-02', MONTH: '2025-04-01', QUARTER: '2023-10-01', YEAR: '2017-01-01' }
  for (const [period, start] of Object.entries(starts)) {
    const query = recent(period, now)
    assert.equal(query.start, start)
    assert.equal(series({ trend: [] }, 'USD', query).dates.length, 10)
  }
})

test('net and average amounts preserve precision with zero-filled gaps and independent currencies', () => {
  const report = {
    trend: [
      { firstDate: '2026-01-04', direction: 'deposit', currency: 'USD', amount: '9007199254740993.00000002', orders: '2', customers: '1' },
      { firstDate: '2026-01-04', direction: 'withdrawal', currency: 'USD', amount: '9007199254740993.00000001', orders: 1, customers: 1 },
      { firstDate: '2026-01-05', direction: 'deposit', currency: 'EUR', amount: '4', orders: 1, customers: 1 }
    ]
  }
  const points = series(report, 'USD', { period: 'WEEK', start: '2026-01-04', end: '2026-01-11' })
  assert.deepEqual(points.dates, ['2026-01-04', '2026-01-11'])
  assert.deepEqual(points.net, ['0.00000001', '0'])
  assert.equal(points.deposit[0].average, '4503599627370496.50000001')
  assert.equal(points.deposit[1].average, null)
  assert.equal(net(undefined, '0.00000001'), '-0.00000001')
})

test('group shares use amounts while histogram uses accounts in each direction', () => {
  const base = { currency: 'USD', direction: 'deposit', groupName: 'One', groupId: '9007199254740993' }
  const report = {
    distribution: [
      { ...base, band: 0, accounts: '1', amount: '200.00000001' },
      { ...base, band: 1, accounts: '3', amount: '5000' },
      { ...base, direction: 'withdrawal', band: 0, accounts: '1', amount: '100' },
      { ...base, currency: 'EUR', band: 0, accounts: '1', amount: '100' }
    ]
  }
  const result = breakdown(report, 'USD', 'deposit')
  assert.deepEqual(result.shares, [{ name: 'One', value: '5200.00000001' }])
  assert.deepEqual(result.distribution.slice(0, 2), [
    { count: 1, value: '25.00' },
    { count: 3, value: '75.00' }
  ])
})

test('funding queries use read-only routes and preserve large identifiers', async () => {
  const calls = []
  const api = load('src/services/api/payment/report/funding.ts', (name) => {
    assert.equal(name, '@/utils/request')
    return { request: async (url, options) => calls.push({ url, ...options }) }
  })
  const query = { ...recent('DAY'), keyword: '9007199254740993', groups: ['9007199254740995', '101'] }
  await api.fundingOptions()
  await api.fundingSummary(query)
  await api.fundingEntries(query, 2, 20)
  assert.ok(calls.every((call) => call.method === 'GET'))
  assert.deepEqual(
    calls.map((call) => call.url.split('/').pop()),
    ['options', 'summary', 'entries']
  )
  assert.equal(calls[1].params.keyword, '9007199254740993')
  assert.equal(calls[2].params.groups, '9007199254740995,101')
  assert.equal(calls[2].params.current, 2)
  assert.equal(calls[2].params.size, 20)
})

test('ledger renders permitted rows and exact values without hidden fields or unauthorized links', () => {
  const react = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const entry = {
    accountId: '9007199254740993',
    clientId: '53',
    id: '501',
    type: '20',
    amount: '-5.00000001',
    balance: '994.99999999',
    orderNo: 'hidden-order'
  }
  const Ledger = load('src/pages/admin/payment/report/customerDepositWithdrawlReport/Ledger.tsx', (name) => {
    if (name === '@umijs/max') return { useAccess: () => ({ canAction: () => false, canAdmin: () => false }) }
    if (name === 'ahooks')
      return {
        useRequest: () => ({ data: { success: true, data: { records: [entry], total: 1 } } }),
        useLocalStorageState: () => [['orderNo', 'accountId']]
      }
    if (name === './labels') return { useLabels: () => (key) => key }
    if (name.startsWith('@/')) return {}
    return require(name)
  }).default
  const html = renderToStaticMarkup(react.createElement(Ledger, { query: recent('DAY'), types: { 20: 'Withdrawal' } }))
  assert.match(html, /9007199254740993/)
  assert.match(html, /-5\.00000001/)
  assert.match(html, /994\.99999999/)
  assert.match(html, /Withdrawal/)
  assert.doesNotMatch(html, /hidden-order|<a\b[^>]*>9007199254740993/)
})
