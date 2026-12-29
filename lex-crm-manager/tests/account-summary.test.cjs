const assert = require('node:assert/strict')
const test = require('node:test')
const Module = require('node:module')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' } })

const id = '9007199254740993'
const other = '9007199254740992'
const account = { id, money: '10000', currencyUnit: 'USD', currencyDecimal: 2, status: 'ENABLE', clientId: '4' }
const api = {
  getTradeSymbolList: async () => ({ success: false }),
  getAccountDetail: async () => ({ success: true, data: account }),
  getBgaOrderPage: async () => ({ success: true, data: { records: [] } }),
  createOrder: async () => ({ success: true }),
  updateBgaOrderQuoteSource: async (rows) => rows
}
let stored
const watch = {}
const wrapper = ({ children }) => children
const Form = Object.assign(wrapper, {
  useForm: () => [{}],
  useWatch: (key) => watch[key],
  Item: ({ extra }) => extra || null
})
const mocks = {
  '@umijs/max': {
    getIntl: () => ({ formatMessage: ({ id }) => id }),
    FormattedMessage: ({ id }) => id,
    useIntl: () => ({}),
    useParams: () => ({ id }),
    useAccess: () => ({ canAction: () => true })
  },
  '@/components/Admin/StatisticCard': ({ items }) => items.map(({ value }, i) => React.createElement('span', { key: i }, value)),
  '@/context/mobxProvider': { useStores: () => ({ trade }) },
  '@/utils': { toFixed: (value) => value, formatNum: (value) => value },
  '@/utils/wildcard': require('../src/utils/wildcard'),
  '@/utils/wsUtil': {
    getCurrentQuote: (symbol) =>
      ({
        DEMO: { hasQuote: true, bid: '99.89115', ask: '99.90' },
        EURUSD: { hasQuote: true, bid: '1.11', ask: '1.125' }
      }[symbol] ?? { hasQuote: false }),
    covertProfit: (row) => row.profit
  },
  '@/utils/message': { message: { info() {} } },
  '@/utils/storage': { STORAGE_SET_CONF_INFO: (value) => (stored = value), STORAGE_GET_CONF_INFO: () => ({ currentAccountInfo: stored }) },
  '@/services/api/tradeCore/account': api,
  '@/services/api/tradeCore/order': api,
  '@/services/api/crm/customer': { getClientDetail: async () => ({ success: false }) },
  '@/pages/admin/customer/parityUtils': require('../src/pages/admin/customer/parityUtils'),
  '../../../labels': { useAccountLabels: () => (key) => key },
  './comp/Table': () => null,
  antd: { Form, Space: wrapper, Modal: () => null, Input: 'input', Button: 'button', Checkbox: 'input', Select: 'select' },
  '@ant-design/icons': {}
}
const original = Module._load
Module._load = function (name, ...args) {
  if (name in mocks) return mocks[name]
  if (name.startsWith('@/') || ['./kline', './ws'].includes(name)) return {}
  return original.call(this, name, ...args)
}
const trade = require('../src/mobx/trade').default
const Card = require('../src/components/Trade/comp/StatisticCard').default
mocks['@/components/Trade/comp/StatisticCard'] = Card
const Balance = require('../src/pages/admin/customer/tradeAccount/edit/form/Balance').default
Module._load = original
trade.init = () => {}
function select(detail) {
  trade.setCurrentAccountInfo(detail, detail)
}
function card(detail) {
  return renderToStaticMarkup(React.createElement(Card, { initialValues: detail }))
    .replace(/<\/span><span>/g, '|')
    .replace(/<[^>]+>|,/g, '')
}

test('first balance view needs no quotes or worker for a flat account', () => {
  select(account)
  assert.equal(card(account), id + '|10000.00|10000.00|0.00|10000.00|0.00')
})

test('market close refreshes equity, withdrawal limit and last trade without reloading', async () => {
  select(account)
  api.getAccountDetail = async () => ({ success: true, data: { ...account, money: '9999.89115', lastTradeTime: '2026-12-29 10:30:00' } })
  await trade.createOrder({ type: 'MARKET_ORDER', executeOrderId: '12', tradeAccountId: id })
  await new Promise(setImmediate)
  assert.equal(card(account), id + '|9999.89|9999.89|0.00|9999.89|0.00')
  assert.equal(trade.accountDetail.lastTradeTime, '2026-12-29 10:30:00')
  Object.assign(watch, { amount: '25.125', adjustmentType: 'WITHDRAWAL' })
  const html = renderToStaticMarkup(React.createElement(Balance, { active: true, initialValues: account }))
  assert.match(html, /<strong>9999\.89<\/strong>/)
  assert.match(html, /-25\.13/)
})

