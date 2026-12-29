import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'
import { Tag } from 'antd'

import { getEnum } from '@/constants/enum'

import { compareWithNullPosition, formatMsTimestamp, resolveTradeReasonLabel } from '../model'
import {
  currencyScale,
  dealPrice,
  dealProfit,
  displayPrice,
  formatTradeAmount,
  priceValue,
  renderTradeAmount,
  totalPnl
} from '../tradeDisplay'

export const getColumns = (zh = true): ProColumns<Order.TradeRecordsPageListItem>[] => {
  const intl = useIntl()
  const t = (zhText: string, enText: string) => (zh ? zhText : enText)

  return [
    {
      title: <FormattedMessage id="mt.chengjiaodanhao" />,
      dataIndex: 'id',
      hideInSearch: true,
      width: 200,
      fixed: 'left',
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.id, 'ascend', true)
    },
    {
      title: t('记录类型', 'Record Type'),
      dataIndex: 'recordCategory',
      hideInSearch: true,
      width: 120,
      render: (_dom, record) => {
        if (record.recordCategory === 'CANCELLED_ORDER') {
          return <Tag color="default">{t('已取消挂单', 'Cancelled Order')}</Tag>
        }
        return <Tag color="blue">{t('成交记录', 'Closed Deal')}</Tag>
      }
    },
    {
      title: <FormattedMessage id="mt.weituodanhao" />,
      dataIndex: 'orderId',
      hideInSearch: true,
      width: 190,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.orderId, 'ascend', true)
    },
    {
      title: <FormattedMessage id="mt.chicangdanhao" />,
      dataIndex: 'bagOrderId',
      hideInSearch: true,
      width: 190,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.bagOrderId, 'ascend', true)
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
      ellipsis: true,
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
      title: <FormattedMessage id="mt.zhanghuleixing" />,
      dataIndex: 'mode',
      hideInSearch: true,
      valueEnum: getEnum().Enum.OrderMode,
      width: 120
    },
    {
      title: <FormattedMessage id="mt.kaicangjia" />,
      dataIndex: 'startPrice',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => priceValue(r.startPrice), 'ascend', true),
      renderText: displayPrice
    },
    {
      title: <FormattedMessage id="mt.chengjiaojia" />,
      dataIndex: 'tradePrice',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, dealPrice, 'ascend', true),
      renderText: (_value, row) => displayPrice(dealPrice(row))
    },
    {
      title: <FormattedMessage id="mt.chengjiaoshijian" />,
      dataIndex: 'createTime',
      hideInSearch: true,
      width: 210,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.closeTime || r.createTime, 'ascend'),
      renderText: (_text, record) => formatMsTimestamp(record.closeTime || record.createTime)
    },
    {
      title: <FormattedMessage id="mt.chengjiaofangxiang" />,
      dataIndex: 'inOut',
      valueEnum: getEnum().Enum.OrderInOut,
      hideInSearch: true,
      width: 120
    },
    {
      title: <FormattedMessage id="mt.ganggan" />,
      dataIndex: 'leverageMultiple',
      hideInSearch: true,
      width: 110,
      renderText: (text) => (text ? <span>{text}X</span> : '‑‑')
    },
    {
      title: <FormattedMessage id="mt.symbol" />,
      dataIndex: 'symbol',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.symbol, 'ascend'),
      renderText: (_text, record) => <span className="text-primary text-sm">{record.symbol}</span>
    },
    {
      title: <FormattedMessage id="mt.jiaoyiliang" />,
      dataIndex: 'tradingVolume',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.tradingVolume, 'ascend', true)
    },
    {
      title: <FormattedMessage id="mt.shouxufei" />,
      dataIndex: 'handlingFees',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.handlingFees, 'ascend', true),
      renderText: (text, record) => formatTradeAmount(text, currencyScale(record))
    },
    {
      title: <FormattedMessage id="mt.kucunfei" />,
      dataIndex: 'interestFees',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.interestFees, 'ascend', true),
      renderText: (text, record) => formatTradeAmount(text, currencyScale(record))
    },
    {
      title: <FormattedMessage id="mt.yingkui" />,
      dataIndex: 'profit',
      hideInSearch: true,
      width: 140,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => dealProfit(r), 'ascend', true),
      renderText: (_text, record) => renderTradeAmount(dealProfit(record), currencyScale(record))
    },
    {
      title: t('总盈亏', 'Total PnL'),
      dataIndex: 'totalPnl',
      hideInSearch: true,
      width: 145,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => totalPnl(r, dealProfit(r)), 'ascend', true),
      render: (_text, record) => renderTradeAmount(totalPnl(record, dealProfit(record)), currencyScale(record))
    },
    {
      title: t('交易原因', 'Reason'),
      dataIndex: 'tradeReason',
      hideInSearch: true,
      width: 160,
      renderText: (_text, record) => resolveTradeReasonLabel(record.tradeReason, zh)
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
      dataIndex: 'tradeRecordsId',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: intl.formatMessage({ id: 'mt.chengjiaodanhao' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'orderId',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: intl.formatMessage({ id: 'mt.weituodanhao' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'bagOrderId',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: intl.formatMessage({ id: 'mt.chicangdanhao' })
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
        placeholder: [t('平仓开始时间', 'Close Start'), t('平仓结束时间', 'Close End')]
      },
      colSize: 0.9
    }
  ]
}
