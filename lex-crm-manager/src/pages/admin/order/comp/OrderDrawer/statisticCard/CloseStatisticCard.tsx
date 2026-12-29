import { ProCard } from '@ant-design/pro-components'
import { FormattedMessage } from '@umijs/max'

import StatisticCard from '@/components/Admin/StatisticCard'

import { currencyScale, dealPrice, dealProfit, displayPrice, formatTradeAmount, renderTradeAmount } from '../../../tradeDisplay'
import { OrderInfo } from '..'

type IProps = {
  info: OrderInfo
}

export default function SymbolCard({ info, ...res }: IProps) {
  const scale = currencyScale(info.accountDetail ?? info)
  return (
    <ProCard direction="column" bordered={true} ghost layout="center" {...res}>
      <StatisticCard
        subCardProps={{ style: { width: 'auto', height: 66 }, ghost: false }}
        cardProps={{ bordered: false, bodyStyle: { overflowX: 'initial' } }}
        needFormatValue
        items={[
          {
            label: <FormattedMessage id="mt.kaicangjia" />,
            value: displayPrice(info.startPrice),
            noFormatValue: true
          },
          {
            label: <FormattedMessage id="mt.chengjiaojia" />,
            value: displayPrice(dealPrice(info)),
            noFormatValue: true
          },
          {
            label: <FormattedMessage id="mt.jiaoyiliang" />,
            value: info.tradingVolume
          }
        ]}
      />
      <StatisticCard
        subCardProps={{ style: { width: 'auto', height: 66 }, ghost: false }}
        cardProps={{ bordered: false, bodyStyle: { overflowX: 'initial' } }}
        needFormatValue
        items={[
          {
            label: <FormattedMessage id="mt.shouxufei" />,
            value: formatTradeAmount(info.handlingFees, scale),
            noFormatValue: true
          },
          {
            label: <FormattedMessage id="mt.kucunfei" />,
            value: formatTradeAmount(info.interestFees, scale),
            noFormatValue: true
          },
          {
            label: <FormattedMessage id="mt.yingkui" />,
            value: renderTradeAmount(dealProfit(info), scale),
            noFormatValue: true
          }
        ]}
      />
    </ProCard>
  )
}
