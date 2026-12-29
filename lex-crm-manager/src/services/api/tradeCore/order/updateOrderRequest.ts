export type OrderUpdateRequestSpec =
  | {
      supported: true
      url:
        | '/api/trade-core/coreApi/orders/stopProfitLoss'
        | '/api/trade-core/coreApi/orders/orderEdit'
        | '/api/trade-core/trade/bagOrder/update'
        | '/api/trade-core/trade/orders/update'
        | '/api/trade-core/trade/tradeRecords/update'
      data: Record<string, unknown>
    }
  | {
      supported: false
      unsupportedFields: string[]
      msg: string
    }

const POSITION_SL_TP_FIELDS = new Set(['stopLoss', 'takeProfit'])
const ORDER_EDIT_FIELDS = new Set(['requestPrice', 'volume', 'stopLoss', 'takeProfit'])

const POSITION_ADMIN_FIELDS = new Set(['openPrice', 'volume', 'stopLoss', 'takeProfit', 'commission', 'swap', 'remark'])
const ORDER_ADMIN_FIELDS = new Set(['requestPrice', 'openPrice', 'volume', 'stopLoss', 'takeProfit', 'commission', 'remark'])
const DEAL_ADMIN_FIELDS = new Set(['openPrice', 'volume', 'commission', 'swap', 'remark'])

function hasValue(val: unknown): boolean {
  return val !== undefined && val !== null && String(val).trim() !== ''
}

function normalizeClearablePrice(val: unknown): string | number | undefined {
  if (val === undefined || val === null) return undefined
  const trimmed = String(val).trim()
  return trimmed === '' ? 0 : trimmed
}

function getChangedFields(body: Order.UpdateOrder): string[] {
  if (Array.isArray(body.auditDiffs) && body.auditDiffs.length > 0) {
    return body.auditDiffs.map((d) => d.field).filter(Boolean)
  }
  const inferred: string[] = []
  const keys: Array<keyof Order.UpdateOrder> = [
    'orderType',
    'requestPrice',
    'openPrice',
    'volume',
    'outVolume',
    'stopLoss',
    'takeProfit',
    'commission',
    'swap',
    'cancelTime',
    'cancelPrice',
    'marginRate',
    'profitRate',
    'remark'
  ]
  for (const key of keys) {
    if (body[key] !== undefined) {
      inferred.push(key)
    }
  }
  return inferred
}

