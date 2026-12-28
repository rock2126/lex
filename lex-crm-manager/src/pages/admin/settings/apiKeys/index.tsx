import { DeleteOutlined, EditOutlined, KeyOutlined, PlusOutlined, ReloadOutlined, SyncOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Input, message, Popconfirm, Segmented, Select, Space, Table, Tabs, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useEffect, useState } from 'react'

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

import Clusters from './Clusters'
import { ManagerApiKeyModal, OneTimeSecretModal } from './ManagerApiKeyModal'
import type { ManagerApiKeyPayload, ManagerApiKeyRecord, ManagerApiKeyStatus, ManagerApiKeyType } from './model'
import PartnerBrokers from './PartnerBrokers'
import Personalization from './Personalization'

const { Text } = Typography

const labels = { MANAGER: 'Manager', TRADING: 'Trading' }

function mapSymbolGroupsToWildcardTree(nodes: readonly SymbolGroup.SymbolGroupTreeItem[], parentPath = ''): WildcardTreeNode[] {
  return nodes.map((node) => {
    const label = node.title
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
    const code = item.groupCode?.trim()
    if (!code || item.status !== 'ENABLE') continue
    const folder = (item.directoryPath || '').replace(/^\/+|\/+$/g, '')
    const relative = folder && !code.includes('/') ? folder + '/' + code : code
    const path = relative.startsWith(root + '/') ? relative : root + '/' + relative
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

async function loadAccountGroups() {
  const groups: AccountGroup.AccountGroupPageListItem[] = []
  for (let current = 1; ; current++) {
    const res = await getAccountGroupPageList({ current, size: 200 })
    if (!res.success || !Array.isArray(res.data?.records)) throw new Error('账户组加载失败')
    groups.push(...res.data.records)
    if (!res.data.records.length || current >= Number(res.data.pages || 1)) break
  }
  return buildAccountGroupWildcardTree(groups)
}

export default function SettingsHubApiKeysPage() {
  const [activeKey, setActiveKey] = useState('apiKey')
  const [keyType, setKeyType] = useState<ManagerApiKeyType>('MANAGER')
  const [revision, setRevision] = useState(0)
  const refresh = () => setRevision((value) => value + 1)
  const [loading, setLoading] = useState(false)
  const [records, setRecords] = useState<ManagerApiKeyRecord[]>([])
  const [total, setTotal] = useState(0)
  const [managerCount, setManagerCount] = useState(0)
  const [tradingCount, setTradingCount] = useState(0)
  const [backendError, setBackendError] = useState<string | undefined>(undefined)

  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<ManagerApiKeyStatus | undefined>(undefined)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [accountGroupTree, setAccountGroupTree] = useState<WildcardTreeNode[]>([])
  const [symbolGroupTree, setSymbolGroupTree] = useState<WildcardTreeNode[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<ManagerApiKeyRecord | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [oneTimeSecret, setOneTimeSecret] = useState<{ keyName: string; secret: string } | null>(null)

  useEffect(() => {
    if (activeKey !== 'apiKey') return
    let current = true
    setLoading(true)
    setRecords([])
    setBackendError(undefined)
    getManagerApiKeyList({
      current: page,
      size: pageSize,
      type: keyType,
      keyword: keyword || undefined,
      status: statusFilter
    }).then((res) => {
      if (!current) return
      setLoading(false)
      if (!res.success || !Array.isArray(res.data?.records)) {
        setBackendError(res.message || '加载 API Key 列表失败')
        setTotal(0)
        setManagerCount(0)
        setTradingCount(0)
        return
      }
      setRecords(res.data.records)
      setTotal(Number(res.data.total))
      setManagerCount(Number(res.data.managerCount ?? 0))
      setTradingCount(Number(res.data.tradingCount ?? 0))
    })
    return () => {
      current = false
    }
  }, [page, pageSize, keyword, statusFilter, keyType, activeKey, revision])

  useEffect(() => {
    if (!modalOpen) return
    let current = true
    setAccountGroupTree([])
    setSymbolGroupTree([])
    loadAccountGroups()
      .then((tree) => {
        if (current) setAccountGroupTree(tree)
      })
      .catch(() => {
        if (current) message.warning('账户组加载失败，请重新打开表单重试')
      })
    if (keyType === 'MANAGER') {
      getSymbolGroupTree({})
        .then((res) => {
          if (!res.success || !Array.isArray(res.data)) throw new Error('品种组加载失败')
          if (current) setSymbolGroupTree(mapSymbolGroupsToWildcardTree(res.data))
        })
        .catch(() => {
          if (current) message.warning('品种组加载失败，可手动输入范围')
        })
    }
    return () => {
      current = false
    }
  }, [modalOpen, keyType])

  const handleCreateOrUpdate = async (payload: ManagerApiKeyPayload, editingId?: string) => {
    setSubmitting(true)
    if (editingId) {
      const res = await updateManagerApiKey({ ...payload, id: editingId })
      setSubmitting(false)
      if (!res.success) {
        message.error(res.message || '更新 API Key 失败')
        return
      }
      message.success('API Key 已更新')
      setModalOpen(false)
      setEditingRecord(null)
      refresh()
      return
    }

    const res = await createManagerApiKey(payload)
    setSubmitting(false)
    if (!res.success || !res.data?.apiKeySecret) {
      message.error(res.message || '创建 API Key 失败')
      return
    }
    setModalOpen(false)
    setEditingRecord(null)
    setOneTimeSecret({
      keyName: res.data.record?.name || payload.name,
      secret: res.data.apiKeySecret
    })
    if (page !== 1) setPage(1)
    else refresh()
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
    refresh()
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
    refresh()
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
    if (records.length === 1 && page > 1) setPage(page - 1)
    else refresh()
  }

  const columns: ColumnsType<ManagerApiKeyRecord> = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 195, render: (id: string) => <Text copyable>{id}</Text> },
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
      title: '密钥掩码',
      dataIndex: 'maskedKey',
      key: 'maskedKey',
      width: 200,
      render: (val?: string) => (val ? <Text code>{val}</Text> : '-')
    },
    {
      title: '交易账户（组）',
      dataIndex: 'accountGroupScope',
      key: 'accountGroupScope',
      width: 180,
      ellipsis: true,
      render: (val?: string) => <Text code>{val || '无'}</Text>
    },
    {
      title: keyType === 'TRADING' ? '默认账户组（仅行情）' : '品种组范围',
      key: 'quoteScope',
      width: 160,
      ellipsis: true,
      render: (_, record) => <Text code>{(record.type === 'TRADING' ? record.defaultAccountGroup : record.symbolGroupScope) || '无'}</Text>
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
      width: 288,
      render: (_: unknown, record) => {
        const isBusy = !!busyId
        return (
          <Space size={4}>
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              disabled={isBusy}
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
              disabled={isBusy}
              onConfirm={() => handleToggleStatus(record)}
            >
              <Button type="link" size="small" disabled={isBusy}>
                {record.status === 'ENABLED' ? '禁用' : '启用'}
              </Button>
            </Popconfirm>
            <Popconfirm
              title="确认重置 API KEY 密钥？"
              description="重置后旧密钥立即失效，新密钥仅展示一次。"
              okText="确认重置"
              cancelText="取消"
              disabled={isBusy}
              onConfirm={() => handleRotateSecret(record)}
            >
              <Button type="link" size="small" icon={<SyncOutlined />} disabled={isBusy}>
                重置密钥
              </Button>
            </Popconfirm>
            <Popconfirm
              title="确认删除该 API Key？"
              okText="删除"
              cancelText="取消"
              disabled={isBusy}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="link" size="small" danger icon={<DeleteOutlined />} loading={busyId === record.id} disabled={isBusy}>
                删除
              </Button>
            </Popconfirm>
          </Space>
        )
      }
    }
  ]

  return (
    <PageContainer pageBgColorMode="gray">
      <Card>
        <Tabs
          activeKey={activeKey}
          onChange={setActiveKey}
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
                  {backendError && <Alert type="error" showIcon message={backendError} />}

                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                    <Space wrap>
                      <Segmented<ManagerApiKeyType>
                        value={keyType}
                        options={[
                          { label: 'Manager (' + managerCount + ')', value: 'MANAGER' },
                          { label: 'Trading (' + tradingCount + ')', value: 'TRADING' }
                        ]}
                        onChange={(type) => {
                          setKeyType(type)
                          setPage(1)
                          setRecords([])
                        }}
                      />
                      <Input.Search
                        allowClear
                        style={{ width: 240 }}
                        placeholder="搜索名称 / ID / 备注 / 密钥掩码"
                        onSearch={(value) => {
                          setKeyword(value.trim())
                          setPage(1)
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
                    <Space wrap>
                      <Button icon={<ReloadOutlined />} loading={loading} onClick={refresh}>
                        刷新
                      </Button>
                      <Button
                        type="primary"
                        disabled={!!busyId}
                        icon={<PlusOutlined />}
                        onClick={() => {
                          setEditingRecord(null)
                          setModalOpen(true)
                        }}
                      >
                        添加 {labels[keyType]} API Key
                      </Button>
                    </Space>
                  </div>

                  <Table<ManagerApiKeyRecord>
                    rowKey="id"
                    loading={loading}
                    columns={columns}
                    dataSource={records}
                    scroll={{ x: 1760 }}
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
              label: '合作券商',
              children: activeKey === 'partnerBroker' ? <PartnerBrokers /> : null
            },
            {
              key: 'personalization',
              label: '个性化',
              children: <Personalization />
            },
            {
              key: 'cluster',
              label: 'Cluster',
              children: <Clusters />
            }
          ]}
        />
      </Card>

      <ManagerApiKeyModal
        open={modalOpen}
        keyType={keyType}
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
