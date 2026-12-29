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
const list = require(order + 'list/tableConfig')
const pendingOrders = { getColumns: require(order + 'pending/tableConfig').getPendingColumns }
const positionOrders = require(order + 'position/tableConfig')
const closeOrders = require(order + 'close/tableConfig')
const tree = require(order + 'comp/OrderDetail/tableConfig')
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
