import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'
import { Tag } from 'antd'
import Big from 'big.js'
import classNames from 'classnames'

import { getEnum } from '@/constants/enum'
import { formatNum } from '@/utils'

import { calculateTotalPnl, compareWithNullPosition, formatMsTimestamp, resolveTradeReasonLabel } from '../model'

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
      title: <FormattedMessage id="mt.qingqiujiage" />,
      dataIndex: 'startPrice',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.startPrice, 'ascend', true)
    },
    {
      title: t('平仓/成交价', 'Close / Deal Price'),
      dataIndex: 'tradePrice',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.tradePrice, 'ascend', true)
    },
    {
      title: t('平仓/成交时间', 'Close / Deal Time'),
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
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.handlingFees, 'ascend', true)
    },
    {
      title: <FormattedMessage id="mt.kucunfei" />,
      dataIndex: 'interestFees',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.interestFees, 'ascend', true)
    },
    {
      title: <FormattedMessage id="mt.yingkui" />,
      dataIndex: 'profit',
      hideInSearch: true,
      width: 140,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.profit, 'ascend', true),
      renderText: (_text, record) => {
        const sign = getMoneySign(record.profit)
        const formatProfit = formatNum(record.profit ?? '0', { precision: 2 })
        return (
          <span className={classNames('font-semibold', sign > 0 ? 'text-green' : sign < 0 ? 'text-red' : '')}>
            {sign > 0 ? `+${formatProfit}` : formatProfit}
          </span>
        )
      }
    },
    {
      title: t('总盈亏', 'Total PnL'),
      dataIndex: 'totalPnl',
      hideInSearch: true,
      width: 145,
      sorter: (a, b) =>
        compareWithNullPosition(a, b, (r) => calculateTotalPnl(r.profit, r.handlingFees, r.interestFees, 2), 'ascend', true),
      render: (_dom, record) => {
        const totalPnl = calculateTotalPnl(record.profit, record.handlingFees, record.interestFees, 2)
        const sign = getMoneySign(totalPnl)
        return (
          <span className={classNames('font-semibold', sign > 0 ? 'text-green' : sign < 0 ? 'text-red' : '')}>
            {sign > 0 ? `+${totalPnl}` : totalPnl}
          </span>
        )
      }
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
