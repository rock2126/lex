import type { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'
import { Space, Tag } from 'antd'
import dayjs from 'dayjs'

import { getEnum } from '@/constants/enum'

import { maskEmail, maskIp, maskPhone, resolveCustomerStatus } from '../parityUtils'
import { useClientLabel, useTagOptions, useTypes } from './labels'
import { balances, displayName } from './profile'

type Client = Customer.ListItem

export function useColumns(open: (client: Client, tab: string) => void, masked = true): ProColumns<Client>[] {
  const intl = useIntl()
  const label = useClientLabel()
  const text = (id: string) => intl.formatMessage({ id })
  const types = useTypes()
  const tags = useTagOptions()
  const now = dayjs()
  const status = { 2: label('pending'), 1: text('mt.qiyong'), 0: text('mt.jinyong'), 3: label('closed') }

  const preferredContactLabels: Record<string, string> = {
    NONE: label('none'),
    PHONE: text('mt.shouji'),
    EMAIL: text('mt.youxiang'),
    SMS: label('sms'),
    IM: label('im'),
    WECHAT: label('wechat')
  }

  const approval = (value: API.ApproveStatus | undefined, record: Client, tab: string) => {
    if (!value) return '—'
    const entry = getEnum().Enum.ApproveStatus[value]
    return (
      <Space>
        <span style={{ color: entry?.color }}>{entry?.text}</span>
        {value === 'TODO' && (
          <a onClick={() => open(record, tab)}>
            <FormattedMessage id="mt.qushenhe" />
          </a>
        )}
      </Space>
    )
  }

  const searchText = (dataIndex: string, placeholder: string, colSize = 1): ProColumns<Client> => ({
    dataIndex,
    hideInTable: true,
    colSize,
    fieldProps: { maxLength: 64, placeholder, allowClear: true },
    formItemProps: { rules: [{ pattern: /^[^\p{C}]{0,64}$/u }] }
  })

  return [
    { title: label('id'), dataIndex: 'id', width: 200, copyable: true, fixed: 'left', hideInSearch: true, hideInSetting: true },
    { title: text('mt.yonghuuid'), dataIndex: ['userInfo', 'account'], hideInSearch: true, width: 125 },
    {
      title: text('mt.xingming'),
      dataIndex: 'displayName',
      hideInSearch: true,
      width: 160,
      ellipsis: true,
      renderText: (_, row) => displayName(row)
    },
    {
      title: text('mt.shouji'),
      dataIndex: ['userInfo', 'phone'],
      hideInSearch: true,
      width: 165,
      renderText: (_, row) => {
        const raw = row.userInfo?.phone
        if (!raw) return '—'
        const display = masked ? maskPhone(raw) : raw
        return row.userInfo?.phoneAreaCode ? `${row.userInfo.phoneAreaCode} ${display}` : display
      }
    },
    {
      title: text('mt.youxiang'),
      dataIndex: ['userInfo', 'email'],
      width: 205,
      hideInSearch: true,
      ellipsis: true,
      renderText: (_, row) => {
        const raw = row.userInfo?.email
        if (!raw) return '—'
        return masked ? maskEmail(raw) : raw
      }
    },
    {
      title: label('broker'),
      dataIndex: ['profile', 'brokerName'],
      hideInSearch: true,
      width: 145,
      ellipsis: true,
      renderText: (_, row) => row.profile?.brokerName || row.groupName || '—'
    },
    {
      title: text('common.status'),
      dataIndex: 'state',
      hideInSearch: true,
      width: 115,
      render: (_, row) => {
        const state = resolveCustomerStatus(row)
        if (state === 'CLOSED') return <Tag>{label('closed')}</Tag>
        if (state === 'PENDING_CLOSURE') return <Tag color="orange">{label('pending')}</Tag>
        if (state === 'ENABLE') return <Tag color="green">{status[1]}</Tag>
        return <Tag color="red">{status[0]}</Tag>
      }
    },
    { title: label('visit'), dataIndex: ['userInfo', 'lastLoginTime'], hideInSearch: true, width: 185 },
    {
      title: label('ip'),
      dataIndex: ['userInfo', 'lastLoginIp'],
      hideInSearch: true,
      width: 210,
      ellipsis: true,
      renderText: (_, row) => {
        const raw = row.userInfo?.lastLoginIp
        if (!raw) return '—'
        return masked ? maskIp(raw) : raw
      }
    },
    { title: label('region'), dataIndex: ['userInfo', 'lastLoginAddress'], hideInSearch: true, width: 150, ellipsis: true },
    { title: text('mt.clientGroupName'), key: 'displayGroup', dataIndex: 'groupName', hideInSearch: true, width: 140, ellipsis: true },
    { title: text('mt.yue'), dataIndex: 'money', hideInSearch: true, width: 180, renderText: (_, row) => balances(row.accountList) },
    {
      title: text('mt.shenfenyanzheng'),
      dataIndex: 'kycStatus',
      width: 160,
      hideInSearch: true,
      render: (_, row) => approval(row.kycAuth?.[0]?.status, row, 'AccountInfo')
    },
    {
      title: text('mt.yinhangyanzheng'),
      dataIndex: 'bankStatus',
      width: 160,
      hideInSearch: true,
      render: (_, row) => approval(row.bankCardAuth?.[0]?.status, row, 'BankCard')
    },
    { title: text('mt.zhuceshijian'), dataIndex: 'createTime', width: 185, hideInSearch: true },
    {
      title: label('sex'),
      dataIndex: ['userInfo', 'sex'],
      width: 85,
      hideInSearch: true,
      renderText: (_, row) => (row.userInfo?.sex === 1 ? label('male') : row.userInfo?.sex === 2 ? label('female') : '—')
    },
    {
      title: label('birthday'),
      dataIndex: ['userInfo', 'birthday'],
      width: 120,
      hideInSearch: true,
      renderText: (_, row) => (row.userInfo?.birthday ? row.userInfo.birthday.slice(0, 10) : '—')
    },
    {
      title: label('contact'),
      dataIndex: ['profile', 'preferredContact'],
      width: 125,
      hideInSearch: true,
      renderText: (_, row) => preferredContactLabels[row.profile?.preferredContact || 'NONE'] || '—'
    },
    { title: text('mt.guojia'), dataIndex: 'country', width: 100, hideInSearch: true },
    { title: text('mt.yuyan'), dataIndex: ['userInfo', 'language'], width: 100, hideInSearch: true },
    { title: label('source'), dataIndex: 'registrationSource', hideInSearch: true, width: 140 },
    { title: label('brokerClientId'), dataIndex: ['profile', 'brokerClientId'], hideInSearch: true, width: 155, ellipsis: true },
    { title: text('common.remark'), dataIndex: 'remark', hideInSearch: true, width: 160, ellipsis: true },
    {
      title: label('tags'),
      dataIndex: 'tags',
      hideInSearch: true,
      width: 190,
      render: (_, row) => {
        const list = row.profile?.tags || []
        if (list.length === 0) return '—'
        return (
          <Space size={[4, 4]} wrap>
            {list.map((tag) => (
              <Tag key={tag}>{tags.find((v) => v.value === tag)?.label ?? tag}</Tag>
            ))}
          </Space>
        )
      }
    },
    searchText('keyword', label('search'), 2.5),
    searchText('loginRegion', label('region')),
    {
      dataIndex: 'clientStatus',
      hideInTable: true,
      valueType: 'select',
      valueEnum: status,
      fieldProps: { placeholder: text('common.status') }
    },
    {
      dataIndex: 'loginPeriod',
      hideInTable: true,
      valueType: 'dateTimeRange',
      colSize: 2.5,
      search: { transform: ([loginStartTime, loginEndTime]) => ({ loginStartTime, loginEndTime }) },
      fieldProps: {
        placeholder: [label('visit'), label('visit')],
        presets: [
          { label: label('today'), value: [now.startOf('day'), now.endOf('day')] },
          { label: label('week'), value: [now.subtract(6, 'day').startOf('day'), now.endOf('day')] },
          ...(
            [
              ['month', 1],
              ['quarter', 3],
              ['half', 6],
              ['year', 12]
            ] as const
          ).map(([key, months]) => ({
            label: label(key),
            value: [now.subtract(months, 'month').startOf('day'), now.endOf('day')]
          }))
        ]
      }
    },
    {
      title: label('type'),
      dataIndex: 'clientType',
      width: 125,
      valueType: 'select',
      valueEnum: types,
      fieldProps: { placeholder: label('type') }
    },
    {
      dataIndex: 'tags',
      hideInTable: true,
      valueType: 'select',
      fieldProps: {
        mode: 'tags',
        allowClear: true,
        options: tags,
        placeholder: label('tags'),
        tokenSeparators: [',', '，']
      }
    },
    searchText('groupName', text('mt.clientGroupName')),
    {
      dataIndex: 'dateRange',
      hideInTable: true,
      valueType: 'dateRange',
      colSize: 2,
      fieldProps: { placeholder: [text('mt.zhucekaishishijian'), text('mt.zhucejieshushijian')] }
    },
    {
      dataIndex: 'status',
      valueType: 'select',
      hideInTable: true,
      valueEnum: getEnum().Enum.ApproveStatus,
      fieldProps: { placeholder: text('mt.shenfenyanzheng') }
    },
    {
      dataIndex: 'isBankcardBind',
      valueType: 'select',
      hideInTable: true,
      valueEnum: { true: text('mt.yirenzheng'), false: text('mt.weirenzheng') },
      fieldProps: { placeholder: text('mt.yinhangyanzheng') }
    }
  ]
}
