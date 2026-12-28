import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, getIntl, useIntl } from '@umijs/max'
import { Tag } from 'antd'

import { getEnum } from '@/constants/enum'

import {
  compareWithNullPosition,
  formatMsTimestamp,
  formatPendingVolume,
  isMarketOrderType,
  normalizePendingStatus,
  resolveSourceLabel,
  resolveTradeReasonLabel
} from '../model'

const STATUS_TAG_COLORS: Record<string, string> = {
  Started: 'gold',
  Placed: 'processing',
  Partial: 'purple',
  Filled: 'success',
  Canceled: 'default',
  Rejected: 'error',
  Expired: 'default'
}

export const getPendingColumns = (zh: boolean): ProColumns<Order.OrderPageListItem>[] => {
  const intl = useIntl()
  const t = (zhText: string, enText: string) => (zh ? zhText : enText)

  return [
    {
      title: <FormattedMessage id="mt.qingqiushijian" />,
      dataIndex: 'createTime',
      hideInSearch: true,
      fixed: 'left',
      width: 210,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.createTime, 'ascend'),
      renderText: (_text, record) => formatMsTimestamp(record.createTime)
    },
    {
      title: t('Order ID', 'Order ID'),
      dataIndex: 'id',
      hideInSearch: true,
      width: 190
    },
    {
      title: t('Position ID', 'Position ID'),
      dataIndex: 'bagOrderIds',
      hideInSearch: true,
      width: 170,
      renderText: (_text, record) => record.bagOrderIds || record.executeOrderId || '--'
    },
    {
      title: <FormattedMessage id="mt.jiaoyizhanghao" />,
      dataIndex: 'tradeAccountId',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.tradeAccountId, 'ascend', true)
    },
    {
      title: t('账户组', 'Account Group'),
      dataIndex: 'groupCode',
      hideInSearch: true,
      width: 140,
      renderText: (_text, record) => record.groupName || record.groupCode || '--'
    },
    {
      title: <FormattedMessage id="mt.symbol" />,
      dataIndex: 'symbol',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.symbol, 'ascend')
    },
    {
      title: <FormattedMessage id="mt.dingdanleixing" />,
      dataIndex: 'type',
      valueEnum: getEnum().Enum.OrderType,
      hideInSearch: true,
      width: 165
    },
    {
      title: t('成交量 (已成交/总手数)', 'Volume (Filled / Total)'),
      dataIndex: 'orderVolume',
      hideInSearch: true,
      width: 170,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.orderVolume, 'ascend', true),
      renderText: (_text, record) => formatPendingVolume(record.tradingVolume, record.orderVolume, 2)
    },
    {
      title: t('挂单/请求价格', 'Pending / Request Price'),
      dataIndex: 'limitPrice',
      hideInSearch: true,
      width: 150,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.limitPrice || r.requestPrice, 'ascend', true),
      renderText: (_text, record) => {
        if (record.limitPrice) return record.limitPrice
        if (isMarketOrderType(record.type) && record.requestPrice) return record.requestPrice
        return record.tradePrice || <FormattedMessage id="mt.shijia" />
      }
    },
    {
      title: <FormattedMessage id="mt.sl" />,
      dataIndex: 'stopLoss',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.stopLoss, 'ascend', true),
      renderText: (_text, record) => (record.stopLoss !== undefined && record.stopLoss !== null ? String(record.stopLoss) : '--')
    },
    {
      title: <FormattedMessage id="mt.tp" />,
      dataIndex: 'takeProfit',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.takeProfit, 'ascend', true),
      renderText: (_text, record) => (record.takeProfit !== undefined && record.takeProfit !== null ? String(record.takeProfit) : '--')
    },
    {
      title: t('过期时间', 'Expiration'),
      dataIndex: 'expirationTime',
      hideInSearch: true,
      width: 190,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.expirationTime, 'ascend'),
      renderText: (_text, record) => (record.expirationTime ? formatMsTimestamp(record.expirationTime) : '--')
    },
    {
      title: <FormattedMessage id="mt.dingdanzhuangtai" />,
      dataIndex: 'status',
      hideInSearch: true,
      width: 120,
      render: (_dom, record) => {
        const normalized = normalizePendingStatus(record.status)
        return <Tag color={STATUS_TAG_COLORS[normalized] || 'default'}>{normalized}</Tag>
      }
    },
    {
      title: t('订单备注', 'Remark'),
      dataIndex: 'remark',
      hideInSearch: true,
      width: 180,
      ellipsis: true,
      renderText: (_text, record) => record.remark || '--'
    },
    {
      title: t('来源', 'Source'),
      dataIndex: 'source',
      hideInSearch: true,
      width: 130,
      renderText: (_text, record) => resolveSourceLabel(record.source, zh)
    },
    {
      title: t('交易原因', 'Reason'),
      dataIndex: 'createReason',
      hideInSearch: true,
      width: 160,
      renderText: (_text, record) => resolveTradeReasonLabel(record.tradeReason || record.createReason, zh)
    },

    // Search filters
    {
      dataIndex: 'isSimulate',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: {
        true: { text: intl.formatMessage({ id: 'mt.moni' }) },
        false: { text: intl.formatMessage({ id: 'mt.zhenshi' }) }
      },
      fieldProps: {
        className: '!w-[130px]',
        placeholder: <FormattedMessage id="mt.zhanghuleixing" />
      },
      initialValue: 'false',
      colSize: 0.9
    },
    {
      dataIndex: 'orderId',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[140px]',
        placeholder: t('Order ID', 'Order ID')
      },
      colSize: 0.9
    },
    {
      dataIndex: 'accountId',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[130px]',
        placeholder: intl.formatMessage({ id: 'mt.jiaoyizhanghao' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'symbol',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[130px]',
        placeholder: getIntl().formatMessage({ id: 'mt.jiaoyipinzhong' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'type',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: {
        LIMIT_BUY_ORDER: { text: 'Buy Limit' },
        LIMIT_SELL_ORDER: { text: 'Sell Limit' },
        STOP_LOSS_MARKET_BUY_ORDER: { text: 'Buy Stop' },
        STOP_LOSS_MARKET_SELL_ORDER: { text: 'Sell Stop' },
        MARKET_ORDER: { text: 'Market' }
      },
      fieldProps: {
        className: '!w-[140px]',
        placeholder: t('挂单类型', 'Pending Type')
      },
      colSize: 0.9
    },
    {
      dataIndex: 'dateRange',
      valueType: 'dateRange',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[240px]',
        placeholder: [intl.formatMessage({ id: 'common.startDate' }), intl.formatMessage({ id: 'common.endDate' })]
      },
      colSize: 0.9
    }
  ]
}
