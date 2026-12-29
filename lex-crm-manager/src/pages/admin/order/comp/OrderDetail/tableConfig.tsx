import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage } from '@umijs/max'
import { Tag } from 'antd'

import { formatMsTimestamp, resolveTradeReasonLabel } from '../../model'
import { currencyScale, dealProfit, positionProfit, renderTradeAmount, totalPnl } from '../../tradeDisplay'

export type OrderDetailTreeRow = {
  id?: string | number
  row_key: string
  row_type: 'position' | 'order' | 'close'
  symbol?: string
  createTime?: string
  updateTime?: string
  buySell?: string
  inOut?: string
  direction?: string
  price?: React.ReactNode
  startPrice?: string | number
  closePrice?: string | number
  tradePrice?: string | number
  limitPrice?: string
  requestPrice?: string
  orderVolume?: string | number
  tradingVolume?: string | number
  outVolume?: string | number
  stopLoss?: string | number
  takeProfit?: string | number
  profit?: string | number
  handlingFees?: string | number
  interestFees?: string | number
  createReason?: string
  tradeReason?: string
  remark?: string
  status?: string
  type?: string
  leverageMultiple?: number
  tradeAccountId?: string | number
  orderId?: string | number
  bagOrderId?: string | number
  bagOrderIds?: string
  marginExchangeRate?: string
  profitExchangeRate?: string
  accountDetail?: Order.OrderAccountDetail
  layers?: number
  children?: OrderDetailTreeRow[]
}

function rowProfit(row: OrderDetailTreeRow) {
  return row.row_type === 'position' ? positionProfit(row) : dealProfit(row)
}

export const getColumns = (zh = true): ProColumns<OrderDetailTreeRow>[] => {
  const t = (zhText: string, enText: string) => (zh ? zhText : enText)

  return [
    {
      title: <FormattedMessage id="mt.danhao" />,
      dataIndex: 'id',
      hideInSearch: true,
      ellipsis: false,
      onCell: () => ({
        onClick: (e) => {
          e.stopPropagation()
        }
      }),
      width: 260,
      render: (_dom, entity) => {
        const badgeColor = entity.row_type === 'position' ? 'blue' : entity.row_type === 'order' ? 'purple' : 'green'
        const badgeLabel = entity.row_type === 'position' ? 'Position' : entity.row_type === 'order' ? 'Order' : 'Deal'
        return (
          <span className="relative z-[18] inline-flex items-center gap-2">
            <Tag color={badgeColor}>{badgeLabel}</Tag>
            <span>#{entity.id ?? '--'}</span>
          </span>
        )
      }
    },
    {
      title: <FormattedMessage id="mt.shijian" />,
      dataIndex: 'createTime',
      hideInSearch: true,
      width: 210,
      render: (_dom, entity) => <span className="relative z-[18]">{formatMsTimestamp(entity.createTime)}</span>
    },
    {
      title: <FormattedMessage id="mt.jiaoyiliang" />,
      dataIndex: 'tradingVolume',
      hideInSearch: true,
      width: 120,
      renderText: (text) => <div className="z-[18] relative">{text ? String(text) : '‑‑'}</div>
    },
    {
      title: <FormattedMessage id="mt.fangxiang" />,
      dataIndex: 'direction',
      hideInSearch: true,
      width: 110,
      renderText: (text) => <span className="relative z-[18]">{text || '‑‑'}</span>
    },
    {
      title: <FormattedMessage id="mt.jiage" />,
      dataIndex: 'price',
      hideInSearch: true,
      width: 130,
      renderText: (text) => <div className="z-[18] relative !font-dingpro-medium">{text || '‑‑'}</div>
    },
    {
      title: <FormattedMessage id="mt.yuanyin" />,
      dataIndex: 'createReason',
      hideInSearch: true,
      width: 170,
      render: (_dom, entity) => (
        <span className="relative z-[18]">{resolveTradeReasonLabel(entity.tradeReason || entity.createReason, zh)}</span>
      )
    },
    {
      title: <FormattedMessage id="mt.yingkui" />,
      dataIndex: 'profit',
      hideInSearch: true,
      width: 120,
      render: (_text, record) => (
        <span className="relative z-[18]">{renderTradeAmount(rowProfit(record), currencyScale(record.accountDetail ?? record))}</span>
      )
    },
    {
      title: t('总盈亏', 'Total PnL'),
      dataIndex: 'totalPnl',
      hideInSearch: true,
      width: 130,
      render: (_text, record) => (
        <span className="relative z-[18]">
          {renderTradeAmount(totalPnl(record, rowProfit(record)), currencyScale(record.accountDetail ?? record))}
        </span>
      )
    }
  ]
}
