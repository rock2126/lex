import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage } from '@umijs/max'
import Big from 'big.js'

import { getEnum } from '@/constants/enum'
import { push } from '@/utils/navigator'

export const getColumns = (canEdit: boolean): ProColumns<User.AccountItem>[] => [
  {
    title: <FormattedMessage id="mt.jiaoyizhanghao" />,
    dataIndex: 'id',
    fixed: 'left',
    width: 160,
    render: (_, row) => (canEdit ? <a onClick={() => push('/customer/account/edit/' + row.id)}>{row.id}</a> : row.id)
  },
  { title: <FormattedMessage id="mt.zhanghumingcheng" />, dataIndex: 'name', width: 160 },
  { title: <FormattedMessage id="mt.zhanghuzu" />, dataIndex: 'groupName', width: 150 },
  {
    title: <FormattedMessage id="mt.zhanghuleixing" />,
    dataIndex: 'isSimulate',
    width: 100,
    render: (_, row) => <FormattedMessage id={row.isSimulate ? 'mt.moni' : 'mt.zhenshi'} />
  },
  {
    title: <FormattedMessage id="mt.zhuangtai" />,
    dataIndex: 'status',
    width: 100,
    valueEnum: {
      ENABLE: { text: <FormattedMessage id="mt.qiyong" />, status: 'Success' },
      DISABLED: { text: <FormattedMessage id="mt.jinyong" />, status: 'Default' },
      FOLLOW: { text: <FormattedMessage id="mt.gendan" />, status: 'Processing' }
    }
  },
  { title: <FormattedMessage id="mt.cangweileixing" />, dataIndex: 'orderMode', valueEnum: getEnum().Enum.OrderMode, width: 100 },
  { title: <FormattedMessage id="mt.kaihushijian" />, dataIndex: 'createTime', width: 180 },
  { title: <FormattedMessage id="mt.beizhu" />, dataIndex: 'remark', width: 180 },
  { title: <FormattedMessage id="mt.chicangzongyingkui" />, dataIndex: 'totalProfitLoss', width: 150 },
  {
    title: <FormattedMessage id="mt.yue" />,
    dataIndex: 'money',
    width: 170,
    fixed: 'right',
    align: 'right',
    render: (_, row) =>
      row.money === null || row.money === undefined
        ? '-'
        : Big(row.money).toFixed(row.currencyDecimal ?? 2) + ' ' + (row.currencyUnit || '')
  }
]
