import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'
import { Tag } from 'antd'

import { getEnum } from '@/constants/enum'

const STATUS_META: Record<EmailSend.SendStatus, { zh: string; en: string; color: string }> = {
  SENDING: { zh: '待发送', en: 'Pending', color: 'blue' },
  SUCCESS: { zh: '已发送', en: 'Sent', color: 'success' },
  FAIL: { zh: '发送失败', en: 'Failed', color: 'error' },
  CANCELLED: { zh: '已取消', en: 'Cancelled', color: 'warning' }
}

export const getColumns = (): ProColumns<EmailSend.EmailSendListItem>[] => {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const statusOptions = (Object.keys(STATUS_META) as EmailSend.SendStatus[]).map((key) => ({
    value: key,
    label: isZh ? STATUS_META[key].zh : STATUS_META[key].en
  }))

  return [
    {
      title: <FormattedMessage id="mt.biaoti" />,
      dataIndex: 'title',
      hideInSearch: true,
      ellipsis: true,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 180,
      fixed: 'left'
    },
    {
      title: <FormattedMessage id="mt.zhuangtai" />,
      dataIndex: 'status',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 120,
      render: (_, record) => {
        const meta = record.status && STATUS_META[record.status]
        if (!meta) return '--'
        return <Tag color={meta.color}>{isZh ? meta.zh : meta.en}</Tag>
      }
    },
    {
      title: <FormattedMessage id="mt.jieshouduixiang" />,
      dataIndex: 'recipientType',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 150,
      valueEnum: getEnum().Enum.MessageRecipientType
    },
    {
      title: <FormattedMessage id="mt.fasongshijian" />,
      dataIndex: 'scheduledTime',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 170,
      renderText: (_, record) => record.scheduledTime || record.createTime || '--'
    },
    {
      title: <FormattedMessage id="mt.caozuoren" />,
      dataIndex: 'account',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 140
    },

    // 表单搜索项
    {
      dataIndex: 'title',
      filters: true,
      onFilter: true,
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[160px]',
        placeholder: intl.formatMessage({ id: 'mt.biaoti' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'status',
      filters: true,
      onFilter: true,
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[150px]',
        placeholder: intl.formatMessage({ id: 'common.status' }),
        options: statusOptions
      },
      valueType: 'select',
      colSize: 0.9
    },
    {
      dataIndex: 'dateRange',
      hideInTable: true,
      hideInSearch: false,
      formItemProps: {
        label: ''
      },
      valueType: 'dateRange',
      fieldProps: {
        className: '!w-[250px]',
        placeholder: [intl.formatMessage({ id: 'common.startDate' }), intl.formatMessage({ id: 'common.endDate' })]
      },
      colSize: 0.9
    }
  ]
}
