import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons'
import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, getLocale } from '@umijs/max'
import { Button, Space, Switch, Tag, Tooltip } from 'antd'

import { getEnum } from '@/constants/enum'

import { formatHolidayDateDisplay, formatHolidayTimeRangeDisplay, isFullDayBlockRule, parseHolidaySymbols } from './model'

type GetHolidayColumnsOptions = {
  totalCount: number
  togglingId?: string
  shadowedIds: ReadonlySet<string>
  onMove: (index: number, direction: 'up' | 'down') => void
  onToggleStatus: (record: Holiday.HolidayPageListItem, enabled: boolean) => void
}

const LABELS = {
  'zh-CN': {
    priority: '优先级',
    date: '日期',
    tradableWindow: '可交易时段',
    annual: '每年',
    fullDayBlock: '全天禁交易',
    allowWindow: '允许交易',
    moveUp: '上移优先级',
    moveDown: '下移优先级',
    shadowedTip: '该禁止规则位于更早的允许规则之后，对重叠品种/时段不生效'
  },
  'zh-TW': {
    priority: '優先級',
    date: '日期',
    tradableWindow: '可交易時段',
    annual: '每年',
    fullDayBlock: '全天禁交易',
    allowWindow: '允許交易',
    moveUp: '上移優先級',
    moveDown: '下移優先級',
    shadowedTip: '此禁止規則位於較早的允許規則之後，對重疊品種/時段不生效'
  },
  'en-US': {
    priority: 'Priority',
    date: 'Date',
    tradableWindow: 'Tradable Window',
    annual: 'Annual',
    fullDayBlock: 'Full-Day Block',
    allowWindow: 'Allow Trading',
    moveUp: 'Move Up',
    moveDown: 'Move Down',
    shadowedTip: 'Shadowed by an earlier Allow rule for overlapping dates/symbols'
  }
} as const

export const getColumns = ({
  totalCount,
  togglingId,
  shadowedIds,
  onMove,
  onToggleStatus
}: GetHolidayColumnsOptions): ProColumns<Holiday.HolidayPageListItem>[] => {
  const locale = getLocale()
  const t = locale === 'en-US' ? LABELS['en-US'] : locale === 'zh-TW' ? LABELS['zh-TW'] : LABELS['zh-CN']

  return [
    {
      title: t.priority,
      dataIndex: 'sortOrder',
      hideInSearch: true,
      fixed: 'left',
      width: 110,
      render: (_, record, index) => {
        const recordId = String(record.id ?? index)
        const isShadowed = shadowedIds.has(recordId)
        return (
          <Space size={4}>
            <Tag color={isShadowed ? 'warning' : 'default'}>#{index + 1}</Tag>
            <Tooltip title={t.moveUp}>
              <Button type="text" size="small" icon={<ArrowUpOutlined />} disabled={index === 0} onClick={() => onMove(index, 'up')} />
            </Tooltip>
            <Tooltip title={t.moveDown}>
              <Button
                type="text"
                size="small"
                icon={<ArrowDownOutlined />}
                disabled={index >= totalCount - 1}
                onClick={() => onMove(index, 'down')}
              />
            </Tooltip>
          </Space>
        )
      }
    },
    {
      title: t.date,
      dataIndex: 'startTime',
      hideInSearch: true,
      width: 190,
      render: (_, record) => (
        <Space size={6}>
          <span>{formatHolidayDateDisplay(record)}</span>
          {record.repeatYear && <Tag color="purple">{t.annual}</Tag>}
        </Space>
      )
    },
    {
      title: t.tradableWindow,
      dataIndex: 'endTime',
      hideInSearch: true,
      width: 210,
      render: (_, record) => {
        const fullBlock = isFullDayBlockRule(record)
        const recordId = String(record.id ?? '')
        const isShadowed = shadowedIds.has(recordId)
        return (
          <Space size={6}>
            <Tag color={fullBlock ? 'error' : 'success'}>{fullBlock ? t.fullDayBlock : t.allowWindow}</Tag>
            <span>{formatHolidayTimeRangeDisplay(record)}</span>
            {isShadowed && (
              <Tooltip title={t.shadowedTip}>
                <Tag color="warning">!</Tag>
              </Tooltip>
            )}
          </Space>
        )
      }
    },
    {
      title: <FormattedMessage id="mt.miaoshu" />,
      dataIndex: 'describeInfo',
      hideInSearch: true,
      ellipsis: true,
      width: 160
    },
    {
      title: <FormattedMessage id="mt.symbol" />,
      dataIndex: 'symbols',
      hideInSearch: true,
      width: 220,
      render: (_, record) => {
        const list = parseHolidaySymbols(record.symbols)
        if (list.length === 0) return '--'
        return (
          <Space wrap size={[4, 4]}>
            {list.slice(0, 3).map((sym) => (
              <Tag key={sym}>{sym}</Tag>
            ))}
            {list.length > 3 && (
              <Tooltip title={list.join(', ')}>
                <Tag>+{list.length - 3}</Tag>
              </Tooltip>
            )}
          </Space>
        )
      }
    },
    {
      title: <FormattedMessage id="common.status" />,
      dataIndex: 'status',
      hideInSearch: true,
      width: 110,
      render: (_, record) => {
        const enabled = record.status === 'ENABLE'
        const recordId = String(record.id ?? '')
        return <Switch checked={enabled} loading={togglingId === recordId} onChange={(checked) => onToggleStatus(record, checked)} />
      }
    },
    {
      dataIndex: 'status',
      filters: true,
      onFilter: true,
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: getEnum().Enum.Status,
      fieldProps: {
        placeholder: <FormattedMessage id="mt.xuanzezhuangtai" />
      }
    }
  ]
}
