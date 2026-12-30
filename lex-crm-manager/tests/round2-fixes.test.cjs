const assert = require('node:assert/strict')
const Module = require('node:module')
const test = require('node:test')

require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' }
})

const origLoad = Module._load
Module._load = function (name, ...args) {
  if (name === '@umijs/max') return { FormattedMessage: ({ id }) => id }
  return origLoad.call(this, name, ...args)
}

const { parseLevelModeList } = require('../src/services/api/agent/settings/levelMode')
const { buildPositionSlTpPayload, buildPendingModifyPayloads } = require('../src/pages/admin/order/quickModify')

test('parseLevelModeList safely normalizes strings, arrays, empty objects, and nullish values', () => {
  assert.deepEqual(parseLevelModeList('single,multiple'), ['single', 'multiple'])
  assert.deepEqual(parseLevelModeList(' single , , multiple '), ['single', 'multiple'])
  assert.deepEqual(parseLevelModeList(['single', 'multiple']), ['single', 'multiple'])
  assert.deepEqual(parseLevelModeList({}), [])
  assert.deepEqual(parseLevelModeList(null), [])
  assert.deepEqual(parseLevelModeList(undefined), [])
  assert.deepEqual(parseLevelModeList(123), [])
})

test('buildPositionSlTpPayload preserves existing SL/TP when fields are left blank', () => {
  const pos = { id: '1842912534792318977', stopLoss: '95.5', takeProfit: '120.0' }
  assert.deepEqual(buildPositionSlTpPayload(pos, { stopLoss: '96.0', takeProfit: '' }), {
    bagOrderId: '1842912534792318977',
    stopLoss: '96.0',
    takeProfit: '120.0'
  })
  assert.deepEqual(buildPositionSlTpPayload(pos, { stopLoss: '', takeProfit: '125.0' }), {
    bagOrderId: '1842912534792318977',
    stopLoss: '95.5',
    takeProfit: '125.0'
  })
  // Unset (-1) sentinel stays undefined when blank
  assert.deepEqual(buildPositionSlTpPayload({ id: '2', stopLoss: -1, takeProfit: -1 }, { stopLoss: '90', takeProfit: '' }), {
    bagOrderId: '2',
    stopLoss: '90',
    takeProfit: undefined
  })
})

test('buildPendingModifyPayloads preserves orderVolume and separates metadata edits from orderEdit', () => {
  const order = {
    id: '1842912534792318988',
    limitPrice: '1.0850',
    orderVolume: '1.50',
    stopLoss: '1.0800',
    takeProfit: -1,
    expirationTime: '2026-12-31 00:00:00',
    remark: 'old'
  }
  const result = buildPendingModifyPayloads(order, {
    limitPrice: '1.0860',
    stopLoss: '',
    takeProfit: '1.0950',
    expirationTime: '2026-12-31 12:00:00',
    remark: 'updated'
  })
  assert.deepEqual(result.orderEditPayload, {
    orderId: '1842912534792318988',
    limitPrice: '1.0860',
    orderVolume: '1.50',
    stopLoss: 0,
    takeProfit: '1.0950'
  })
  assert.deepEqual(result.metadataPayload, {
    id: '1842912534792318988',
    expirationTime: '2026-12-31 12:00:00',
    remark: 'updated'
  })

  const noMeta = buildPendingModifyPayloads(order, {
    limitPrice: '1.0860',
    stopLoss: '1.0800',
    takeProfit: '',
    expirationTime: '2026-12-31 00:00:00',
    remark: 'old'
  })
  assert.equal(noMeta.metadataPayload, null)
})
