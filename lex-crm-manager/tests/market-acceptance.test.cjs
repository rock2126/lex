const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ts = require('typescript')

function load(file, imports) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX }
  })
  const exports = {}
  new Function('exports', 'require', outputText)(exports, (name) => imports[name] ?? require(name))
  return exports
}

function trees(result) {
  return load('services/api/tradeEngine/helpers.ts', {
    '@/services/api/tradeCore/accountGroup': { getAccountGroupPageList: result },
    '@/services/api/tradeCore/symbol': { getSymbolPageList: result },
    '@/services/api/tradeCore/symbolGroup': { getSymbolGroupTree: async () => ({ success: true, data: [] }) }
  })
}

test('empty and failed lookups cannot inject selectable groups or symbols', async () => {
  for (const response of [{ success: true, data: { records: [] } }, { success: false }]) {
    const service = trees(async () => response)
    assert.deepEqual(await service.fetchAccountGroupWildcardTree(), [])
    assert.deepEqual(await service.fetchSymbolWildcardTree(), [])
  }
})

test('real group and symbol codes are selectable', async () => {
  const service = trees(async () => ({ success: true, data: { records: [{ groupCode: 'Sample', symbol: 'TEST', classify: 'METAL' }] } }))
  assert.equal((await service.fetchAccountGroupWildcardTree())[0].children[0].path, 'Real/Sample')
  assert.equal((await service.fetchSymbolWildcardTree())[0].children[0].path, 'METAL/TEST')
})

test('delete and sort target real routes and preserve large identifiers', async () => {
  const api = load('services/api/quoteSource/index.ts', {
    '@/utils': {},
    '@/utils/request': { request: async (url, options) => ({ url, ...options }) }
  })
  const id = '9100000000000000011'
  const removed = await api.removeQuoteSource({ id })
  assert.equal(removed.url, '/api/trade-market/marketApi/quoteSource/remove')
  assert.equal(removed.method, 'POST')
  assert.deepEqual(removed.params, { id })
  const sorted = await api.sortQuoteSourceList({ ids: id + ',25' })
  assert.equal(sorted.url, '/api/trade-market/marketApi/quoteSource/sort')
  assert.deepEqual(sorted.params, { ids: id + ',25' })
})

test('trade record times use GMT+8 and retain only precise ticks in the matching second', () => {
  const { tradeRecordTimestamp, tradeSecondTicks } = load('pages/admin/quoteSource/model.ts', {})
  const start = tradeRecordTimestamp('2024-01-01 08:00:00')
  assert.equal(start, Date.UTC(2024, 0, 1))
  assert.equal(tradeRecordTimestamp(''), undefined)
  const records = [1000, 999, -1, 0].map((ms) => [start + ms, '1.002345678123456789', '1.02', 'feed', 'TEST', start + ms, '1'].join(','))
  const rows = tradeSecondTicks(records, start)
  assert.deepEqual(
    rows.map((row) => row.timestamp),
    [start, start + 999]
  )
  assert.equal(rows[0].bid, '1.002345678123456789')
})

test('sort waits for acknowledgment and reloads after rejection', async () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  let finish
  let drag
  let refresh = 0
  const messages = []
  const view = load('pages/admin/quoteSource/list/index.tsx', {
    '@ant-design/icons': {},
    '@umijs/max': { useIntl: () => ({ locale: 'en', formatMessage: (m) => m.id }) },
    ahooks: { useRequest: () => ({ loading: false, run: () => refresh++ }) },
    antd: { message: { info: () => messages.push('success'), error: () => messages.push('failed') } },
    '@/components/Admin/PageContainer': ({ children }) => children,
    '@/components/Admin/StandardTable/DragSortTable': ({ onDragSortEnd }) => {
      drag = onDragSortEnd
      return null
    },
    '@/components/Admin/TableAction': {},
    '@/components/Base/Button': {},
    '@/context/envProvider': { useEnv: () => ({ isMobile: false }) },
    '@/services/api/quoteSource': {
      sortQuoteSourceList: () =>
        new Promise((resolve) => {
          finish = resolve
        })
    },
    '@/utils/navigator': {},
    './QuoteSourceSwitchRuleModal': () => null,
    './RenameModal': () => null,
    './SubscribeListModal': () => null,
    './tableConfig': { getColumns: () => [] }
  })
  renderToStaticMarkup(React.createElement(view.default))
  const next = [{ id: '2' }, { id: '1' }]
  const failed = drag(0, 1, next)
  assert.deepEqual(messages, [])
  finish({ success: false })
  await failed
  assert.deepEqual(messages, ['failed'])
  assert.equal(refresh, 1)
  const success = drag(0, 1, next)
  assert.deepEqual(messages, ['failed'])
  finish({ success: true })
  await success
  assert.deepEqual(messages, ['failed', 'success'])
})

test('Demo ticker keeps the server low when the current bid rebounds and ignores missing prices', () => {
  const symbol = 'BTC'
  const snapshot = { low: '48601.70', high: '49292.05', open: '48629.45' }
  const prices = new Map()
  const trade = { symbolMapAll: { BTC: { accountGroupId: '2', symbolDecimal: 2 } }, tradeSymbolTickerMap: { BTC: snapshot } }
  const { getCurrentQuote } = load('utils/wsUtil.ts', {
    '@/constants/enum': {},
    '@/context/mobxProvider': { stores: { trade, ws: { quotes: prices } } },
    '.': { toFixed: (n, digits) => Number(n.toFixed(digits)) },
    './float': { multiply: (a, b) => a * b, subtract: (a, b) => a - b },
    './number': { getPrecisionByNumber: () => 2 }
  })
  const tick = (buy) => {
    prices.set('2/BTC', { priceData: { buy, sell: buy + 2 } })
    const { low, high } = getCurrentQuote(symbol)
    return [low, high]
  }
  assert.deepEqual(tick(48810.53), [48601.7, 49292.05])
  assert.deepEqual(tick(48500), [48500, 49292.05])
  assert.deepEqual(tick(49300), [48601.7, 49300])
  prices.clear()
  assert.equal(getCurrentQuote(symbol).low, 48601.7)
  delete trade.tradeSymbolTickerMap.BTC
  assert.deepEqual(tick(48771.46), [48771.46, 48771.46])
})
