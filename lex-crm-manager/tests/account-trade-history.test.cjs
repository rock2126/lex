const assert = require('node:assert/strict')
const Module = require('node:module')
const test = require('node:test')
const { renderToStaticMarkup } = require('react-dom/server')
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' } })

const intl = () => ({ formatMessage: ({ id }) => id })
const Big = require('big.js')
const marks = new Map()
const trade = {
  getPositionNetProfit: (row) => (row.symbol === 'TEST' ? marks.get(row.id) : undefined),
  currentAccountInfo: { currencyUnit: 'EUR', currencyDecimal: 2 }
}
const load = Module._load
Module._load = function (name, ...args) {
  if (name === '@umijs/max') return { FormattedMessage: ({ id }) => id, getIntl: intl, useIntl: intl }
  if (name === '@/utils/business') return {}
  if (name === '@/utils/cn') return {}
  if (name === 'mobx-react') return { observer: (component) => component }
  if (name === '@/context/mobxProvider') return { useStores: () => ({ trade }) }
  if (name === '@/utils/wsUtil') return { getCurrentQuote: (symbol) => (symbol === 'TEST' ? { bid: 1, ask: 2 } : null) }
  if (name === 'antd') return { Tag: 'span' }
  if (name === '@/constants/enum') return { getEnum: () => ({ Enum: {} }) }
  if (name === '@/constants') return { DEFAULT_PRECISION: 2 }
  if (name === '@/constants/date') return { DATE: {} }
  if (name === './message') return {}
  if (name.startsWith('@/')) return require('../src/' + name.slice(2))
  return load.call(this, name, ...args)
}
const { formatNum } = require('../src/utils')
const form = '../src/pages/admin/customer/tradeAccount/edit/form/'
const pending = require(form + 'HistoryPending/tableConfig')
const positions = require(form + 'HistoryPosition/tableConfig')
const deals = require(form + 'HistoryClose/tableConfig')
const ledger = require(form + 'Balance/comp/Table/tableConfig')
const order = '../src/pages/admin/order/'
const { dealPrice, dealRequestPrice } = require(order + 'tradeDisplay')
const { buildOrderFieldDiffs, calculateSlippagePoints, dealDetailPath, selectDeal } = require(order + 'model')
const { rememberDealTab } = require('../src/components/Admin/HeaderTabsView/dealSelection')
const list = require(order + 'list/tableConfig')
const pendingOrders = { getColumns: require(order + 'pending/tableConfig').getPendingColumns }
const positionOrders = require(order + 'position/tableConfig')
const closeOrders = require(order + 'close/tableConfig')
const tree = require(order + 'comp/OrderDetail/tableConfig')
const clientHistory = require('../src/pages/admin/operations/customer/view/comp/Trade/comp/HistoryTrade/tableConfig')
const active = '../src/components/Trade/comp/TradeRecord/comp/PositionList/comp/'
const singleProfit = require(active + 'ProfitYieldRate').default
const groupedProfit = require(active + 'RowTotalProfitYieldRate').default
Module._load = load

function cell(table, key, row, scale = 2) {
  const column = table.getColumns(scale).find((item) => item.dataIndex === key)
  const value = row[key]
  // StandardTable overrides renderText for columns with fieldProps.precision.
  const precision = column.fieldProps?.precision
  if (precision != null) return formatNum(value, { precision })
  const rendered = column.render ? column.render(value, row) : column.renderText ? column.renderText(value, row) : value
  return renderToStaticMarkup(rendered).replace(/<[^>]+>/g, '')
}

test('market and missing pending prices are distinct, and unfilled orders have no execution price', () => {
  assert.equal(cell(pending, 'limitPrice', { type: 'MARKET_ORDER', limitPrice: -1 }), 'mt.shijia')
  assert.equal(cell(pending, 'limitPrice', { type: 'LIMIT_BUY_ORDER', limitPrice: -1 }), '--')
  assert.equal(cell(pending, 'limitPrice', { type: 'LIMIT_BUY_ORDER', limitPrice: '1.02345' }), '1.02345')
  for (const status of ['CANCEL', 'ENTRUST', 'FAIL']) {
    assert.equal(cell(pending, 'tradePrice', { status, tradePrice: -1 }), '--')
  }
  assert.equal(cell(pending, 'tradePrice', { status: 'FINISH', tradePrice: '1.02345' }), '1.02345')
})

