const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const test = require('node:test')
const ts = require('typescript')

function loadTS(file) {
  const filename = path.resolve(__dirname, '..', file)
  const mod = new Module(filename, module)
  mod.paths = module.paths
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS }
    }).outputText,
    filename
  )
  return mod.exports
}

const { buildOrderUpdateRequest } = loadTS('src/services/api/tradeCore/order/updateOrderRequest.ts')

test('position SL/TP-only edit maps to /api/trade-core/coreApi/orders/stopProfitLoss', () => {
  const spec = buildOrderUpdateRequest({
    id: '10001',
    entityType: 'position',
    stopLoss: '95.5',
    takeProfit: '',
    auditDiffs: [
      { field: 'stopLoss', previousValue: '94', newValue: '95.5' },
      { field: 'takeProfit', previousValue: '110', newValue: '' }
    ]
  })
  assert.deepEqual(spec, {
    supported: true,
    url: '/api/trade-core/coreApi/orders/stopProfitLoss',
    data: {
      bagOrderId: '10001',
      stopLoss: '95.5',
      takeProfit: 0
    }
  })
})

test('position admin field edit maps to /api/trade-core/trade/bagOrder/update with BagOrderEntity fields', () => {
  const spec = buildOrderUpdateRequest({
    id: '10002',
    entityType: 'position',
    openPrice: '101.25',
    volume: '2.5',
    commission: '3.1',
    swap: '-1.2',
    remark: 'admin adjust',
    stopLoss: '90',
    takeProfit: '120',
    auditDiffs: [
      { field: 'openPrice', previousValue: '100', newValue: '101.25' },
      { field: 'commission', previousValue: '0', newValue: '3.1' },
      { field: 'remark', previousValue: '', newValue: 'admin adjust' }
    ]
  })
  assert.deepEqual(spec, {
    supported: true,
    url: '/api/trade-core/trade/bagOrder/update',
    data: {
      id: '10002',
      startPrice: '101.25',
      handlingFees: '3.1',
      remark: 'admin adjust',
      stopLoss: '90',
      takeProfit: '120'
    }
  })
})

test('pending order limit/volume/SL/TP edit maps to /api/trade-core/coreApi/orders/orderEdit', () => {
  const spec = buildOrderUpdateRequest({
    id: '20001',
    entityType: 'order',
    requestPrice: '1.0850',
    volume: '1.0',
    stopLoss: '1.0800',
    takeProfit: '1.0950',
    auditDiffs: [
      { field: 'requestPrice', previousValue: '1.0840', newValue: '1.0850' },
      { field: 'volume', previousValue: '0.5', newValue: '1.0' }
    ]
  })
  assert.deepEqual(spec, {
    supported: true,
    url: '/api/trade-core/coreApi/orders/orderEdit',
    data: {
      orderId: '20001',
      limitPrice: '1.0850',
      orderVolume: '1.0',
      stopLoss: '1.0800',
      takeProfit: '1.0950'
    }
  })
})

test('deal edit maps to /api/trade-core/trade/tradeRecords/update with TradeRecordsEntity fields', () => {
  const spec = buildOrderUpdateRequest({
    id: '30001',
    entityType: 'deal',
    dealDirection: 'OUT',
    requestPrice: '2000.1',
    openPrice: '2000.2',
    volume: '0.5',
    commission: '1.5',
    swap: '-0.3',
    remark: 'deal fix',
    auditDiffs: [
      { field: 'openPrice', previousValue: '2000.0', newValue: '2000.2' },
      { field: 'swap', previousValue: '0', newValue: '-0.3' },
      { field: 'remark', previousValue: '', newValue: 'deal fix' }
    ]
  })
  assert.deepEqual(spec, {
    supported: true,
    url: '/api/trade-core/trade/tradeRecords/update',
    data: {
      id: '30001',
      tradePrice: '2000.2',
      interestFees: '-0.3',
      remark: 'deal fix'
    }
  })
})

test('execution edits follow the same entry and exit prices as the history table', () => {
  const values = { id: '9', entityType: 'deal', openPrice: '48588.525' }
  assert.deepEqual(buildOrderUpdateRequest({ ...values, dealDirection: 'IN' }).data, { id: '9', startPrice: '48588.525' })
  for (const dealDirection of ['OUT', 'IN_OUT']) {
    assert.deepEqual(buildOrderUpdateRequest({ ...values, dealDirection }).data, { id: '9', tradePrice: '48588.525' })
  }
  assert.equal(buildOrderUpdateRequest(values).supported, false)
  assert.equal(buildOrderUpdateRequest({ ...values, dealDirection: 'IN', openPrice: '' }).supported, false)
})

test('a request price belongs to the order and cannot overwrite a deal cost basis', () => {
  const input = { id: '9', entityType: 'deal', dealDirection: 'OUT', requestPrice: '234.00' }
  assert.equal(buildOrderUpdateRequest(input).supported, false)
  const note = buildOrderUpdateRequest({ ...input, remark: 'demo', auditDiffs: [{ field: 'remark', previousValue: '', newValue: 'demo' }] })
  assert.deepEqual(note.data, { id: '9', remark: 'demo' })
})

test('unsupported fields return explicit unsupported response instead of calling non-existent endpoint', () => {
  const spec = buildOrderUpdateRequest({
    id: '10003',
    entityType: 'position',
    marginRate: '1.2',
    auditDiffs: [{ field: 'marginRate', previousValue: '1.0', newValue: '1.2' }]
  })
  assert.equal(spec.supported, false)
  assert.deepEqual(spec.unsupportedFields, ['marginRate'])
})
