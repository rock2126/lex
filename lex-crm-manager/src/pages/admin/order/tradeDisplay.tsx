import { FormattedMessage } from '@umijs/max'
import Big from 'big.js'
import classNames from 'classnames'

import { calculateTotalPnl, isMarketOrderType } from './model'

type Decimal = number | string | null | undefined

function decimal(value: Decimal) {
  if (value === null || value === undefined || value === '') return undefined
  try {
    return new Big(value)
  } catch {
    return undefined
  }
}

// Optional prices are positive. Keep the original decimal string for edit forms.
export function priceValue<T extends Decimal>(value: T) {
  return value !== null && value !== undefined && decimal(value)?.gt(0) ? value : undefined
}

export function displayPrice(value: Decimal) {
  return priceValue(value) ?? '--'
}

// Trade records store the entry fill in startPrice. On an exit that field is the position's cost basis.
export function dealPrice(row: { inOut?: string; startPrice?: Decimal; tradePrice?: Decimal }) {
  const execution = priceValue(row.tradePrice)
  return row.inOut === 'IN' ? priceValue(row.startPrice) ?? execution : execution
}

export function requestPrice(row: Pick<Order.OrderPageListItem, 'limitPrice' | 'requestPrice'>) {
  return priceValue(row.limitPrice) ?? priceValue(row.requestPrice)
}

export function dealRequestPrice(row: { requestPrice?: Decimal }, order?: Pick<Order.OrderPageListItem, 'limitPrice' | 'requestPrice'>) {
  return priceValue(row.requestPrice) ?? (order && requestPrice(order))
}

export function renderRequestPrice(row: Pick<Order.OrderPageListItem, 'type' | 'limitPrice' | 'requestPrice'>) {
  return requestPrice(row) ?? (isMarketOrderType(row.type) ? <FormattedMessage id="mt.shijia" /> : '--')
}

export function currencyScale(row?: object) {
  const scale = row && 'currencyDecimal' in row ? row.currencyDecimal : undefined
  return typeof scale === 'number' && Number.isInteger(scale) && scale >= 0 ? scale : 2
}

export function formatTradeAmount(value: Decimal, scale = 2) {
  return decimal(value)?.round(scale, Big.roundHalfUp).toFixed(scale) ?? '--'
}

export function renderTradeAmount(value: Decimal, scale = 2) {
  const amount = formatTradeAmount(value, scale)
  if (amount === '--') return amount
  const sign = new Big(amount).cmp(0)
  return (
    <span className={classNames('font-semibold', sign > 0 ? 'text-green' : sign < 0 ? 'text-red' : '')}>
      {sign > 0 ? '+' + amount : amount}
    </span>
  )
}

type ProfitRow = {
  profit?: Decimal
  inOut?: string
  status?: string
  currentQuote?: Order.BgaOrderPageListItem['currentQuote']
  handlingFees?: Decimal
  interestFees?: Decimal
  accountDetail?: Order.OrderAccountDetail
}

export function dealProfit(row: ProfitRow) {
  return row.inOut === 'OUT' || row.inOut === 'IN_OUT' ? row.profit : undefined
}

export function positionProfit(row: ProfitRow) {
  return row.status === 'FINISH' || row.status === 'CLOSED' || row.currentQuote ? row.profit : undefined
}

export function totalPnl(row: ProfitRow, profit: Decimal) {
  if (row.status === 'BAG' && row.currentQuote) return formatTradeAmount(profit, currencyScale(row.accountDetail ?? row))
  if ((profit ?? row.handlingFees ?? row.interestFees ?? null) === null) return undefined
  return calculateTotalPnl(profit, row.handlingFees, row.interestFees, currencyScale(row.accountDetail ?? row))
}
