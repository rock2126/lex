import assert from 'node:assert/strict'
import test from 'node:test'

import { formatStopPrice, isValidStopPrice, normalizeStopPriceInput } from '../src/utils/stopPrice.ts'

test('unset and non-positive stop prices (-1, 0, empty, NaN) are treated as absent', () => {
  for (const invalid of [-1, '-1', -1.0, '-1.00000', -0.01, 0, '0', '0.00', '', null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isValidStopPrice(invalid), false, `expected ${String(invalid)} to be invalid`)
    assert.equal(normalizeStopPriceInput(invalid), '')
    assert.equal(formatStopPrice(invalid, (v) => Number(v).toFixed(5)), '--')
  }
})

test('positive stop prices preserve formatting and modal input values', () => {
  assert.equal(isValidStopPrice(1.08525), true)
  assert.equal(isValidStopPrice('95000.5'), true)
  assert.equal(normalizeStopPriceInput(1.08525), 1.08525)
  assert.equal(normalizeStopPriceInput('95000.5'), '95000.5')
  assert.equal(formatStopPrice(1.08525, (v) => Number(v).toFixed(5)), '1.08525')
  assert.equal(formatStopPrice('95000.5', (v) => Number(v).toFixed(2)), '95000.50')
})
