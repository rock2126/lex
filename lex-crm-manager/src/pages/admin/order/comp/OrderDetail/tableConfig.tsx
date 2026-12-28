import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage } from '@umijs/max'
import { Tag } from 'antd'
import Big from 'big.js'
import classNames from 'classnames'

import { formatNum } from '@/utils'

import { calculateTotalPnl, formatMsTimestamp, resolveTradeReasonLabel } from '../../model'

function getMoneySign(value: string | number | null | undefined): -1 | 0 | 1 {
  if (value === null || value === undefined || String(value).trim() === '') return 0
  try {
    const b = new Big(String(value).trim())
    if (b.gt(0)) return 1
    if (b.lt(0)) return -1
    return 0
  } catch {
    return 0
  }
}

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
      render: (_dom, record) => {
        const profit = record.profit
        if (profit === undefined || profit === null) {
          return <span className="relative z-[18]">--</span>
        }
        const formatProfit = formatNum(profit, { precision: 2 })
        const sign = getMoneySign(profit)
        return (
          <span className={classNames('relative z-[18] font-semibold', sign > 0 ? 'text-green' : sign < 0 ? 'text-red' : '')}>
            {sign > 0 ? `+${formatProfit}` : formatProfit}
          </span>
        )
      }
    },
    {
      title: t('总盈亏', 'Total PnL'),
      dataIndex: 'totalPnl',
      hideInSearch: true,
      width: 130,
      render: (_dom, record) => {
        if (record.profit === undefined && record.handlingFees === undefined && record.interestFees === undefined) {
          return <span className="relative z-[18]">--</span>
        }
        const total = calculateTotalPnl(record.profit, record.handlingFees, record.interestFees, 2)
        const sign = getMoneySign(total)
        return (
          <span className={classNames('relative z-[18] font-semibold', sign > 0 ? 'text-green' : sign < 0 ? 'text-red' : '')}>
            {sign > 0 ? `+${total}` : total}
          </span>
        )
      }
    }
  ]
}
