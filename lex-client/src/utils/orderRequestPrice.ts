export function formatRequestPrice(
  order: Pick<Order.OrderPageListItem | Order.OrderDetailListItem, 'type' | 'limitPrice' | 'requestPrice' | 'symbolDecimal'>,
  format: (price: string | number, options: { precision?: number }) => string | number
) {
  const price = order.type === 'MARKET_ORDER' ? order.requestPrice : order.limitPrice
  if (price === undefined || price === null || !Number.isFinite(Number(price)) || Number(price) <= 0) return '--'
  return format(price, { precision: order.symbolDecimal })
}
