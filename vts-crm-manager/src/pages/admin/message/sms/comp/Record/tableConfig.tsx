import { Tag } from 'antd'

import type { ProColumns } from '@/components/Admin/StandardTable'
import type { SmsDeliveryReceiveStatus, SmsDeliverySendStatus, SmsLogRecord } from '@/services/api/sms'

const SEND_STATUS_META: Record<SmsDeliverySendStatus, { label: string; color: string }> = {
  PENDING: { label: '待发送', color: 'default' },
  SENDING: { label: '发送中', color: 'processing' },
  SUCCESS: { label: '成功', color: 'success' },
  FAILED: { label: '失败', color: 'error' }
}

const RECEIVE_STATUS_META: Record<SmsDeliveryReceiveStatus, { label: string; color: string }> = {
  PENDING: { label: '待发送', color: 'default' },
  WAITING: { label: '等待返回', color: 'warning' },
  SUCCESS: { label: '已送达', color: 'success' },
  FAILED: { label: '接收失败', color: 'error' }
}

export function getRecordColumns(): ProColumns<SmsLogRecord>[] {
  return [
    {
      title: '发送时间',
      dataIndex: 'createTime',
      hideInSearch: true,
      fixed: 'left',
      width: 180
    },
    {
      title: '事件摘要',
      dataIndex: 'summary',
      hideInSearch: true,
      ellipsis: true,
      width: 220
    },
    {
      title: '通道 / 服务商',
      dataIndex: 'provider',
      hideInSearch: true,
      width: 150
    },
    {
      title: '发送场景',
      dataIndex: 'scene',
      hideInSearch: true,
      width: 130
    },
    {
      title: '接收手机号',
      dataIndex: 'recipient',
      hideInSearch: true,
      width: 150
    },
    {
      title: '地区',
      dataIndex: 'region',
      hideInSearch: true,
      width: 100
    },
    {
      title: '发送状态',
      dataIndex: 'sendStatus',
      hideInSearch: true,
      width: 110,
      render: (_, record) => {
        const meta = SEND_STATUS_META[record.sendStatus] || SEND_STATUS_META.PENDING
        return (
          <Tag color={meta.color} className="!m-0">
            {meta.label}
          </Tag>
        )
      }
    },
    {
      title: '接收状态',
      dataIndex: 'receiveStatus',
      hideInSearch: true,
      width: 110,
      render: (_, record) => {
        const meta = RECEIVE_STATUS_META[record.receiveStatus] || RECEIVE_STATUS_META.WAITING
        return (
          <Tag color={meta.color} className="!m-0">
            {meta.label}
          </Tag>
        )
      }
    },
    {
      title: '操作人',
      dataIndex: 'createBy',
      width: 130,
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: '操作人账号',
        allowClear: true
      }
    },
    {
      title: '关键词',
      dataIndex: 'keyword',
      hideInTable: true,
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: '搜索事件摘要 / 通道关键词',
        allowClear: true
      }
    },
    {
      title: '日志级别',
      dataIndex: 'logLevel',
      hideInTable: true,
      valueType: 'select',
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: '选择日志级别',
        allowClear: true,
        options: [
          { label: 'INFO (正常)', value: 'INFO' },
          { label: 'WARN (警告)', value: 'WARN' },
          { label: 'ERROR (失败)', value: 'ERROR' }
        ]
      }
    },
    {
      title: '时间范围',
      dataIndex: 'dateRangeNoTime',
      valueType: 'dateRange',
      hideInTable: true,
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: ['开始日期', '结束日期'],
        style: { width: '100%' }
      }
    }
  ]
}
