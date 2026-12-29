import { observer } from 'mobx-react'

import { useStores } from '@/context/mobxProvider'
import { currencyScale, renderTradeAmount } from '@/pages/admin/order/tradeDisplay'
import { cn } from '@/utils/cn'

type IProps = {
  item: Order.BgaOrderPageListItem
  /**是否展示收益率 */
  showYieldRate?: boolean
}

// 浮动盈亏、收益率
function ProfitYieldRate({ item, showYieldRate = true }: IProps) {
  const { trade } = useStores()
  if (!item.symbol) return null
  const profit = trade.getPositionNetProfit(item)
  if (!profit) return <span className="!text-[13px]">--</span>
  const scale = currencyScale(trade.currentAccountInfo)
  const color = profit.gt(0) ? 'text-green' : profit.lt(0) ? 'text-red' : ''
  const margin = item.orderMargin
  const yieldRate = margin && Number(margin) > 0 ? profit.div(margin).times(100) : undefined

  return (
    <div className="flex flex-col">
      <div>
        {renderTradeAmount(profit.toFixed(), scale)} {trade.currentAccountInfo.currencyUnit}
      </div>
      {showYieldRate && yieldRate && !yieldRate.eq(0) && (
        <div className={cn('!text-xs font-pf-bold', color)}>
          ({yieldRate.gt(0) ? '+' : ''}
          {yieldRate.toFixed(scale)}%)
        </div>
      )}
    </div>
  )
}
export default observer(ProfitYieldRate)
