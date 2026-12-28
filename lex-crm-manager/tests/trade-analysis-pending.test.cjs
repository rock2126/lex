const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const path = require('node:path')
const test = require('node:test')
const ts = require('typescript')

function loadTs(relPath, request) {
  const file = path.join(__dirname, '..', relPath)
  const mod = new Module(file, module)
  mod.paths = module.paths
  mod.require = (name) => (name === '@/utils/request' ? { request } : require(name))
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 }
    }).outputText,
    file
  )
  return mod.exports
}

const { summarizePending, buildOrderBook } = loadTs('src/pages/admin/tradeAnalysis/pendingModel.ts')

const base = {
  id: '9223372036854775807',
  symbol: 'XAUUSD',
  status: 'ENTRUST',
  type: 'LIMIT_BUY_ORDER',
  buySell: 'BUY',
  limitPrice: '1930.10000',
  orderVolume: '0.3',
  tradingVolume: '0.1'
}

function read(request, isSimulate = false, signal = new AbortController().signal) {
  const api = loadTs('src/services/api/tradeAnalysis/pending.ts', request)
  return api.getPendingOrdersSnapshot(isSimulate, signal)
}

function page(records, total = records.length) {
  return { success: true, data: { records, total } }
}

test('reads all visible pending pages with account type, preserving IDs and partial fills', async () => {
  const { orders, excluded } = await read((url, { method, params }) => {
    assert.equal(url, '/api/trade-core/coreApi/orders/orderPage')
    assert.equal(method, 'GET')
    assert.equal(params.status, 'ENTRUST')
    assert.equal(params.isSimulate, true)
    assert.equal(params.startTime, undefined)
    assert.equal(params.endTime, undefined)
    assert.deepEqual(params.type.split(',').sort(), [
      'LIMIT_BUY_ORDER',
      'LIMIT_SELL_ORDER',
      'STOP_LOSS_LIMIT_BUY_ORDER',
      'STOP_LOSS_LIMIT_SELL_ORDER',
      'STOP_LOSS_MARKET_BUY_ORDER',
      'STOP_LOSS_MARKET_SELL_ORDER'
    ])
    return params.current === 1
      ? page([base], '2')
      : page([{ ...base, id: '2', tradingVolume: null, orderVolume: '0.000000000000000001' }], '2')
  }, true)
  assert.equal(excluded, 0)
  assert.equal(orders[0].id, '9223372036854775807')
  assert.equal(orders[0].remaining, '0.2')
  assert.equal(orders[1].remaining, '0.000000000000000001')
  assert.equal(summarizePending(orders).totals.total.volume, '0.200000000000000001')
})

test('groups equivalent prices, separates symbols and sides, and accumulates from best limit price', async () => {
  const sell = { ...base, buySell: 'SELL', type: 'LIMIT_SELL_ORDER' }
  const { orders } = await read((_, { params }) => {
    assert.equal(params.isSimulate, false)
    return page([
      base,
      { ...base, id: '2', limitPrice: '1930.1' },
      { ...base, id: '3', limitPrice: '1930.1000000000000001' },
      { ...sell, id: '4', limitPrice: '10000' },
      { ...sell, id: '5', limitPrice: '1999' },
      { ...base, id: '6', symbol: 'XAUUSD.m' },
      { ...base, id: '7', type: 'STOP_LOSS_MARKET_BUY_ORDER' }
    ])
  })
  const { symbols, totals } = summarizePending(orders)
  assert.equal(totals.total.count, 7)
  assert.equal(symbols.length, 2)
  assert.equal(symbols[0].symbol, 'XAUUSD')
  assert.equal(symbols[0].stopCount, 1)
  assert.deepEqual(symbols[0].BUY, { count: 4, volume: '0.8' })
  assert.deepEqual(symbols[0].SELL, { count: 2, volume: '0.4' })
  const { buys, sells, maxVolume } = buildOrderBook(orders, 'XAUUSD', 'limit')
  assert.deepEqual(buys, [
    { price: '1930.1000000000000001', count: 1, volume: '0.2', cumulative: '0.2' },
    { price: '1930.1', count: 2, volume: '0.4', cumulative: '0.6' }
  ])
  assert.deepEqual(
    sells.map((r) => r.price),
    ['1999', '10000']
  )
  assert.equal(maxVolume, '0.6')
})

test('trigger prices are separate from limits and ordered from first trigger on each side', async () => {
  const { orders } = await read(() =>
    page([
      base,
      { ...base, id: '2', type: 'STOP_LOSS_MARKET_BUY_ORDER', limitPrice: '10' },
      { ...base, id: '3', type: 'STOP_LOSS_LIMIT_BUY_ORDER', limitPrice: '9' },
      { ...base, id: '4', buySell: 'SELL', type: 'STOP_LOSS_MARKET_SELL_ORDER', limitPrice: '6' },
      { ...base, id: '5', buySell: 'SELL', type: 'STOP_LOSS_LIMIT_SELL_ORDER', limitPrice: '7' }
    ])
  )
  const book = buildOrderBook(orders, 'XAUUSD', 'stop')
  assert.deepEqual(
    book.buys.map((r) => r.price),
    ['9', '10']
  )
  assert.deepEqual(
    book.sells.map((r) => r.price),
    ['7', '6']
  )
  assert.deepEqual(buildOrderBook(orders, 'XAUUSD', 'limit').sells, [])
})

test('excludes invalid, filled, cancelled, market and protective orders with an explicit excluded count', async () => {
  const invalid = [
    { status: 'FINISH' },
    { status: 'CANCEL' },
    { tradingVolume: '0.3' },
    { tradingVolume: '-0.1' },
    { buySell: 'SELL' },
    { symbol: '' },
    { limitPrice: 'bad' },
    { limitPrice: '0' },
    { type: 'MARKET_ORDER' },
    { type: 'STOP_LOSS_ORDER' },
    { type: 'TAKE_PROFIT_ORDER' }
  ]
  const snapshot = await read(() => page([base, ...invalid.map((fields, i) => ({ ...base, ...fields, id: String(i) }))]))
  assert.equal(snapshot.excluded, 11)
  assert.equal(snapshot.orders.length, 1)
})

test('distinguishes a valid empty snapshot from a failure or incomplete pagination', async () => {
  assert.deepEqual(await read(() => page([])), { orders: [], excluded: 0 })
  await assert.rejects(read(() => page([], null)))
  await assert.rejects(read(() => page([{ ...base, id: Number.MAX_SAFE_INTEGER + 1 }])))
  for (const secondPage of [{ success: false }, page([], 2), page([base], 2), page([{ ...base, id: '2' }], 3)]) {
    await assert.rejects(read((_, { params }) => (params.current === 1 ? page([base], 2) : secondPage)))
  }
})

test('aborting a scope change stops further pagination', async () => {
  const controller = new AbortController()
  let requests = 0
  await assert.rejects(
    read(
      () => {
        requests++
        controller.abort()
        return page([base], 2)
      },
      false,
      controller.signal
    )
  )
  assert.equal(requests, 1)
})