test('position fees, paid commissions, group margin policy and string precision survive aggregation', () => {
  const detail = {
    ...account,
    money: '9007199254740993.00000002',
    margin: '1',
    isolatedMargin: '2',
    currencyDecimal: 8,
    usableAdvanceCharge: 'PROFIT_LOSS'
  }
  select(detail)
  trade.positionList = [
    {
      tradeAccountId: id,
      symbol: 'DEMO',
      startPrice: '99.89115001',
      orderVolume: '1',
      buySell: 'BUY',
      conf: { contractSize: 1, profitCurrency: 'USD' },
      interestFees: '-0.1',
      handlingFees: '-0.2',
      paidHandlingFees: '-0.2'
    }
  ]
  assert.equal(card(detail), id + '|9007199254740993.00000002|9007199254740989.90000001|3.00000000|9007199254740992.90000001|-0.10000001')
  assert.equal(card({ ...account, id: other, currencyDecimal: 0, money: '50' }), other + '|50|50|0|50|0')
})

test('responses tied to previous account and earlier position queries cannot overwrite newer data', async () => {
  select(account)
  const old = Promise.withResolvers()
  api.getAccountDetail = () => old.promise
  api.getBgaOrderPage = () => old.promise
  const accountRequest = trade.fetchAccountInfo(id)
  const positionRequest = trade.getPositionList()
  const next = { ...account, id: other, money: '20' }
  select(next)
  old.resolve({ success: true, data: { ...account, records: [{ tradeAccountId: id, profit: '44' }] } })
  await Promise.all([accountRequest, positionRequest])
  assert.equal(trade.positionList.length, 0)
  assert.equal(card(next), other + '|20.00|20.00|0.00|20.00|0.00')
})

test('newer account and position snapshots survive slow reads for the same account', async () => {
  select(account)
  const old = Promise.withResolvers()
  api.getAccountDetail = () => old.promise
  api.getBgaOrderPage = () => old.promise
  const pending = [trade.fetchAccountInfo(id), trade.getPositionList()]
  trade.applyAccountDetail({ ...account, money: '77' })
  trade.setPositions([])
  old.resolve({
    success: true,
    data: { ...account, lastTradeTime: '2026-12-29 12:00:00', records: [{ tradeAccountId: id, profit: '44' }] }
  })
  await Promise.all(pending)
  assert.equal(trade.accountDetail.lastTradeTime, '2026-12-29 12:00:00')
  assert.equal(card(account), id + '|77.00|77.00|0.00|77.00|0.00')
})

test('failed and wrong-account refreshes leave the selected account intact', async () => {
  select(account)
  api.getAccountDetail = async () => ({ success: false })
  await trade.fetchAccountInfo(id)
  api.getAccountDetail = async () => ({ success: true, data: { ...account, id: other, money: '0' } })
  await trade.fetchAccountInfo(id)
  assert.equal(card(account), id + '|10000.00|10000.00|0.00|10000.00|0.00')
})

test('card rounds negative profit like the ledger while withdrawal limits round down', () => {
  const detail = { ...account, money: '25.129' }
  select(detail)
  trade.setPositions([{ tradeAccountId: id, currentQuote: {}, profit: '-0.10885' }])
  assert.equal(card(detail), id + '|25.13|25.13|0.00|25.02|-0.11')
  Object.assign(watch, { amount: '12', adjustmentType: 'WITHDRAWAL' })
  const html = renderToStaticMarkup(React.createElement(Balance, { active: true, initialValues: detail }))
  assert.match(html, /<strong>25\.02<\/strong>/)
  trade.setPositions([])
  const flat = renderToStaticMarkup(React.createElement(Balance, { active: true, initialValues: detail }))
  assert.match(flat, /<strong>25\.12<\/strong>/)
})

test('pending orders require an active account and reject mixed-account snapshots', async () => {
  const queries = []
  api.getOrderPage = async ({ accountId }) => {
    queries.push(accountId)
    return { success: true, data: { records: [{ tradeAccountId: id }, { tradeAccountId: other }] } }
  }
  trade.clearAccountDetail()
  await trade.getPendingList()
  assert.deepEqual(queries, [])
  select(account)
  await trade.getPendingList()
  assert.deepEqual(queries, [id])
  assert.equal(trade.pendingList.length, 0)
  api.getOrderPage = async () => ({ success: true, data: { records: [{ tradeAccountId: id }] } })
  await trade.getPendingList()
  assert.equal(trade.pendingList.length, 1)
})