export function buildOrderUpdateRequest(body: Order.UpdateOrder): OrderUpdateRequestSpec {
  const entityType = body.entityType || 'position'
  const changedFields = getChangedFields(body)

  if (entityType === 'position') {
    if (changedFields.length > 0 && changedFields.every((f) => POSITION_SL_TP_FIELDS.has(f))) {
      const data: Record<string, unknown> = { bagOrderId: body.id }
      if (body.stopLoss !== undefined) data.stopLoss = normalizeClearablePrice(body.stopLoss)
      if (body.takeProfit !== undefined) data.takeProfit = normalizeClearablePrice(body.takeProfit)
      return {
        supported: true,
        url: '/api/trade-core/coreApi/orders/stopProfitLoss',
        data
      }
    }

    const unsupported = changedFields.filter((f) => !POSITION_ADMIN_FIELDS.has(f))
    if (unsupported.length > 0) {
      return {
        supported: false,
        unsupportedFields: unsupported,
        msg: `Unsupported position field(s) for backend update: ${unsupported.join(', ')}`
      }
    }

    const data: Record<string, unknown> = { id: body.id }
    if (changedFields.includes('openPrice') && hasValue(body.openPrice)) data.startPrice = body.openPrice
    if (changedFields.includes('volume') && hasValue(body.volume)) data.orderVolume = body.volume
    if (changedFields.includes('commission') && hasValue(body.commission)) data.handlingFees = body.commission
    if (changedFields.includes('swap') && hasValue(body.swap)) data.interestFees = body.swap
    if (changedFields.includes('remark') && body.remark !== undefined) data.remark = body.remark
    if (body.stopLoss !== undefined && hasValue(body.stopLoss)) data.stopLoss = body.stopLoss
    else if (changedFields.includes('stopLoss')) data.stopLoss = 0
    if (body.takeProfit !== undefined && hasValue(body.takeProfit)) data.takeProfit = body.takeProfit
    else if (changedFields.includes('takeProfit')) data.takeProfit = 0

    return {
      supported: true,
      url: '/api/trade-core/trade/bagOrder/update',
      data
    }
  }

  if (entityType === 'order') {
    if (changedFields.length > 0 && changedFields.every((f) => ORDER_EDIT_FIELDS.has(f))) {
      const data: Record<string, unknown> = { orderId: body.id }
      if (hasValue(body.requestPrice)) data.limitPrice = body.requestPrice
      if (hasValue(body.volume)) data.orderVolume = body.volume
      if (body.stopLoss !== undefined) data.stopLoss = normalizeClearablePrice(body.stopLoss)
      if (body.takeProfit !== undefined) data.takeProfit = normalizeClearablePrice(body.takeProfit)
      return {
        supported: true,
        url: '/api/trade-core/coreApi/orders/orderEdit',
        data
      }
    }

    const unsupported = changedFields.filter((f) => !ORDER_ADMIN_FIELDS.has(f))
    if (unsupported.length > 0) {
      return {
        supported: false,
        unsupportedFields: unsupported,
        msg: `Unsupported order field(s) for backend update: ${unsupported.join(', ')}`
      }
    }

    const data: Record<string, unknown> = { id: body.id }
    if (changedFields.includes('requestPrice') && hasValue(body.requestPrice)) data.limitPrice = body.requestPrice
    if (changedFields.includes('openPrice') && hasValue(body.openPrice)) data.tradePrice = body.openPrice
    if (changedFields.includes('volume') && hasValue(body.volume)) data.orderVolume = body.volume
    if (changedFields.includes('commission') && hasValue(body.commission)) data.handlingFees = body.commission
    if (changedFields.includes('remark') && body.remark !== undefined) data.remark = body.remark
    if (body.stopLoss !== undefined && hasValue(body.stopLoss)) data.stopLoss = body.stopLoss
    else if (changedFields.includes('stopLoss')) data.stopLoss = 0
    if (body.takeProfit !== undefined && hasValue(body.takeProfit)) data.takeProfit = body.takeProfit
    else if (changedFields.includes('takeProfit')) data.takeProfit = 0

    return {
      supported: true,
      url: '/api/trade-core/trade/orders/update',
      data
    }
  }

  const unsupported = changedFields.filter((f) => !DEAL_ADMIN_FIELDS.has(f))
  if (unsupported.length > 0) {
    return {
      supported: false,
      unsupportedFields: unsupported,
      msg: `Unsupported deal field(s) for backend update: ${unsupported.join(', ')}`
    }
  }

  const data: Record<string, unknown> = { id: body.id }
  if (changedFields.includes('openPrice')) {
    const direction = body.dealDirection
    if (!hasValue(body.openPrice) || (direction !== 'IN' && direction !== 'OUT' && direction !== 'IN_OUT')) {
      return { supported: false, unsupportedFields: ['openPrice'], msg: 'A deal price requires a price and an execution direction.' }
    }
    data[direction === 'IN' ? 'startPrice' : 'tradePrice'] = body.openPrice
  }
  if (changedFields.includes('volume') && hasValue(body.volume)) data.tradingVolume = body.volume
  if (changedFields.includes('commission') && hasValue(body.commission)) data.handlingFees = body.commission
  if (changedFields.includes('swap') && hasValue(body.swap)) data.interestFees = body.swap
  if (changedFields.includes('remark') && body.remark !== undefined) data.remark = body.remark

  return {
    supported: true,
    url: '/api/trade-core/trade/tradeRecords/update',
    data
  }
}
