import { ProCard } from '@ant-design/pro-components'
import { FormattedMessage } from '@umijs/max'
import { observer } from 'mobx-react'

import StatisticCard from '@/components/Admin/StatisticCard'
import { getEnum } from '@/constants/enum'
import { getCurrentQuote } from '@/utils/wsUtil'

import { currencyScale, displayPrice, formatTradeAmount, positionProfit, renderTradeAmount } from '../../../tradeDisplay'
import { OrderInfo } from '..'

type IProps = {
  info: OrderInfo
}

function SymbolCard({ info, ...res }: IProps) {
  const quote = getCurrentQuote(info.symbol)
  const scale = currencyScale(info.accountDetail ?? info)
  return (
    <ProCard direction="column" bordered={true} ghost layout="center" {...res}>
      <StatisticCard
        subCardProps={{ style: { width: 'auto', height: 66 }, ghost: false }}
        cardProps={{ bordered: false, bodyStyle: { overflowX: 'initial' } }}
        needFormatValue
        items={[
          {
            label: <FormattedMessage id="mt.kaicangjiage" />,
            value: displayPrice(info.startPrice),
            noFormatValue: true
          },
          {
            label: <FormattedMessage id="mt.jiaoyiliang" />,
            value: info.orderVolume
          },
          {
            label: <FormattedMessage id="mt.zhiying" />,
            value: displayPrice(info.takeProfit),
            noFormatValue: true
          },
          {
            label: <FormattedMessage id="mt.zhisun" />,
            value: displayPrice(info.stopLoss),
            noFormatValue: true
          },
          {
            label: <FormattedMessage id="common.status" />,
            value: getEnum().Enum.BGAStatus[info.status!]?.text,
            noFormatValue: true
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
            label: <FormattedMessage id="mt.baozhengjin" />,
            value: formatTradeAmount(info.orderMargin, scale),
            noFormatValue: true
          },
          {
            label: <FormattedMessage id="mt.yingkui" />,
            value: renderTradeAmount(positionProfit(info), scale),
            noFormatValue: true
          },
          {}
        ]}
      />
    </ProCard>
  )
}

export default observer(SymbolCard)
