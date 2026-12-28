import Big from 'big.js'

import type { PendingOrder } from '@/services/api/tradeAnalysis/pending'

function emptySide() {
  return { count: 0, volume: '0' }
}

function addOrder(side: ReturnType<typeof emptySide>, order: PendingOrder) {
  side.count++
  side.volume = new Big(side.volume).plus(order.remaining).toFixed()
}

function emptySummary() {
  return { BUY: emptySide(), SELL: emptySide(), total: emptySide(), stopCount: 0 }
}

export function summarizePending(orders: PendingOrder[]) {
  const totals = emptySummary()
  const bySymbol = new Map<string, typeof totals>()
  for (const order of orders) {
    const summary = bySymbol.get(order.symbol) ?? emptySummary()
    bySymbol.set(order.symbol, summary)
    for (const row of [summary, totals]) {
      addOrder(row[order.side], order)
      addOrder(row.total, order)
      if (order.kind === 'stop') row.stopCount++
    }
  }
  const symbols = Array.from(bySymbol, ([symbol, row]) => ({ symbol, ...row })).sort((a, b) => b.total.count - a.total.count)
  return { totals, symbols }
}

export type SymbolSummary = ReturnType<typeof summarizePending>['symbols'][number]

export function buildOrderBook(orders: PendingOrder[], symbol: string, kind: PendingOrder['kind']) {
  const sides = {
    BUY: new Map<string, ReturnType<typeof emptySide>>(),
    SELL: new Map<string, ReturnType<typeof emptySide>>()
  }
  for (const order of orders) {
    if (order.symbol !== symbol || order.kind !== kind) continue
    const side = sides[order.side]
    const level = side.get(order.price) ?? emptySide()
    addOrder(level, order)
    side.set(order.price, level)
  }

  function levels(side: PendingOrder['side']) {
    const ascending = kind === 'limit' ? side === 'SELL' : side === 'BUY'
    const prices = Array.from(sides[side], ([price, row]) => ({ price, ...row }))
    prices.sort((a, b) => new Big(a.price).cmp(b.price) * (ascending ? 1 : -1))
    let cumulative = new Big(0)
    return prices.map((row) => {
      cumulative = cumulative.plus(row.volume)
      return { ...row, cumulative: cumulative.toFixed() }
    })
  }

  const buys = levels('BUY')
  const sells = levels('SELL')
  const buyVolume = buys.at(-1)?.cumulative ?? '0'
  const sellVolume = sells.at(-1)?.cumulative ?? '0'
  return { buys, sells, maxVolume: new Big(buyVolume).gte(sellVolume) ? buyVolume : sellVolume }
}

export type PriceLevel = ReturnType<typeof buildOrderBook>['buys'][number]
