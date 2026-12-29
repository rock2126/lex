import { FormattedMessage } from '@umijs/max'
import Big from 'big.js'
import { observer } from 'mobx-react'

import StatisticCardComp from '@/components/Admin/StatisticCard'
import { useStores } from '@/context/mobxProvider'

type IProps = {
  initialValues: Account.AccountPageListItem
}

function StatisticCard({ initialValues }: IProps) {
  const { trade } = useStores()
  const { money, used, freeMargin, equity, totalProfit } = trade.getAccountSummary(initialValues)
  const currency = initialValues.currencyUnit
  const amount = (id: string, value?: Big) => {
    const label = (
      <div>
        <FormattedMessage id={id} /> {currency}
      </div>
    )
    if (!value) return { label, value: '--' }
    const [whole, fraction] = value.toFixed(initialValues.currencyDecimal ?? 2, Big.roundHalfUp).split('.')
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    return {
      label,
      value: fraction ? `${grouped}.${fraction}` : grouped
    }
  }

  return (
    <StatisticCardComp
      subCardProps={{ style: { width: 'auto', height: 60 }, ghost: false }}
      cardProps={{ bordered: true, bodyStyle: { overflowX: 'initial' } }}
      items={[
        { label: <FormattedMessage id="mt.jiaoyizhanghao" />, value: initialValues.id },
        amount('mt.zhanghuyue', money),
        amount('mt.keyong', freeMargin),
        amount('mt.zanyong', used),
        amount('mt.jingzhi', equity),
        amount('mt.fudongyingkui', totalProfit)
      ]}
    />
  )
}

export default observer(StatisticCard)
