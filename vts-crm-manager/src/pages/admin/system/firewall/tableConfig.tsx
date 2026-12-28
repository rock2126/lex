import { DeleteOutlined, EditOutlined } from '@ant-design/icons'
import { Button, Popconfirm, Space, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React from 'react'

import { FIREWALL_ACTION_META, FIREWALL_RULE_STATUS_META, FIREWALL_SCOPE_META, type FirewallRuleRecord } from './model'

const { Text } = Typography

export interface FirewallTableColumnHandlers {
  onEdit: (record: FirewallRuleRecord) => void
  onDelete: (record: FirewallRuleRecord) => Promise<void>
  busyId?: string | null
}

export function getFirewallColumns(handlers: FirewallTableColumnHandlers): ColumnsType<FirewallRuleRecord> {
  return [
    {
      title: '规则 ID',
      dataIndex: 'id',
      key: 'id',
      width: 120,
      ellipsis: true
    },
    {
      title: '动作',
      dataIndex: 'action',
      key: 'action',
      width: 110,
      render: (action: FirewallRuleRecord['action']) => {
        const meta = FIREWALL_ACTION_META[action]
        return <Tag color={meta?.color || 'default'}>{meta?.label || action}</Tag>
      }
    },
    {
      title: '生效端',
      dataIndex: 'scope',
      key: 'scope',
      width: 100,
      render: (scope: FirewallRuleRecord['scope']) => {
        const meta = FIREWALL_SCOPE_META[scope]
        return <Tag color={meta?.color || 'default'}>{meta?.label || scope}</Tag>
      }
    },
    {
      title: 'IP / CIDR / 范围',
      dataIndex: 'ipExpression',
      key: 'ipExpression',
      width: 210,
      render: (val: string, record) => (
        <Text code delete={record.status === 'PENDING_DELETE'}>
          {val}
        </Text>
      )
    },
    {
      title: '配置状态',
      dataIndex: 'status',
      key: 'status',
      width: 150,
      render: (status: FirewallRuleRecord['status'], record) => {
        const meta = FIREWALL_RULE_STATUS_META[status]
        return (
          <Space size={4}>
            <Tag color={meta?.color || 'default'}>{meta?.label || status}</Tag>
            {!record.enabled ? <Tag color="default">已停用</Tag> : null}
          </Space>
        )
      }
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
      ellipsis: true,
      render: (val?: string) => val || '-'
    },
    {
      title: '更新人 / 时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 200,
      render: (_: unknown, record) => (
        <Space direction="vertical" size={0}>
          <Text>{record.updatedBy || record.createdBy || '-'}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {record.updatedAt || record.createdAt || '-'}
          </Text>
        </Space>
      )
    },
    {
      title: '操作',
      key: 'operations',
      fixed: 'right',
      width: 150,
      render: (_: unknown, record) => {
        const isPendingDelete = record.status === 'PENDING_DELETE'
        const isBusy = handlers.busyId === record.id
        return (
          <Space size={8}>
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              disabled={isPendingDelete || isBusy}
              onClick={() => handlers.onEdit(record)}
            >
              编辑
            </Button>
            <Popconfirm
              title="确认逻辑删除该防火墙规则？"
              description="删除后规则会标记为待删除，点击“应用生效”后正式生效。"
              okText="确认删除"
              cancelText="取消"
              disabled={isPendingDelete || isBusy}
              onConfirm={() => handlers.onDelete(record)}
            >
              <Button type="link" size="small" danger icon={<DeleteOutlined />} loading={isBusy} disabled={isPendingDelete}>
                删除
              </Button>
            </Popconfirm>
          </Space>
        )
      }
    }
  ]
}