test('unset stop prices stay blank while configured levels keep symbol precision', () => {
  for (const table of [pending, positions]) {
    for (const key of ['takeProfit', 'stopLoss']) {
      for (const value of [-1, '-1', 0, null, undefined]) assert.equal(cell(table, key, { [key]: value }), '--')
      assert.equal(cell(table, key, { [key]: '1.23456', symbolDecimal: 5 }), '1.23456')
    }
  }
})

test('account and order lists show the actual entry and exit fills without losing fractional digits', () => {
  for (const table of [deals, closeOrders]) {
    const entry = { inOut: 'IN', startPrice: '48588.525', tradePrice: -1 }
    const exit = { inOut: 'OUT', startPrice: '48588.525', tradePrice: '48583.35' }
    assert.equal(cell(table, 'tradePrice', entry), '48588.525')
    assert.equal(cell(table, 'tradePrice', { ...entry, startPrice: -1, tradePrice: '1.21655' }), '1.21655')
    assert.equal(cell(table, 'tradePrice', exit), '48583.35')
    assert.equal(cell(table, 'tradePrice', { ...exit, inOut: 'IN_OUT' }), '48583.35')
    assert.equal(cell(table, 'tradePrice', { ...exit, tradePrice: -1 }), '--')
    assert.equal(cell(table, 'startPrice', exit), '48588.525')
    const openColumn = table.getColumns().find((c) => c.dataIndex === 'startPrice')
    assert.equal(renderToStaticMarkup(openColumn.title), 'mt.kaicangjia')
  }
})

test('the customer history table keeps entry fills, excludes unrealized entry profit and rounds an exit like its ledger', () => {
  let columns
  function CustomerHistory() {
    columns = clientHistory.getColumns({}, {})
    return null
  }
  renderToStaticMarkup(require('react').createElement(CustomerHistory))
  const history = { getColumns: () => columns }
  const entry = { inOut: 'IN', startPrice: '48588.525', tradePrice: -1, profit: -1 }
  assert.equal(cell(history, 'tradePrice', entry), '48588.525')
  assert.equal(cell(history, 'profit', entry), '--')
  assert.equal(cell(history, 'profit', { ...entry, inOut: 'OUT', profit: '-0.10885000' }), '-0.11')
})

test('slippage uses a submitted request and its own execution, never the position cost basis', () => {
  const exit = { inOut: 'OUT', startPrice: '48588.525', tradePrice: '48583.35', requestPrice: -1 }
  const market = { type: 'MARKET_ORDER', limitPrice: -1 }
  const points = (row, parent) => calculateSlippagePoints('SELL', dealRequestPrice(row, parent), dealPrice(row), 2)
  assert.equal(points(exit, market), null)
  assert.equal(points(exit, { limitPrice: '48583.33' }), '+2')
  assert.equal(points({ ...exit, requestPrice: '48583.37' }, { limitPrice: '48583.33' }), '-2')
  assert.equal(points({ ...exit, tradePrice: null }, { requestPrice: '48582.41' }), null)
  assert.equal(points({ inOut: 'IN', startPrice: '12.345', tradePrice: -1 }, { requestPrice: '12.34' }), '+0.5')
})

test('slippage uses symbol digits and stays empty when quote precision or inputs are unavailable', () => {
  assert.equal(calculateSlippagePoints('BUY', '1.10005', '1.10004', 5), '+1')
  assert.equal(calculateSlippagePoints('SELL', 11, 9, 0), '-2')
  for (const digits of [undefined, -1, 2.5, null, NaN, 99]) {
    assert.equal(calculateSlippagePoints('BUY', 45, 44, digits), null)
  }
  assert.equal(calculateSlippagePoints('SELL', -1, 100, 2), null)
  assert.equal(calculateSlippagePoints('UNKNOWN', 100, 101, 2), null)
})

