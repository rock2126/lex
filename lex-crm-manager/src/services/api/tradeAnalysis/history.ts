import Big from 'big.js'

import type { AccountRankRecord, DailyTradeTrendRow, SymbolTradeStatRow } from './types'

export interface Deal {
  id: string
  tradeAccountId: string
  groupCode?: string
  symbol: string
  createTime: string
  tradingVolume: string
  profit?: string
  handlingFees?: string
  interestFees?: string
}

function aggregate() {
  return {
    tradeCount: 0,
    tradingVolume: '0',
    profit: '0',
    handlingFees: '0',
    interestFees: '0',
    winCount: 0,
    lossCount: 0,
    grossWin: '0',
    grossLoss: '0'
  }
}

export function summarizeDeals(records: Deal[]) {
  const byDay = new Map<string, DailyTradeTrendRow>()
  const byAccount = new Map<string, AccountRankRecord>()
  const bySymbol = new Map<string, SymbolTradeStatRow>()
  const accounts = new Map<string, Set<string>>()
  for (const deal of records) {
    const accountId = String(deal.tradeAccountId ?? '')
    const date = deal.createTime?.slice(0, 10)
    const { symbol } = deal
    if (!accountId || !symbol || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid deal')
    const day = byDay.get(date) ?? { ...aggregate(), date, netDeposit: '0', netEquity: '0', totalPnl: '0' }
    const account = byAccount.get(accountId) ?? { ...aggregate(), accountId, accountGroupCode: deal.groupCode }
    const stats = bySymbol.get(symbol) ?? { ...aggregate(), symbol, personCount: 0 }
    const profit = new Big(deal.profit ?? 0)
    for (const group of [day, account, stats]) {
      group.tradeCount++
      group.tradingVolume = new Big(group.tradingVolume).plus(deal.tradingVolume).toFixed()
      group.profit = new Big(group.profit).plus(profit).toFixed()
    }
    for (const group of [day, account]) {
      group.handlingFees = new Big(group.handlingFees ?? 0).plus(deal.handlingFees ?? 0).toFixed()
      group.interestFees = new Big(group.interestFees ?? 0).plus(deal.interestFees ?? 0).toFixed()
    }
    day.totalPnl = new Big(day.profit).plus(day.handlingFees).plus(day.interestFees).toFixed()
    if (profit.gt(0)) {
      account.winCount = (account.winCount ?? 0) + 1
      account.grossWin = new Big(account.grossWin ?? 0).plus(profit).toFixed()
    } else if (profit.lt(0)) {
      account.lossCount = (account.lossCount ?? 0) + 1
      account.grossLoss = new Big(account.grossLoss ?? 0).minus(profit).toFixed()
    }
    const traders = accounts.get(symbol) ?? new Set<string>()
    traders.add(accountId)
    accounts.set(symbol, traders)
    stats.personCount = traders.size
    bySymbol.set(symbol, stats)
    byAccount.set(accountId, account)
    byDay.set(date, day)
  }
  const symbols = Array.from(bySymbol.values()).sort((a, b) => new Big(b.profit).cmp(a.profit))
  return {
    trends: Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date)),
    ranks: Array.from(byAccount.values()).sort((a, b) => new Big(b.profit).cmp(a.profit)),
    symbols,
    winners: symbols.filter((s) => new Big(s.profit).gt(0)),
    losers: symbols.filter((s) => new Big(s.profit).lt(0)).reverse()
  }
}
