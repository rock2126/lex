import { priceValue } from './tradeDisplay'

export function buildPositionSlTpPayload(
  pos: { id?: string | number; stopLoss?: string | number | null; takeProfit?: string | number | null },
  values: { stopLoss?: string; takeProfit?: string }
): Order.ModifyStopProfitLossParams {
  const nextSl = values.stopLoss?.trim()
  const nextTp = values.takeProfit?.trim()
  const existingSl = priceValue(pos.stopLoss)
  const existingTp = priceValue(pos.takeProfit)

  return {
    bagOrderId: String(pos.id ?? ''),
    stopLoss: nextSl ? nextSl : existingSl !== undefined ? String(existingSl) : undefined,
    takeProfit: nextTp ? nextTp : existingTp !== undefined ? String(existingTp) : undefined
  }
}

export function buildPendingModifyPayloads(
  editingOrder: {
    id?: string | number
    limitPrice?: string | number | null
    orderVolume?: string | number | null
    stopLoss?: string | number | null
    takeProfit?: string | number | null
    expirationTime?: string | null
    remark?: string | null
  },
  values: {
    limitPrice?: string
    stopLoss?: string
    takeProfit?: string
    expirationTime?: string | null
    remark?: string
  }
) {
  const nextLimit = values.limitPrice?.trim()
  const existingLimit = priceValue(editingOrder.limitPrice)
  const nextSl = values.stopLoss?.trim()
  const nextTp = values.takeProfit?.trim()
  const existingSl = priceValue(editingOrder.stopLoss)
  const existingTp = priceValue(editingOrder.takeProfit)

  const orderEditPayload: {
    orderId: string
    limitPrice?: string | number
    orderVolume?: string | number
    stopLoss?: string | number
    takeProfit?: string | number
  } = {
    orderId: String(editingOrder.id ?? ''),
    limitPrice: nextLimit ? nextLimit : existingLimit !== undefined ? String(existingLimit) : undefined,
    orderVolume: editingOrder.orderVolume !== undefined && editingOrder.orderVolume !== null ? editingOrder.orderVolume : undefined,
    stopLoss: nextSl ? nextSl : existingSl !== undefined ? 0 : undefined,
    takeProfit: nextTp ? nextTp : existingTp !== undefined ? 0 : undefined
  }

  const nextExpiration = values.expirationTime?.trim() || ''
  const prevExpiration = editingOrder.expirationTime ? String(editingOrder.expirationTime).trim() : ''
  const nextRemark = values.remark?.trim() ?? ''
  const prevRemark = editingOrder.remark ? String(editingOrder.remark).trim() : ''

  const metadataPatch: Record<string, unknown> = {}
  if (nextExpiration && nextExpiration !== prevExpiration) {
    metadataPatch.expirationTime = nextExpiration
  }
  if (nextRemark !== prevRemark) {
    metadataPatch.remark = nextRemark
  }

  return {
    orderEditPayload,
    metadataPayload: Object.keys(metadataPatch).length > 0 ? { id: String(editingOrder.id ?? ''), ...metadataPatch } : null
  }
}