test('live account-currency quote replaces the older mark without truncating before aggregation', () => {
  select(account)
  trade.setPositions([
    {
      symbol: 'DEMO',
      tradeAccountId: id,
      profit: '-0.10',
      startPrice: '100',
      buySell: 'BUY',
      orderVolume: '0.01',
      conf: { contractSize: '100', profitCurrency: 'USD' }
    }
  ])
  assert.equal(card(account), id + '|10000.00|10000.00|0.00|9999.89|-0.11')
})

test('listener mark is net of fees and withdrawal excludes gains even in a profit-and-loss group', () => {
  const detail = { ...account, money: '100', margin: '10', usableAdvanceCharge: 'PROFIT_LOSS' }
  select(detail)
  const row = { symbol: 'UNQUOTED', tradeAccountId: id, currentQuote: {}, profit: '-0.11', interestFees: '-0.01', handlingFees: '-0.02' }
  trade.setPositions([row])
  assert.equal(card(detail), id + '|100.00|89.89|10.00|99.89|-0.11')
  assert.equal(trade.getAccountSummary(detail).withdrawalFunds.toFixed(), '89.89')
  trade.setPositions([{ ...row, profit: '5.10' }])
  assert.equal(trade.getAccountSummary(detail).withdrawalFunds.toFixed(), '90')
  select({ ...detail, usableAdvanceCharge: 'BALANCE' })
  trade.setPositions([row])
  assert.equal(trade.getAccountSummary(detail).withdrawalFunds.toFixed(), '89.89')
})

test('a missing position mark never becomes a fictitious loss or a withdrawable balance', () => {
  select({ ...account, usableAdvanceCharge: 'PROFIT_LOSS' })
  trade.setPositions([{ tradeAccountId: id, symbol: 'MISSING', status: 'BAG', profit: -1 }])
  assert.equal(card(account), id + '|10000.00|--|0.00|--|--')
  assert.equal(trade.getAccountSummary(account).withdrawalFunds, undefined)
})

test('switching groups invalidates delayed symbols even when reselecting the same account', async () => {
  const first = Promise.withResolvers()
  select({ ...account, accountGroupId: 'a' })
  trade.symbolListAll = [{ symbol: 'A' }]
  trade.symbolMapAll = { A: { symbol: 'A' } }
  trade.orderPrice = '5000'
  trade.orderSpslChecked = true
  trade.symbolListRefreshTime = 0
  api.getTradeSymbolList = () => first.promise
  const delayed = trade.getSymbolList()
  api.getTradeSymbolList = async () => ({ success: false })
  select({ ...account, id: other, accountGroupId: 'b' })
  assert.equal(trade.orderPrice, '')
  assert.equal(trade.orderSpslChecked, false)
  assert.equal(trade.symbolListAll.length, 0)
  assert.equal(trade.symbolMapAll.A, undefined)
  select({ ...account, accountGroupId: 'a' })
  first.resolve({ success: true, data: [{ symbol: 'STALE' }] })
  await delayed
  assert.equal(trade.symbolListAll.length, 0)
})

test('trade detail and equity use the same unrounded profit before adding fees', () => {
  select(account)
  const row = {
    symbol: 'DEMO',
    tradeAccountId: id,
    startPrice: '100',
    orderVolume: '0.01',
    buySell: 'BUY',
    conf: { contractSize: '100', profitCurrency: 'USD' },
    handlingFees: '-0.020',
    paidHandlingFees: '-0.010',
    interestFees: '-0.02'
  }
  trade.setPositions([row])
  assert.equal(trade.getPositionNetProfit(row).toFixed(), '-0.13885')
  assert.equal(trade.getAccountSummary(account).totalProfit.toFixed(), '-0.13885')
})

test('conversion into account currency retains fractional cents before withdrawal rounding', () => {
  select(account)
  const row = {
    symbol: 'DEMO',
    tradeAccountId: id,
    startPrice: '100',
    orderVolume: '0.01',
    buySell: 'BUY',
    conf: { contractSize: 100, profitCurrency: 'EUR' }
  }
  trade.setPositions([row])
  assert.equal(trade.getPositionNetProfit(row).toFixed(), '-0.12245625')
  assert.equal(trade.getAccountSummary(account).withdrawalFunds.toFixed(), '9999.87754375')
})
