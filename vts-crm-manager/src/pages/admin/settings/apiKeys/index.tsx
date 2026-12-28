import { DeleteOutlined, EditOutlined, KeyOutlined, PlusOutlined, ReloadOutlined, SyncOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Input, message, Popconfirm, Select, Space, Table, Tabs, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import type { WildcardTreeNode } from '@/components/Admin/WildcardCascader'
import {
  createManagerApiKey,
  deleteManagerApiKey,
  getManagerApiKeyList,
  rotateManagerApiKeySecret,
  toggleManagerApiKeyStatus,
  updateManagerApiKey
} from '@/services/api/settings'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import { getSymbolGroupTree } from '@/services/api/tradeCore/symbolGroup'

import { ManagerApiKeyModal, OneTimeSecretModal } from './ManagerApiKeyModal'
import type { ManagerApiKeyPayload, ManagerApiKeyRecord, ManagerApiKeyStatus } from './model'

const { Text } = Typography

const FALLBACK_ACCOUNT_GROUP_TREE: WildcardTreeNode[] = [
  {
    key: 'Real',
    label: 'Real',
    path: 'Real',
    children: [
      { key: 'Real/Standard', label: 'Standard', path: 'Real/Standard', isLeaf: true },
      { key: 'Real/ECN', label: 'ECN', path: 'Real/ECN', isLeaf: true }
    ]
  },
  {
    key: 'Demo',
    label: 'Demo',
    path: 'Demo',
    children: [{ key: 'Demo/Standard', label: 'Standard', path: 'Demo/Standard', isLeaf: true }]
  }
]

const FALLBACK_SYMBOL_GROUP_TREE: WildcardTreeNode[] = [
  {
    key: 'Forex',
    label: 'Forex',
    path: 'Forex',
    children: [
      { key: 'Forex/EURUSD', label: 'EURUSD', path: 'Forex/EURUSD', isLeaf: true },
      { key: 'Forex/GBPUSD', label: 'GBPUSD', path: 'Forex/GBPUSD', isLeaf: true }
    ]
  },
  {
    key: 'Metals',
    label: 'Metals',
    path: 'Metals',
    children: [{ key: 'Metals/XAUUSD', label: 'XAUUSD', path: 'Metals/XAUUSD', isLeaf: true }]
  }
]

interface RawSymbolTreeNode {
  id?: string | number
  groupName?: string
  name?: string
  children?: RawSymbolTreeNode[]
}

function mapSymbolGroupsToWildcardTree(nodes: readonly RawSymbolTreeNode[], parentPath = ''): WildcardTreeNode[] {
  return nodes.map((node, index) => {
    const label = String(node.groupName || node.name || node.id || `Group-${index}`)
    const path = parentPath ? `${parentPath}/${label}` : label
    const children =
      Array.isArray(node.children) && node.children.length > 0 ? mapSymbolGroupsToWildcardTree(node.children, path) : undefined
    return {
      key: String(node.id ?? path),
      label,
      path,
      isLeaf: !children,
      children
    }
  })
}

function buildAccountGroupWildcardTree(records: readonly AccountGroup.AccountGroupPageListItem[]): WildcardTreeNode[] {
  const buckets = new Map<string, WildcardTreeNode[]>()
  for (const item of records) {
    const root = item.rootType || (item.isSimulate ? 'Demo' : 'Real')
    const code = String(item.groupCode || item.groupName || item.id || '')
    if (!code) continue
    const path = `${root}/${code}`
    const list = buckets.get(root) ?? []
    list.push({
      key: String(item.id ?? path),
      label: item.groupName ? `${code} (${item.groupName})` : code,
      path,
      isLeaf: true
    })
    buckets.set(root, list)
  }
  const roots: WildcardTreeNode[] = []
  buckets.forEach((children, root) => {
    roots.push({
      key: root,
      label: root,
      path: root,
      children
    })
  })
  return roots
}

export default function SettingsHubApiKeysPage() {
  const [loading, setLoading] = useState(false)
  const [records, setRecords] = useState<ManagerApiKeyRecord[]>([])
  const [total, setTotal] = useState(0)
  const [managerCount, setManagerCount] = useState(0)
  const [tradingCount, setTradingCount] = useState(0)
  const [pendingBackend, setPendingBackend] = useState(false)
  const [backendError, setBackendError] = useState<string | undefined>(undefined)

  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<ManagerApiKeyStatus | undefined>(undefined)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [accountGroupTree, setAccountGroupTree] = useState<WildcardTreeNode[]>(FALLBACK_ACCOUNT_GROUP_TREE)
  const [symbolGroupTree, setSymbolGroupTree] = useState<WildcardTreeNode[]>(FALLBACK_SYMBOL_GROUP_TREE)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<ManagerApiKeyRecord | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [oneTimeSecret, setOneTimeSecret] = useState<{ keyName: string; secret: string } | null>(null)

  const loadList = useCallback(async () => {
    setLoading(true)
    const res = await getManagerApiKeyList({
      current: page,
      size: pageSize,
      keyword: keyword.trim() || undefined,
      status: statusFilter
    })
    if (res.pendingBackend) {
      setPendingBackend(true)
      setBackendError(res.message)
      setRecords([])
      setTotal(0)
    } else if (res.success && res.data) {
      setPendingBackend(false)
      setBackendError(undefined)
      const list = Array.isArray(res.data.records) ? res.data.records : []
      setRecords(list)
      setTotal(Number(res.data.total ?? list.length))
      setManagerCount(
        typeof res.data.managerCount === 'number' ? res.data.managerCount : list.filter((item) => item.type === 'MANAGER').length
      )
      setTradingCount(
        typeof res.data.tradingCount === 'number' ? res.data.tradingCount : list.filter((item) => item.type === 'TRADING').length
      )
    } else {
      setPendingBackend(false)
      setBackendError(res.message || '加载 API Key 列表失败')
    }
    setLoading(false)
  }, [page, pageSize, keyword, statusFilter])

  useEffect(() => {
    loadList()
  }, [loadList])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [agRes, sgRes] = await Promise.all([getAccountGroupPageList({ current: 1, size: 200 }), getSymbolGroupTree({})])
        if (!active) return
        if (agRes?.success && Array.isArray(agRes.data?.records) && agRes.data.records.length > 0) {
          const built = buildAccountGroupWildcardTree(agRes.data.records)
          if (built.length > 0) setAccountGroupTree(built)
        }
        if (sgRes?.success && Array.isArray(sgRes.data) && sgRes.data.length > 0) {
          const built = mapSymbolGroupsToWildcardTree(sgRes.data as unknown as RawSymbolTreeNode[])
          if (built.length > 0) setSymbolGroupTree(built)
        }
      } catch {
        // Keep fallback trees if optional catalog lookup fails.
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const handleCreateOrUpdate = async (payload: ManagerApiKeyPayload, editingId?: string) => {
    setSubmitting(true)
    if (editingId) {
      const res = await updateManagerApiKey({ ...payload, id: editingId })
      setSubmitting(false)
      if (!res.success) {
        message.error(res.message || '更新 API Key 失败')
        return
      }
      message.success('Manager API Key 已更新')
      setModalOpen(false)
      setEditingRecord(null)
      await loadList()
      return
    }

    const res = await createManagerApiKey(payload)
    setSubmitting(false)
    if (!res.success || !res.data?.apiKeySecret) {
      message.error(res.message || '创建 Manager API Key 失败')
      return
    }
    setModalOpen(false)
    setEditingRecord(null)
    setOneTimeSecret({
      keyName: res.data.record?.name || payload.name,
      secret: res.data.apiKeySecret
    })
    await loadList()
  }

  const handleToggleStatus = async (record: ManagerApiKeyRecord) => {
    const nextStatus: ManagerApiKeyStatus = record.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
    setBusyId(record.id)
    const res = await toggleManagerApiKeyStatus(record.id, nextStatus)
    setBusyId(null)
    if (!res.success) {
      message.error(res.message || '切换 API Key 状态失败')
      return
    }
    message.success(nextStatus === 'ENABLED' ? '已启用该 API Key' : '已禁用该 API Key（调用将返回权限不足）')
    await loadList()
  }

  const handleRotateSecret = async (record: ManagerApiKeyRecord) => {
    setBusyId(record.id)
    const res = await rotateManagerApiKeySecret(record.id)
    setBusyId(null)
    if (!res.success || !res.data?.apiKeySecret) {
      message.error(res.message || '重置 API Key 密钥失败')
      return
    }
    setOneTimeSecret({
      keyName: record.name,
      secret: res.data.apiKeySecret
    })
    await loadList()
  }

  const handleDelete = async (record: ManagerApiKeyRecord) => {
    setBusyId(record.id)
    const res = await deleteManagerApiKey(record.id)
    setBusyId(null)
    if (!res.success) {
      message.error(res.message || '删除 API Key 失败')
      return
    }
    message.success('已删除 API Key')
    await loadList()
  }

  const columns = useMemo<ColumnsType<ManagerApiKeyRecord>>(
    () => [
      { title: 'ID', dataIndex: 'id', key: 'id', width: 110, ellipsis: true },
      { title: '名称', dataIndex: 'name', key: 'name', width: 180, ellipsis: true },
      {
        title: '类型',
        dataIndex: 'type',
        key: 'type',
        width: 100,
        render: (type: ManagerApiKeyRecord['type']) => (
          <Tag color={type === 'MANAGER' ? 'blue' : 'default'}>{type === 'MANAGER' ? 'Manager' : 'Trading'}</Tag>
        )
      },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        width: 90,
        render: (status: ManagerApiKeyStatus) => (
          <Tag color={status === 'ENABLED' ? 'success' : 'default'}>{status === 'ENABLED' ? '启用' : '禁用'}</Tag>
        )
      },
      {
        title: '密钥前缀',
        dataIndex: 'maskedKey',
        key: 'maskedKey',
        width: 150,
        render: (val?: string) => (val ? <Text code>{val}</Text> : '-')
      },
      {
        title: '交易账户（组）',
        dataIndex: 'accountGroupScope',
        key: 'accountGroupScope',
        width: 180,
        ellipsis: true,
        render: (val?: string) => <Text code>{val || '*'}</Text>
      },
      {
        title: '品种组范围',
        dataIndex: 'symbolGroupScope',
        key: 'symbolGroupScope',
        width: 160,
        ellipsis: true,
        render: (val?: string) => <Text code>{val || '*'}</Text>
      },
      {
        title: 'IP 白名单',
        dataIndex: 'ipWhitelist',
        key: 'ipWhitelist',
        width: 160,
        render: (ips?: string[]) =>
          ips && ips.length > 0 ? (
            <Tooltip title={ips.join(', ')}>
              <Tag>{ips.length} 条 CIDR</Tag>
            </Tooltip>
          ) : (
            <Text type="secondary">不限</Text>
          )
      },
      {
        title: '创建人 / 创建时间',
        key: 'createdAt',
        width: 180,
        render: (_: unknown, record) => (
          <Space direction="vertical" size={0}>
            <Text>{record.createdBy || '-'}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {record.createdAt || '-'}
            </Text>
          </Space>
        )
      },
      {
        title: '操作',
        key: 'actions',
        fixed: 'right',
        width: 240,
        render: (_: unknown, record) => {
          const isBusy = busyId === record.id
          const isTrading = record.type === 'TRADING'
          return (
            <Space size={4}>
              <Button
                type="link"
                size="small"
                icon={<EditOutlined />}
                disabled={isBusy || isTrading}
                onClick={() => {
                  setEditingRecord(record)
                  setModalOpen(true)
                }}
              >
                编辑
              </Button>
              <Popconfirm
                title={record.status === 'ENABLED' ? '确认禁用该 API Key？' : '确认启用该 API Key？'}
                description={record.status === 'ENABLED' ? '禁用后该密钥所有请求将返回“权限不足”。' : undefined}
                okText="确认"
                cancelText="取消"
                disabled={isBusy || isTrading}
                onConfirm={() => handleToggleStatus(record)}
              >
                <Button type="link" size="small" disabled={isBusy || isTrading}>
                  {record.status === 'ENABLED' ? '禁用' : '启用'}
                </Button>
              </Popconfirm>
              <Popconfirm
                title="确认重置 API KEY 密钥？"
                description="重置后旧密钥立即失效，新密钥仅展示一次。"
                okText="确认重置"
                cancelText="取消"
                disabled={isBusy || isTrading}
                onConfirm={() => handleRotateSecret(record)}
              >
                <Button type="link" size="small" icon={<SyncOutlined />} disabled={isBusy || isTrading}>
                  重置密钥
                </Button>
              </Popconfirm>
              <Popconfirm
                title="确认永久删除该 API Key？"
                okText="删除"
                cancelText="取消"
                disabled={isBusy || isTrading}
                onConfirm={() => handleDelete(record)}
              >
                <Button type="link" size="small" danger icon={<DeleteOutlined />} loading={isBusy} disabled={isTrading}>
                  删除
                </Button>
              </Popconfirm>
            </Space>
          )
        }
      }
    ],
    [busyId]
  )

  return (
    <PageContainer pageBgColorMode="gray">
      <Card>
        <Tabs
          defaultActiveKey="apiKey"
          items={[
            {
              key: 'apiKey',
              label: (
                <Space size={6}>
                  <KeyOutlined />
                  <span>API Key</span>
                </Space>
              ),
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  {pendingBackend ? (
                    <Alert
                      type="warning"
                      showIcon
                      message="Manager API Key 后端服务待接入（Wave-3 `/api/blade-system/manager-api-key/*` 返回 404）"
                      description="已实现数据权限 WildcardCascader、18 项读写/只读行为权限矩阵、CIDR IP 白名单与 Webhook 校验及一次性密钥弹窗；写操作保持失败关闭，绝不在浏览器本地持久化明文密钥。"
                    />
                  ) : backendError ? (
                    <Alert type="error" showIcon message={backendError} />
                  ) : null}

                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                    <Space wrap>
                      <Tag color="blue">Manager ({managerCount})</Tag>
                      <Tooltip title="API KEY - Trading 暂不做，仅展示只读计数">
                        <Tag color="default">Trading ({tradingCount}) · 暂不做</Tag>
                      </Tooltip>
                      <Input.Search
                        allowClear
                        style={{ width: 240 }}
                        placeholder="搜索名称 / ID / 备注"
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        onSearch={() => {
                          setPage(1)
                          loadList()
                        }}
                      />
                      <Select<ManagerApiKeyStatus>
                        allowClear
                        style={{ width: 130 }}
                        placeholder="状态"
                        value={statusFilter}
                        onChange={(val) => {
                          setStatusFilter(val)
                          setPage(1)
                        }}
                        options={[
                          { value: 'ENABLED', label: '启用' },
                          { value: 'DISABLED', label: '禁用' }
                        ]}
                      />
                    </Space>
                    <Space>
                      <Button icon={<ReloadOutlined />} loading={loading} onClick={loadList}>
                        刷新
                      </Button>
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => {
                          setEditingRecord(null)
                          setModalOpen(true)
                        }}
                      >
                        添加 Manager API Key
                      </Button>
                    </Space>
                  </div>

                  <Table<ManagerApiKeyRecord>
                    rowKey="id"
                    loading={loading}
                    columns={columns}
                    dataSource={records}
                    scroll={{ x: 1320 }}
                    pagination={{
                      current: page,
                      pageSize,
                      total,
                      showSizeChanger: true,
                      showTotal: (t) => `共 ${t} 条记录`,
                      onChange: (nextPage, nextSize) => {
                        setPage(nextPage)
                        setPageSize(nextSize)
                      }
                    }}
                  />
                </Space>
              )
            },
            {
              key: 'partnerBroker',
              label: '合作券商（后续版本）',
              disabled: true,
              children: null
            },
            {
              key: 'personalization',
              label: '个性化（待评审）',
              disabled: true,
              children: null
            },
            {
              key: 'cluster',
              label: 'Cluster（后续版本）',
              disabled: true,
              children: null
            }
          ]}
        />
      </Card>

      <ManagerApiKeyModal
        open={modalOpen}
        editingRecord={editingRecord}
        accountGroupTree={accountGroupTree}
        symbolGroupTree={symbolGroupTree}
        submitting={submitting}
        onCancel={() => {
          setModalOpen(false)
          setEditingRecord(null)
        }}
        onSubmit={handleCreateOrUpdate}
      />

      <OneTimeSecretModal
        open={Boolean(oneTimeSecret)}
        keyName={oneTimeSecret?.keyName || ''}
        secretValue={oneTimeSecret?.secret || null}
        onClose={() => setOneTimeSecret(null)}
      />
    </PageContainer>
  )
}
