import Big from 'big.js'
import { observer } from 'mobx-react'

import { useStores } from '@/context/mobxProvider'
import { currencyScale, renderTradeAmount } from '@/pages/admin/order/tradeDisplay'
import { cn } from '@/utils/cn'

import { IPositionItem } from '..'

type IProps = {
  childrenList?: IPositionItem[]
}

// 浮动盈亏、收益率
function RowTotalProfitYieldRate({ childrenList = [] }: IProps) {
  const { trade } = useStores()
  const precision = currencyScale(trade.currentAccountInfo)
  if (!childrenList.length) return '--'
  let totalProfit = new Big(0)
  let totalOrderMargin = new Big(0)
  for (const item of childrenList) {
    const profit = trade.getPositionNetProfit(item)
    if (profit === null || profit === undefined) return '--'
    totalProfit = totalProfit.plus(profit)
    totalOrderMargin = totalOrderMargin.plus(item.orderMargin || 0)
  }

  const yieldRate = totalOrderMargin.gt(0) ? totalProfit.div(totalOrderMargin).times(100) : undefined
  return (
    <div className="flex flex-col">
      <div>
        {renderTradeAmount(totalProfit.toString(), precision)} {trade.currentAccountInfo.currencyUnit}
      </div>
      {yieldRate && !yieldRate.eq(0) && (
        <div className={cn('!text-xs font-pf-bold', yieldRate.gt(0) ? 'text-green' : 'text-red')}>
          ({yieldRate.gt(0) ? '+' : ''}
          {yieldRate.toFixed(precision)}%)
        </div>
      )}
    </div>
  )
}
export default observer(RowTotalProfitYieldRate)
