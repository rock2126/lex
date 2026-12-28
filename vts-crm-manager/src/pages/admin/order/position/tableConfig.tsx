import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, getIntl, useIntl } from '@umijs/max'
import Big from 'big.js'
import classNames from 'classnames'

import { getEnum } from '@/constants/enum'
import { formatNum, toFixed } from '@/utils'

import { calculateTotalPnl, compareWithNullPosition, formatMsTimestamp, resolveSourceLabel } from '../model'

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

export const getColumns = (zh = true): ProColumns<Order.BgaOrderPageListItem>[] => {
  const intl = useIntl()
  const t = (zhText: string, enText: string) => (zh ? zhText : enText)

  return [
    {
      title: <FormattedMessage id="mt.chicangdanhao" />,
      dataIndex: 'id',
      hideInSearch: true,
      ellipsis: false,
      copyable: false,
      fixed: 'left',
      width: 200,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.id, 'ascend', true)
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
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.groupName || r.groupCode, 'ascend'),
      renderText: (_text, record) => record.groupName || record.groupCode || '--'
    },
    {
      title: <FormattedMessage id="mt.yonghuuid" />,
      dataIndex: 'userAccount',
      hideInSearch: true,
      width: 120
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
      title: <FormattedMessage id="mt.kaicangshijian" />,
      dataIndex: 'createTime',
      hideInSearch: true,
      width: 210,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.createTime, 'ascend'),
      renderText: (_text, record) => formatMsTimestamp(record.createTime)
    },
    {
      title: <FormattedMessage id="mt.kaicangjiage" />,
      dataIndex: 'startPrice',
      hideInSearch: true,
      width: 140,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.startPrice, 'ascend', true)
    },
    {
      title: <FormattedMessage id="mt.symbol" />,
      dataIndex: 'symbol',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.symbol, 'ascend')
    },
    {
      title: <FormattedMessage id="mt.jiaoyiliang" />,
      dataIndex: 'orderVolume',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.orderVolume, 'ascend', true)
    },
    {
      title: <FormattedMessage id="mt.jiaoyifangxiang" />,
      dataIndex: 'buySell',
      valueEnum: getEnum().Enum.TradeBuySell,
      hideInSearch: true,
      width: 110
    },
    {
      title: <FormattedMessage id="mt.ganggan" />,
      dataIndex: 'leverageMultiple',
      hideInSearch: true,
      width: 110,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.leverageMultiple, 'ascend', true),
      renderText: (text) => (text ? <span>{text}X</span> : '‑‑')
    },
    {
      title: <FormattedMessage id="mt.baozhengjin" />,
      dataIndex: 'orderMargin',
      hideInSearch: true,
      width: 130,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.orderMargin, 'ascend', true),
      renderText: (_text, record) => formatNum(record.orderMargin ?? '0', { precision: 2 })
    },
    {
      title: <FormattedMessage id="mt.tp" />,
      dataIndex: 'takeProfit',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.takeProfit, 'ascend', true)
    },
    {
      title: <FormattedMessage id="mt.sl" />,
      dataIndex: 'stopLoss',
      hideInSearch: true,
      width: 120,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.stopLoss, 'ascend', true)
    },
    {
      title: <FormattedMessage id="common.status" />,
      dataIndex: 'status',
      hideInSearch: true,
      valueEnum: getEnum().Enum.BGAStatus,
      width: 110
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
      title: <FormattedMessage id="mt.yingkui" />,
      dataIndex: 'profit',
      hideInSearch: true,
      width: 140,
      sorter: (a, b) => compareWithNullPosition(a, b, (r) => r.profit, 'ascend', true),
      renderText: (_text, record) => {
        const profit = toFixed(record.profit)
        if (!profit) return '‑‑'
        const sign = getMoneySign(profit)
        return (
          <span className={classNames('!font-dingpro-medium', sign > 0 ? 'text-green' : sign < 0 ? 'text-red' : '')}>
            {sign > 0 ? `+${profit}` : profit}
          </span>
        )
      }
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
          <span className={classNames('!font-dingpro-medium font-semibold', sign > 0 ? 'text-green' : sign < 0 ? 'text-red' : '')}>
            {sign > 0 ? `+${totalPnl}` : totalPnl}
          </span>
        )
      }
    },
    {
      title: t('订单备注', 'Remark'),
      dataIndex: 'remark',
      hideInSearch: true,
      width: 160,
      ellipsis: true,
      renderText: (_text, record) => record.remark || '--'
    },
    {
      title: t('来源', 'Source'),
      dataIndex: 'source',
      hideInSearch: true,
      width: 120,
      renderText: (_text, record) => resolveSourceLabel(record.source, zh)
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
        className: '!w-[150px]',
        placeholder: <FormattedMessage id="mt.zhanghuleixing" />
      },
      colSize: 0.9,
      initialValue: 'false'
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
      dataIndex: 'phoneOrEmail',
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
      dataIndex: 'buySell',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: getEnum().Enum.TradeBuySell,
      fieldProps: {
        className: '!w-[120px]',
        placeholder: <FormattedMessage id="mt.jiaoyifangxiang" />
      },
      colSize: 0.9
    },
    {
      dataIndex: 'status',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: getEnum().Enum.BGAStatus,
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
