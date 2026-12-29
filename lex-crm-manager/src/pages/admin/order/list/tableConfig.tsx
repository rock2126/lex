import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, getIntl, useIntl } from '@umijs/max'
import { Tag } from 'antd'

import { getEnum } from '@/constants/enum'

import {
  compareWithNullPosition,
  formatMsTimestamp,
  formatPendingVolume,
  normalizePendingStatus,
  resolveSourceLabel,
  resolveTradeReasonLabel
} from '../model'
import { displayPrice, priceValue, renderRequestPrice, requestPrice } from '../tradeDisplay'

export const getColumns = (zh = true): ProColumns<Order.OrderPageListItem>[] => {
  const intl = useIntl()
  const t = (zhText: string, enText: string) => (zh ? zhText : enText)

  return [
    {
      title: <FormattedMessage id="mt.dingdanhao" />,
      dataIndex: 'id',
      hideInSearch: true,
      width: 200,
      fixed: 'left',
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.id, 'ascend', true)
    },
    {
      title: <FormattedMessage id="mt.yonghuuid" />,
      dataIndex: 'userAccount',
      hideInSearch: true,
      width: 120
    },
    {
      title: <FormattedMessage id="mt.jiaoyizhanghao" />,
      dataIndex: 'tradeAccountId',
      hideInSearch: true,
      width: 120,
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
      title: <FormattedMessage id="mt.shouji" />,
      dataIndex: 'phone',
      hideInSearch: true,
      width: 120
    },
    {
      title: <FormattedMessage id="mt.youxiang" />,
      dataIndex: 'email',
      hideInSearch: true,
      width: 140
    },
    {
      title: <FormattedMessage id="mt.qingqiushijian" />,
      dataIndex: 'createTime',
      hideInSearch: true,
      width: 210,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.createTime, 'ascend'),
      renderText: (_text, record) => formatMsTimestamp(record.createTime)
    },
    {
      title: <FormattedMessage id="mt.qingqiujiage" />,
      dataIndex: 'limitPrice',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => requestPrice(r), 'ascend', true),
      renderText: (_text, record) => renderRequestPrice(record)
    },
    {
      title: <FormattedMessage id="mt.symbol" />,
      dataIndex: 'symbol',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.symbol, 'ascend')
    },
    {
      title: <FormattedMessage id="mt.jiaoyileixing" />,
      dataIndex: 'buySell',
      hideInSearch: true,
      valueEnum: getEnum().Enum.TradeBuySell,
      width: 110
    },
    {
      title: <FormattedMessage id="mt.ganggan" />,
      dataIndex: 'leverageMultiple',
      hideInSearch: true,
      width: 110,
      renderText: (text) => (text ? <span>{text}X</span> : '‑‑')
    },
    {
      title: t('交易量 (已成交/总手数)', 'Volume (Filled / Total)'),
      dataIndex: 'orderVolume',
      hideInSearch: true,
      width: 165,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.orderVolume, 'ascend', true),
      renderText: (_text, record) => formatPendingVolume(record.tradingVolume, record.orderVolume, 2)
    },
    {
      title: <FormattedMessage id="mt.dingdanleixing" />,
      dataIndex: 'type',
      valueEnum: getEnum().Enum.OrderType,
      hideInSearch: true,
      width: 160
    },
    {
      title: <FormattedMessage id="mt.dingdanzhuangtai" />,
      dataIndex: 'status',
      hideInSearch: true,
      width: 120,
      render: (_dom, record) => <Tag>{normalizePendingStatus(record.status)}</Tag>
    },
    {
      title: <FormattedMessage id="mt.zhanghuleixing" />,
      dataIndex: 'mode',
      hideInSearch: true,
      valueEnum: getEnum().Enum.OrderMode,
      width: 120
    },
    {
      title: <FormattedMessage id="mt.sl" />,
      dataIndex: 'stopLoss',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => priceValue(r.stopLoss), 'ascend', true),
      renderText: displayPrice
    },
    {
      title: <FormattedMessage id="mt.tp" />,
      dataIndex: 'takeProfit',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => priceValue(r.takeProfit), 'ascend', true),
      renderText: displayPrice
    },
    {
      title: <FormattedMessage id="mt.xiugaijiage" />,
      dataIndex: 'tradePrice',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => priceValue(r.tradePrice), 'ascend', true),
      renderText: displayPrice
    },
    {
      title: <FormattedMessage id="mt.xiugaishijian" />,
      dataIndex: 'updateTime',
      hideInSearch: true,
      width: 210,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.updateTime, 'ascend'),
      renderText: (_text, record) => formatMsTimestamp(record.updateTime)
    },
    {
      title: <FormattedMessage id="mt.yuanyin" />,
      dataIndex: 'createReason',
      hideInSearch: true,
      width: 170,
      renderText: (_text, record) => resolveTradeReasonLabel(record.tradeReason || record.createReason, zh)
    },
    {
      title: t('来源', 'Source'),
      dataIndex: 'source',
      hideInSearch: true,
      width: 120,
      renderText: (_text, record) => resolveSourceLabel(record.source, zh)
    },
    {
      title: t('订单备注', 'Remark'),
      dataIndex: 'remark',
      hideInSearch: true,
      width: 160,
      ellipsis: true,
      renderText: (_text, record) => record.remark || '--'
    },

    // Search items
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
        className: '!w-[120px]',
        placeholder: <FormattedMessage id="mt.zhanghuleixing" />
      },
      colSize: 0.9,
      initialValue: 'false'
    },
    {
      dataIndex: 'orderId',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: intl.formatMessage({ id: 'mt.dingdanhao' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'userAccount',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: intl.formatMessage({ id: 'mt.yonghuuid' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'accountId',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: intl.formatMessage({ id: 'mt.jiaoyizhanghao' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'emailOrPhone',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: intl.formatMessage({ id: 'mt.phoneOrEmail' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'symbol',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: getIntl().formatMessage({ id: 'mt.jiaoyipinzhong' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'type',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: getEnum().Enum.OrderType,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: <FormattedMessage id="mt.dingdanleixing" />
      },
      colSize: 0.9
    },
    {
      dataIndex: 'status',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: getEnum().Enum.OrderStatus,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: <FormattedMessage id="mt.dingdanzhuangtai" />
      },
      colSize: 0.9
    },
    {
      dataIndex: 'mode',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: getEnum().Enum.OrderMode,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: <FormattedMessage id="mt.zhanghuleixing" />
      },
      colSize: 0.9
    },
    {
      dataIndex: 'dateRange',
      valueType: 'dateRange',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[250px]',
        placeholder: [intl.formatMessage({ id: 'common.startDate' }), intl.formatMessage({ id: 'common.endDate' })]
      },
      colSize: 0.9
    }
  ]
}
