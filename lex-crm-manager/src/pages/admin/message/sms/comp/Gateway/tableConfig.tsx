import { Tag } from 'antd'

import type { ProColumns } from '@/components/Admin/StandardTable'
import type { SmsConfigItem } from '@/services/api/sms'

import {
  getSmsProviderLabel,
  isSmsEnabled,
  maskSecret,
  SMS_PROVIDER_OPTIONS,
  SMS_STATUS_DISABLE,
  SMS_STATUS_ENABLE
} from '../../smsHelpers'

export function getGatewayColumns(): ProColumns<SmsConfigItem>[] {
  return [
    {
      title: '网关资源编号',
      dataIndex: 'smsCode',
      fixed: 'left',
      width: 180,
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: '输入资源编号 (smsCode)',
        allowClear: true
      }
    },
    {
      title: '通道服务商',
      dataIndex: 'category',
      valueType: 'select',
      width: 180,
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: '选择服务商',
        allowClear: true,
        options: SMS_PROVIDER_OPTIONS.map((item) => ({ label: item.label, value: item.value }))
      },
      render: (_, record) => (
        <Tag color="geekblue" className="!m-0">
          {getSmsProviderLabel(record.category, record.categoryName)}
        </Tag>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      valueType: 'select',
      width: 110,
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: '选择状态',
        allowClear: true,
        options: [
          { label: '启用', value: SMS_STATUS_ENABLE },
          { label: '禁用', value: SMS_STATUS_DISABLE }
        ]
      },
      render: (_, record) =>
        isSmsEnabled(record.status) ? (
          <Tag color="success" className="!m-0">
            启用
          </Tag>
        ) : (
          <Tag color="default" className="!m-0">
            禁用
          </Tag>
        )
    },
    {
      title: '短信签名 / Service SID',
      dataIndex: 'signName',
      hideInSearch: true,
      ellipsis: true,
      width: 180,
      renderText: (val: string | undefined) => val || '—'
    },
    {
      title: '模板 ID',
      dataIndex: 'templateId',
      hideInSearch: true,
      ellipsis: true,
      width: 180,
      renderText: (val: string | undefined) => val || '—'
    },
    {
      title: '服务区域 / Endpoint',
      dataIndex: 'regionId',
      hideInSearch: true,
      ellipsis: true,
      width: 180,
      renderText: (val: string | undefined) => val || '—'
    },
    {
      title: 'AccessKey / SID',
      dataIndex: 'accessKey',
      hideInSearch: true,
      width: 160,
      renderText: (val: string | undefined) => maskSecret(val)
    },
    {
      title: '更新时间',
      dataIndex: 'updateTime',
      hideInSearch: true,
      width: 170,
      renderText: (val: string | undefined, record: SmsConfigItem) => val || record.createTime || '—'
    }
  ]
}
