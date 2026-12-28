import { Tag, Tooltip } from 'antd'

import type { ProColumns } from '@/components/Admin/StandardTable'
import type { SmsTemplateItem } from '@/services/api/sms'

import {
  getSmsProviderLabel,
  getSmsSceneLabel,
  isSmsEnabled,
  SMS_PROVIDER_OPTIONS,
  SMS_STATUS_DISABLE,
  SMS_STATUS_ENABLE
} from '../../smsHelpers'

export function getTemplateColumns(): ProColumns<SmsTemplateItem>[] {
  return [
    {
      title: '模板名称',
      dataIndex: 'templateName',
      hideInSearch: true,
      fixed: 'left',
      width: 180,
      renderText: (val: string | undefined, record: SmsTemplateItem) => val || record.smsCode
    },
    {
      title: '资源编号',
      dataIndex: 'smsCode',
      width: 160,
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
      width: 160,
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
      title: '发送场景',
      dataIndex: 'scenes',
      hideInSearch: true,
      width: 220,
      render: (_, record) => (
        <div className="flex flex-wrap gap-1">
          {record.scenes.map((scene) => (
            <Tag key={scene} color="blue" className="!m-0">
              {getSmsSceneLabel(scene)}
            </Tag>
          ))}
        </div>
      )
    },
    {
      title: '模板 ID',
      dataIndex: 'templateId',
      hideInSearch: true,
      width: 160,
      renderText: (val: string | undefined) => val || '—'
    },
    {
      title: '短信签名',
      dataIndex: 'signName',
      hideInSearch: true,
      width: 150,
      renderText: (val: string | undefined) => val || '—'
    },
    {
      title: '状态',
      dataIndex: 'status',
      valueType: 'select',
      width: 100,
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
      title: '模板内容',
      dataIndex: 'content',
      hideInSearch: true,
      width: 260,
      render: (_, record) =>
        record.content ? (
          <Tooltip title={record.content}>
            <span className="line-clamp-1">{record.content}</span>
          </Tooltip>
        ) : (
          '—'
        )
    },
    {
      title: '更新时间',
      dataIndex: 'updateTime',
      hideInSearch: true,
      width: 170,
      renderText: (val: string | undefined, record: SmsTemplateItem) => val || record.createTime || '—'
    }
  ]
}
