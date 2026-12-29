import assert from 'node:assert/strict'
import test from 'node:test'

import { formatRequestPrice } from '../src/utils/orderRequestPrice.ts'
import { marketRequestPrice } from '../src/utils/quotePrices.ts'

const now = 1800000000000
const live = { buy: '1547.56', sell: '1549.97', id: now }
const quote = { orderPriceData: live, ask: '1549.97', bid: '1547.56', symbolConf: { quotationDelay: 5 } }
const format = (price, opts) => Number(price).toFixed(opts.precision)

test('snapshot selects the visible side of the submitted order, including the reverse side on close', () => {
  assert.equal(marketRequestPrice(quote, 'BUY', now), '1549.97')
  assert.equal(marketRequestPrice(quote, 'SELL', now), '1547.56')
  assert.equal(marketRequestPrice(quote, undefined, now), undefined)
  assert.equal(marketRequestPrice(quote, 'BUY', now + 5000), undefined)
  assert.equal(marketRequestPrice({ ...quote, orderPriceData: undefined }, 'BUY', now), undefined)
})

test('history preserves the request even if the execution differs and never fabricates historical prices', () => {
  const order = { type: 'MARKET_ORDER', requestPrice: '1549.97', tradePrice: '1550.22', symbolDecimal: 2 }
  assert.equal(formatRequestPrice(order, format), '1549.97')
  for (const requestPrice of [undefined, null, '', '0.00', -1, 'bad']) {
    assert.equal(formatRequestPrice({ ...order, requestPrice }, assert.fail), '--')
  }
})

test('limit and stop orders retain their own requested prices at instrument precision', () => {
  for (const type of ['LIMIT_BUY_ORDER', 'STOP_LOSS_MARKET_SELL_ORDER', 'TAKE_PROFIT_ORDER']) {
    const order = { type, limitPrice: '1.06789', requestPrice: '1.23', symbolDecimal: 5 }
    assert.equal(formatRequestPrice(order, format), '1.06789')
    assert.equal(formatRequestPrice({ ...order, limitPrice: null }, assert.fail), '--')
  }
})