test('price changes retain the execution or position meaning in the edit preview', () => {
  const label = (entityKind) => buildOrderFieldDiffs({ openPrice: 31 }, { openPrice: 30 }, { entityId: '10', entityKind }).diffs[0].labelZh
  assert.equal(label('position'), '开仓价')
  assert.equal(label('deal'), '成交价')
})

test('viewing an entry targets that exact deal in a shared position and never selects a different fill for an unknown ID', () => {
  const entry = { bagOrderId: '9007199254742020', id: '9007199254742016', inOut: 'IN' }
  const exit = { ...entry, id: '9007199254742017', inOut: 'OUT' }
  const rows = [entry, exit]
  assert.equal(dealDetailPath(entry), '/order/close/view/9007199254742020?dealId=9007199254742016')
  assert.equal(dealDetailPath({ id: 23 }), undefined)
  assert.equal(dealDetailPath({ bagOrderId: -1, id: 23 }), undefined)
  assert.equal(selectDeal(rows, entry.id), entry)
  assert.equal(selectDeal(rows, exit.id), exit)
  assert.equal(selectDeal(rows, null), exit)
  assert.equal(selectDeal(rows, '404'), undefined)
  assert.equal(selectDeal([], null), undefined)
})

test('a grouped deal tab returns to its own selected execution and keeps unrelated query fields out of the tab', () => {
  const targets = new Map()
  const tabs = ['/customer/account', '/order/close', '/order/position']
  rememberDealTab(targets, tabs, '/order/close/view/9', '?dealId=12&keyword=test')
  rememberDealTab(targets, tabs, '/order/position/view/15', '?dealId=16')
  rememberDealTab(targets, tabs, '/customer/account', '?dealId=22')
  assert.equal(targets.get('/order/close'), '/order/close/view/9?dealId=12')
  assert.equal(targets.get('/order/position'), '/order/position/view/15?dealId=16')
  assert.equal(targets.has('/customer/account'), false)
  rememberDealTab(targets, tabs, '/order/close/view/9', '?dealId=13')
  assert.equal(targets.get('/order/close'), '/order/close/view/9?dealId=13')
  rememberDealTab(targets, tabs.slice(0, 2), '/order/close', '')
  assert.equal(targets.size, 0)
})

test('independent order tabs never share a selection or restore a malformed deal id', () => {
  const targets = new Map()
  const tabs = ['/order/list/view/5,6', '/order/list/view/7']
  rememberDealTab(targets, tabs, tabs[0], '?dealId=17')
  rememberDealTab(targets, tabs, tabs[1], '?dealId=23')
  assert.equal(targets.get(tabs[0]), '/order/list/view/5,6?dealId=17')
  rememberDealTab(targets, tabs, tabs[1], '?dealId=-1')
  assert.equal(targets.has(tabs[1]), false)
  rememberDealTab(targets, tabs, tabs[0], '')
  assert.equal(targets.size, 0)
})

test('open positions and entry deals do not show realized profit', () => {
  assert.equal(cell(deals, 'profit', { inOut: 'IN', profit: -1 }), '--')
  assert.equal(cell(positions, 'profit', { status: 'BAG', profit: -1 }), '--')
})

test('closed positions and exit deals round like the ledger, including zero-decimal accounts and genuine losses', () => {
  for (const [table, state] of [
    [positions, { status: 'FINISH' }],
    [deals, { inOut: 'OUT' }],
    [deals, { inOut: 'IN_OUT' }]
  ]) {
    assert.equal(cell(table, 'profit', { ...state, profit: '-0.10885000' }), '-0.11')
    assert.equal(cell(table, 'profit', { ...state, profit: '-1.00000000' }), '-1.00')
    assert.equal(cell(table, 'profit', { ...state, profit: 0 }), '0.00')
    assert.equal(cell(table, 'profit', { ...state, profit: '1.5' }, 0), '+2')
    assert.equal(cell(table, 'profit', { ...state, profit: '-1.2345' }, 3), '-1.235')
  }
})

