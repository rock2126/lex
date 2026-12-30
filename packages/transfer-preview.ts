type TransferMethod = {
  exchangeRate?: number
  userExchangeDifferencePercentage?: number
  userTradePercentageFee?: number
  userSingleFixedFee?: number
  userSingleLeastFee?: number
}

export function countHandingFee(value: number, method?: TransferMethod) {
  if (!method) return 0
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0) return 0
  const variable = amount * (method.userTradePercentageFee || 0) * 0.01
  return Math.max(method.userSingleLeastFee || 0, (variable + (method.userSingleFixedFee || 0)) || 0)
}

function resolvedExchangeRate(method?: TransferMethod) {
  if (!method) return 0
  if (method.exchangeRate === undefined || method.exchangeRate === null) return 1
  const rate = Number(method.exchangeRate)
  return Number.isFinite(rate) && rate > 0 ? rate : 0
}

export function depositExchangeRate(method?: TransferMethod) {
  if (!method) return 0
  return resolvedExchangeRate(method) * (1 + (method.userExchangeDifferencePercentage || 0) * 0.01)
}

export function withdrawExchangeRate(method?: TransferMethod) {
  if (!method) return 0
  return resolvedExchangeRate(method) * (1 - (method.userExchangeDifferencePercentage || 0) * 0.01)
}

export function createTransferPreview<T>(precision: number, formatAmount: (amount: number) => T) {
  function transferHandlingFee(value: number, method?: TransferMethod) {
    return method ? formatAmount(countHandingFee(value, method)) : 0
  }

  function depositTransferCurr(value: number, method?: TransferMethod) {
    if (!method) return 0
    const amount = Number(value)
    if (!Number.isFinite(amount) || amount <= 0) return formatAmount(0)
    return formatAmount((amount + countHandingFee(amount, method)) * depositExchangeRate(method))
  }

  function withdrawCountTransferCurr(value: number, method?: TransferMethod) {
    if (!method) return 0
    const amount = Number(value)
    if (!Number.isFinite(amount) || amount <= 0) return 0
    const net = Math.max(0, (amount - countHandingFee(amount, method)) * withdrawExchangeRate(method))
    return Number(net.toFixed(precision))
  }

  function withdrawTransferCurr(value: number, method?: TransferMethod) {
    return formatAmount(withdrawCountTransferCurr(value, method))
  }

  return { transferHandlingFee, depositTransferCurr, withdrawCountTransferCurr, withdrawTransferCurr }
}

export function formatBankCard(card: string) {
  return card.replace(/\s/g, '').replace(/(\d{4})(?=\d)/g, '$1-')
}
