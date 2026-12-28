import { ProColumns } from '@ant-design/pro-components'
import { useIntl } from '@umijs/max'
import { Tag } from 'antd'
import Big from 'big.js'

import { push } from '@/utils/navigator'

import { maskIp, resolveAccountType } from '../../parityUtils'
import { useAccountLabels } from '../labels'

type Row = Account.AccountPageListItem

export function useColumns(groups: AccountGroup.AccountGroupPageListItem[], canEdit: boolean, stoppedOut: boolean): ProColumns<Row>[] {
  const intl = useIntl()
  const text = useAccountLabels()
  const label = (id: string) => intl.formatMessage({ id })
  const statuses = {
    ENABLE: { text: label('mt.qiyong'), status: 'Success' },
    DISABLED: { text: label('mt.jinyong'), status: 'Default' },
    FOLLOW: { text: label('mt.gendan'), status: 'Processing' },
    EXPIRED: { text: text('expired'), status: 'Warning' },
    CLOSED: { text: text('closed'), status: 'Error' }
  }
  const multiple = { mode: 'multiple', maxTagCount: 'responsive', showSearch: true, optionFilterProp: 'label' }
  const currencies = Array.from(new Set(groups.map((group) => group.currencyUnit).filter(Boolean)))

  return [
    {
      title: text('account'),
      dataIndex: 'accountIds',
      hideInTable: true,
      fieldProps: { placeholder: text('numbers') },
      formItemProps: { rules: [{ pattern: /^\s*\d+(?:\s*,\s*\d+)*\s*$/, message: text('numbers') }] }
    },
    { title: label('mt.suoshukehu'), dataIndex: 'keyword', hideInTable: true, fieldProps: { placeholder: text('search') } },
    {
      title: label('mt.zhanghuzu'),
      dataIndex: 'groupIds',
      valueType: 'select',
      hideInTable: true,
      fieldProps: { ...multiple, options: groups.map((group) => ({ label: group.groupName, value: String(group.id) })) }
    },
    {
      title: label('mt.zhuangtai'),
      dataIndex: 'statuses',
      valueType: 'select',
      hideInTable: true,
      valueEnum: statuses,
      fieldProps: multiple
    },
    {
      title: label('mt.huobidanwei'),
      dataIndex: 'currencies',
      valueType: 'select',
      hideInTable: true,
      fieldProps: { ...multiple, options: currencies.map((value) => ({ label: value, value })) }
    },
    {
      title: label('mt.zhanghuleixing'),
      dataIndex: 'isSimulate',
      valueType: 'select',
      hideInTable: true,
      valueEnum: { true: label('mt.moni'), false: label('mt.zhenshi') }
    },
    {
      title: label('mt.qiyongjiaoyi'),
      dataIndex: 'isTrade',
      valueType: 'select',
      hideInTable: true,
      valueEnum: { true: label('mt.shi'), false: label('mt.fou') }
    },
    { title: label('mt.kaihushijian'), dataIndex: 'dateRange', valueType: 'dateRange', hideInTable: true },
    ...(['minBalance', 'maxBalance'] as const).map((key) => ({
      title: text(key === 'minBalance' ? 'min' : 'max'),
      dataIndex: key,
      hideInTable: true,
      formItemProps: { rules: [{ pattern: /^-?\d{1,16}(?:\.\d{1,8})?$/, message: text('invalid') }] }
    })),
    {
      title: text('account'),
      dataIndex: 'id',
      fixed: 'left',
      width: 166,
      hideInSearch: true,
      disable: true,
      render: (_, row) => (canEdit ? <a onClick={() => push('/customer/account/edit/' + row.id)}>{row.id}</a> : row.id)
    },
    { title: label('mt.yonghuuid'), dataIndex: 'userAccount', width: 145, hideInSearch: true },
    { title: label('mt.suoshukehu'), dataIndex: 'userName', width: 145, hideInSearch: true },
    { title: label('mt.zhanghumingcheng'), dataIndex: 'name', width: 155, hideInSearch: true },
    {
      title: text('accountType'),
      dataIndex: 'accountType',
      width: 100,
      hideInSearch: true,
      render: (_, row) => {
        const type = resolveAccountType(row)
        const color = type === 'REAL' ? 'green' : type === 'DEMO' ? 'blue' : type === 'CONTEST' ? 'purple' : 'gold'
        return <Tag color={color}>{type}</Tag>
      }
    },
    { title: label('mt.zhuangtai'), dataIndex: 'status', width: 108, hideInSearch: true, valueEnum: statuses },
    {
      title: label('mt.zhanghuzu'),
      dataIndex: 'groupName',
      width: 185,
      hideInSearch: true,
      render: (_, row) => [row.groupName, label(row.isSimulate ? 'mt.moni' : 'mt.zhenshi')].join(' · ')
    },
    {
      title: label('mt.yue'),
      dataIndex: 'money',
      width: 148,
      align: 'right',
      hideInSearch: true,
      render: (_, row) =>
        row.money === null || row.money === undefined
          ? '-'
          : Big(row.money).toFixed(row.currencyDecimal ?? 2) + ' ' + (row.currencyUnit || '')
    },
    {
      title: text('floatingPnl'),
      dataIndex: 'totalProfitLoss',
      width: 125,
      align: 'right',
      hideInSearch: true,
      render: (_, row) =>
        row.totalProfitLoss === null || row.totalProfitLoss === undefined ? '-' : Big(row.totalProfitLoss).toFixed(row.currencyDecimal ?? 2)
    },
    {
      title: text('marginLevel'),
      dataIndex: 'marginLevel',
      width: 120,
      align: 'right',
      hideInSearch: true,
      render: (_, row) => (row.marginLevel ? `${Big(row.marginLevel).toFixed(2)}%` : '-')
    },
    {
      title: text('leverage'),
      dataIndex: 'leverage',
      width: 90,
      align: 'right',
      hideInSearch: true,
      render: (_, row) => (row.leverage ? `1:${row.leverage}` : '-')
    },
    {
      title: text('swap'),
      dataIndex: 'swap',
      width: 105,
      align: 'right',
      hideInSearch: true,
      render: (_, row) => (row.swap !== undefined && row.swap !== null ? Big(row.swap).toFixed(row.currencyDecimal ?? 2) : '-')
    },
    {
      title: text('commission'),
      dataIndex: 'commission',
      width: 105,
      align: 'right',
      hideInSearch: true,
      render: (_, row) =>
        row.commission !== undefined && row.commission !== null ? Big(row.commission).toFixed(row.currencyDecimal ?? 2) : '-'
    },
    {
      title: text('lastStopOut'),
      dataIndex: 'lastStopOutTime',
      width: 185,
      hideInSearch: true,
      hideInTable: !stoppedOut,
      sorter: (a, b) => (a.lastStopOutTime || '').localeCompare(b.lastStopOutTime || ''),
      defaultSortOrder: stoppedOut ? 'descend' : undefined
    },
    { title: label('mt.kaihushijian'), dataIndex: 'createTime', width: 178, hideInSearch: true },
    { title: text('lastTrade'), dataIndex: 'lastTradeTime', width: 178, hideInSearch: true },
    { title: label('mt.zuijinfangwen'), dataIndex: 'lastVisitedTime', width: 178, hideInSearch: true },
    {
      title: text('lastIp'),
      dataIndex: 'lastLoginIp',
      width: 155,
      hideInSearch: true,
      renderText: (_, row) => (row.lastLoginIp ? maskIp(row.lastLoginIp) : '-')
    },
    { title: label('mt.beizhu'), dataIndex: 'remark', width: 175, hideInSearch: true, ellipsis: true }
  ]
}