test('ledger shows actual zero and never converts decimal strings through a float', () => {
  for (const key of ['oldBalance', 'newBalance', 'money']) {
    assert.equal(cell(ledger, key, { [key]: 0 }), '0.00')
    assert.equal(cell(ledger, key, { [key]: '0.0000' }, 0), '0')
    assert.equal(cell(ledger, key, { [key]: '-0.10885000' }), '-0.11')
    assert.equal(cell(ledger, key, { [key]: '-9007199254740993.015' }), '-9007199254740993.02')
  }
})

test('order pages use positive request and stop prices and preserve valid market requests', () => {
  for (const table of [list, pendingOrders]) {
    assert.equal(cell(table, 'limitPrice', { type: 'LIMIT_BUY_ORDER', limitPrice: -1 }), '--')
    assert.equal(cell(table, 'limitPrice', { type: 'MARKET_ORDER', limitPrice: -1, requestPrice: '16.20' }), '16.20')
    assert.equal(cell(table, 'limitPrice', { type: 'MARKET_ORDER', limitPrice: -1 }), 'mt.shijia')
  }
  for (const table of [list, pendingOrders, positionOrders]) {
    assert.equal(cell(table, 'takeProfit', { takeProfit: -1 }), '--')
    assert.equal(cell(table, 'stopLoss', { stopLoss: '17.22' }), '17.22')
  }
  assert.equal(cell(list, 'tradePrice', { status: 'CANCEL', tradePrice: -1 }), '--')
})

test('order pages and detail tree omit entry PnL from totals and preserve live and realized losses', () => {
  for (const table of [closeOrders, tree]) {
    const row = { row_type: 'close', inOut: 'IN', profit: -1, handlingFees: '-0.012' }
    assert.equal(cell(table, 'profit', row), '--')
    assert.equal(cell(table, 'totalPnl', row), '-0.01')
    assert.equal(cell(table, 'profit', { ...row, inOut: 'OUT', profit: '-0.10885000' }), '-0.11')
  }
  assert.equal(cell(positionOrders, 'profit', { status: 'BAG', profit: -1 }), '--')
  assert.equal(
    cell(positionOrders, 'totalPnl', { status: 'BAG', currentQuote: {}, profit: '-0.11', handlingFees: '-0.02', interestFees: '-0.01' }),
    '-0.11'
  )
  assert.equal(cell(positionOrders, 'profit', { status: 'BAG', currentQuote: {}, profit: '-1.00' }), '-1.00')
  assert.equal(cell(positionOrders, 'profit', { status: 'FINISH', profit: '0.0001', currencyDecimal: 4 }), '+0.0001')
})

test('active positions show known zero, signed losses and account currency, leaving missing quotes blank', () => {
  const item = { id: '1', symbol: 'TEST', orderMargin: '1.00' }
  const other = { ...item, id: '2' }
  const text = (element) => renderToStaticMarkup(element).replace(/<[^>]+>/g, '')
  assert.equal(text(singleProfit({ item })), '--')
  marks.set(item.id, new Big(0))
  assert.equal(text(singleProfit({ item })), '0.00 EUR')
  assert.equal(text(singleProfit({ item: { ...item, symbol: 'MISSING' } })), '--')
  marks.set(item.id, new Big('-0.10885'))
  assert.equal(text(singleProfit({ item, showYieldRate: false })), '-0.11 EUR')
  marks.set(item.id, new Big(-1))
  assert.equal(text(singleProfit({ item, showYieldRate: false })), '-1.00 EUR')
  assert.equal(text(groupedProfit({ childrenList: [item, other] })), '--')
  marks.set(other.id, new Big(1))
  assert.equal(text(groupedProfit({ childrenList: [item, other] })), '0.00 EUR')
})
