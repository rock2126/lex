import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SyncOutlined
} from '@ant-design/icons'
import { Alert, Badge, Button, Card, Dropdown, Input, message, Popconfirm, Select, Space, Switch, Table, Tabs, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import type {
  GatewayConnectionStatus,
  GatewayLogItem,
  GatewayRecord,
  GatewaySymbolImportTask,
  GatewayType
} from '@/services/api/tradeEngine'
import {
  extractTradeEngineError,
  fetchAccountGroupWildcardTree,
  fetchSymbolWildcardTree,
  getGatewayList,
  getGatewayLogs,
  isPendingBackendResponse,
  reconnectGateway,
  removeGateway,
  reorderGateways,
  toggleGatewayStatus
} from '@/services/api/tradeEngine'
import type { WildcardTreeNode } from '@/utils/wildcard'

import BrowseSymbolsModal from './BrowseSymbolsModal'
import HistoryTab from './HistoryTab'
import { reorderGatewayList, supportsSymbolSyncActions } from './model'
import PositionDataTab from './PositionDataTab'
import TradeQuoteModal from './TradeQuoteModal'
import UpdateSymbolInfoModal from './UpdateSymbolInfoModal'

const GATEWAY_TYPE_TAG: Record<GatewayType, { label: string; color: string }> = {
  TRADE_QUOTE: { label: 'Trade + Quote', color: 'blue' },
  TRADE: { label: 'Trade', color: 'cyan' },
  QUOTE: { label: 'Quote', color: 'purple' },
  SPLIT: { label: 'Split（已隐藏）', color: 'default' },
  DIVIDEND: { label: 'Dividend（已隐藏）', color: 'default' },
  SWAP: { label: 'Swap（已隐藏）', color: 'default' }
}

const CONNECTION_BADGE: Record<
  GatewayConnectionStatus,
  { status: 'success' | 'processing' | 'error' | 'warning' | 'default'; text: string }
> = {
  CONNECTED: { status: 'success', text: '已连接' },
  CONNECTING: { status: 'processing', text: '重连中' },
  DISCONNECTED: { status: 'error', text: '已断开' },
  BUSY: { status: 'warning', text: 'Trade context is busy' },
  DISABLED: { status: 'default', text: '已禁用' }
}

export default function GatewayManagerPage() {
  const [activeTab, setActiveTab] = useState<string>('all')
  const [loading, setLoading] = useState(false)
  const [gateways, setGateways] = useState<GatewayRecord[]>([])
  const [pendingBanner, setPendingBanner] = useState<string>('')
  const [keyword, setKeyword] = useState('')
  const [typeFilter, setTypeFilter] = useState<string | undefined>(undefined)

  const [accountGroupTree, setAccountGroupTree] = useState<WildcardTreeNode[]>([])
  const [symbolTree, setSymbolTree] = useState<WildcardTreeNode[]>([])

  // Modals state
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingGateway, setEditingGateway] = useState<GatewayRecord | null>(null)
  const [updateInfoGateway, setUpdateInfoGateway] = useState<GatewayRecord | null>(null)
  const [browseGateway, setBrowseGateway] = useState<GatewayRecord | null>(null)
  const [browseOpen, setBrowseOpen] = useState(false)
  const [browseMinimized, setBrowseMinimized] = useState(false)
  const [importTask, setImportTask] = useState<GatewaySymbolImportTask | null>(null)

  // Logs tab state
  const [logsLoading, setLogsLoading] = useState(false)
  const [logs, setLogs] = useState<GatewayLogItem[]>([])
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsPage, setLogsPage] = useState(1)
  const [logsLevel, setLogsLevel] = useState<string | undefined>(undefined)
  const [logsPendingNotice, setLogsPendingNotice] = useState<string>('')

  const loadTrees = useCallback(async () => {
    const [groupTree, symTree] = await Promise.all([fetchAccountGroupWildcardTree(), fetchSymbolWildcardTree()])
    setAccountGroupTree(groupTree)
    setSymbolTree(symTree)
  }, [])

  const loadGateways = useCallback(async () => {
    setLoading(true)
    setPendingBanner('')
    try {
      const res = await getGatewayList({ keyword: keyword.trim() || undefined, gatewayType: typeFilter })
      if (!res?.success) {
        const pending = isPendingBackendResponse(res)
        setPendingBanner(
          pending.pendingBackend
            ? 'Wave-3 网关管理后端接口尚未部署（HTTP 404）。新建/编辑/启停/重连操作将严格 fail-closed 拦截，持仓数据与上游品种浏览仍可复用已有真实接口。'
            : extractTradeEngineError(res, '加载网关列表失败')
        )
        setGateways([])
        return
      }
      const list = Array.isArray(res.data) ? [...res.data].sort((a, b) => a.priority - b.priority) : []
      setGateways(list)
    } finally {
      setLoading(false)
    }
  }, [keyword, typeFilter])

  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    setLogsPendingNotice('')
    try {
      const res = await getGatewayLogs({ current: logsPage, size: 20, level: logsLevel })
      if (!res?.success) {
        const pending = isPendingBackendResponse(res)
        setLogsPendingNotice(
          pending.pendingBackend ? 'Wave-3 网关日志接口尚未部署（HTTP 404）。' : extractTradeEngineError(res, '加载网关日志失败')
        )
        setLogs([])
        setLogsTotal(0)
        return
      }
      setLogs(res.data?.records || [])
      setLogsTotal(res.data?.total || 0)
    } finally {
      setLogsLoading(false)
    }
  }, [logsPage, logsLevel])

  useEffect(() => {
    loadTrees()
    loadGateways()
  }, [loadTrees, loadGateways])

  useEffect(() => {
    if (activeTab === 'logs') {
      loadLogs()
    }
  }, [activeTab, loadLogs])

  const filteredGateways = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return gateways.filter((g) => {
      if (typeFilter && g.gatewayType !== typeFilter) return false
      if (kw && !g.name.toLowerCase().includes(kw) && !g.code.toLowerCase().includes(kw)) return false
      return true
    })
  }, [gateways, keyword, typeFilter])

  const handleToggleStatus = async (record: GatewayRecord, nextEnabled: boolean) => {
    const res = await toggleGatewayStatus(record.id, nextEnabled)
    if (!res?.success) {
      message.error(extractTradeEngineError(res, '更新网关状态失败，操作未生效'))
      return
    }
    message.success(`网关 ${record.name} 已${nextEnabled ? '启用' : '禁用'}`)
    loadGateways()
  }

  const handleReorder = async (index: number, direction: 'up' | 'down') => {
    const nextList = reorderGatewayList(gateways, index, direction)
    const res = await reorderGateways(nextList.map((g) => g.id))
    if (!res?.success) {
      message.error(extractTradeEngineError(res, '调整网关优先级失败，顺序未更改'))
      return
    }
    setGateways(nextList)
    message.success('网关优先级已更新')
  }

  const handleReconnect = async (record: GatewayRecord) => {
    const res = await reconnectGateway(record.id)
    if (!res?.success) {
      message.error(extractTradeEngineError(res, '触发网关重连失败'))
      return
    }
    const latency = res.data?.reconnectLatencyMs
    message.success(latency !== undefined ? `重连指令已下发（耗时 ${latency} ms）` : '重连指令已下发')
    loadGateways()
  }

  const handleDelete = async (record: GatewayRecord) => {
    const res = await removeGateway(record.id)
    if (!res?.success) {
      message.error(extractTradeEngineError(res, '删除网关失败'))
      return
    }
    message.success(`网关 ${record.name} 已删除`)
    loadGateways()
  }

  const gatewayColumns: ColumnsType<GatewayRecord> = [
    {
      title: '优先级',
      dataIndex: 'priority',
      width: 110,
      render: (priority: number, _, index) => (
        <Space size={4}>
          <Tag color="blue">#{priority}</Tag>
          <Button size="small" type="text" icon={<ArrowUpOutlined />} disabled={index === 0} onClick={() => handleReorder(index, 'up')} />
          <Button
            size="small"
            type="text"
            icon={<ArrowDownOutlined />}
            disabled={index === filteredGateways.length - 1}
            onClick={() => handleReorder(index, 'down')}
          />
        </Space>
      )
    },
    {
      title: '网关名称 / 编码',
      dataIndex: 'name',
      width: 210,
      render: (_, row) => (
        <div>
          <div style={{ fontWeight: 500 }}>{row.name}</div>
          <div style={{ fontSize: 12, color: '#8c8c8c' }}>{row.code}</div>
        </div>
      )
    },
    {
      title: '类型',
      dataIndex: 'gatewayType',
      width: 130,
      render: (type: GatewayType) => {
        const meta = GATEWAY_TYPE_TAG[type] || { label: type, color: 'default' }
        return <Tag color={meta.color}>{meta.label}</Tag>
      }
    },
    {
      title: '连接状态 / 繁忙告警',
      dataIndex: 'connectionStatus',
      width: 210,
      render: (status: GatewayConnectionStatus, row) => {
        const meta = CONNECTION_BADGE[status] || CONNECTION_BADGE.DISCONNECTED
        return (
          <Space direction="vertical" size={2}>
            <Badge status={meta.status} text={meta.text} />
            {row.tradeContextBusy && (
              <Tag color="error" icon={<ExclamationCircleOutlined />}>
                Trade context is busy
              </Tag>
            )}
          </Space>
        )
      }
    },
    {
      title: '重连延迟 / 行情延迟',
      width: 165,
      render: (_, row) => (
        <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
          <span>重连延迟: {row.reconnectLatencyMs !== undefined ? `${row.reconnectLatencyMs} ms` : '-'}</span>
          <span>报价延迟: {row.quoteLatencyMs !== undefined ? `${row.quoteLatencyMs} ms` : '-'}</span>
        </Space>
      )
    },
    {
      title: '订单类型',
      dataIndex: 'orderTypes',
      width: 160,
      render: (types: GatewayRecord['orderTypes']) =>
        types?.length ? (
          <Space size={4} wrap>
            {types.map((t) => (
              <Tag key={t} color="geekblue">
                {t}
              </Tag>
            ))}
          </Space>
        ) : (
          '-'
        )
    },
    {
      title: '账户组 / 品种范围',
      width: 210,
      render: (_, row) => (
        <Tooltip title={`账户组: ${row.accountGroupWildcard} | 品种: ${row.symbolWildcard}`}>
          <div style={{ fontSize: 12, maxWidth: 195, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            组: {row.accountGroupWildcard || '*'}
          </div>
          <div
            style={{ fontSize: 12, maxWidth: 195, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#8c8c8c' }}
          >
            品种: {row.symbolWildcard || '*'}
          </div>
        </Tooltip>
      )
    },
    {
      title: '启用',
      dataIndex: 'enabled',
      width: 80,
      render: (enabled: boolean, row) => <Switch size="small" checked={enabled} onChange={(val) => handleToggleStatus(row, val)} />
    },
    {
      title: '操作',
      width: 230,
      fixed: 'right',
      render: (_, row) => {
        const allowSync = supportsSymbolSyncActions(row.gatewayType)
        const moreItems = [
          ...(allowSync
            ? [
                {
                  key: 'updateSymbolInfo',
                  label: '更新品种信息（自动同步）',
                  onClick: () => setUpdateInfoGateway(row)
                },
                {
                  key: 'browseSymbols',
                  label: '浏览网关品种 / 立即导入',
                  onClick: () => {
                    setBrowseGateway(row)
                    setBrowseOpen(true)
                    setBrowseMinimized(false)
                  }
                }
              ]
            : []),
          {
            key: 'reconnect',
            label: '立即重连 LP 会话',
            onClick: () => handleReconnect(row)
          }
        ]

        return (
          <Space size={4}>
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              onClick={() => {
                setEditingGateway(row)
                setEditorOpen(true)
              }}
            >
              配置
            </Button>
            <Dropdown menu={{ items: moreItems }}>
              <Button type="link" size="small">
                更多 <DownOutlined />
              </Button>
            </Dropdown>
            <Popconfirm title={`确认删除网关 ${row.name}？`} onConfirm={() => handleDelete(row)}>
              <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                删除
              </Button>
            </Popconfirm>
          </Space>
        )
      }
    }
  ]

  const logColumns: ColumnsType<GatewayLogItem> = [
    { title: '时间', dataIndex: 'createdAt', width: 170 },
    { title: '网关', dataIndex: 'gatewayName', width: 170 },
    {
      title: '级别',
      dataIndex: 'level',
      width: 90,
      render: (lv: GatewayLogItem['level']) => <Tag color={lv === 'ERROR' ? 'error' : lv === 'WARN' ? 'warning' : 'processing'}>{lv}</Tag>
    },
    { title: '事件类型', dataIndex: 'eventType', width: 150 },
    {
      title: '延迟 (ms)',
      dataIndex: 'latencyMs',
      width: 100,
      align: 'right',
      render: (v?: number) => (v !== undefined ? `${v} ms` : '-')
    },
    { title: '日志内容', dataIndex: 'message' }
  ]

  return (
    <PageContainer
      pageTitle="网关管理"
      pageBgColorMode="gray"
      contentStyle={{ paddingTop: 16, paddingInline: 24 }}
      renderRight={() => (
        <Space>
          {browseMinimized && importTask && (
            <Button
              type="primary"
              ghost
              icon={<SyncOutlined spin={importTask.status === 'RUNNING'} />}
              onClick={() => setBrowseMinimized(false)}
            >
              品种导入后台运行中（{importTask.progressPercent}%）
            </Button>
          )}
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditingGateway(null)
              setEditorOpen(true)
            }}
          >
            新增网关
          </Button>
        </Space>
      )}
    >
      <Card bordered={false}>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'all',
              label: '所有网关',
              children: (
                <div>
                  {pendingBanner && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={pendingBanner} />}

                  <Space wrap style={{ marginBottom: 16 }}>
                    <Input.Search
                      placeholder="搜索网关名称或编码"
                      allowClear
                      style={{ width: 240 }}
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                    />
                    <Select
                      allowClear
                      placeholder="网关类型"
                      style={{ width: 170 }}
                      value={typeFilter}
                      onChange={setTypeFilter}
                      options={[
                        { label: 'Trade + Quote', value: 'TRADE_QUOTE' },
                        { label: 'Trade', value: 'TRADE' },
                        { label: 'Quote', value: 'QUOTE' }
                      ]}
                    />
                    <Button icon={<ReloadOutlined />} loading={loading} onClick={loadGateways}>
                      刷新
                    </Button>
                  </Space>

                  <Table<GatewayRecord>
                    rowKey="id"
                    size="small"
                    loading={loading}
                    columns={gatewayColumns}
                    dataSource={filteredGateways}
                    scroll={{ x: 1450 }}
                    pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 个网关` }}
                  />
                </div>
              )
            },
            {
              key: 'positions',
              label: '持仓数据',
              children: <PositionDataTab gateways={gateways} />
            },
            {
              key: 'history',
              label: '历史记录',
              children: <HistoryTab gateways={gateways} />
            },
            {
              key: 'logs',
              label: '网关日志',
              children: (
                <div>
                  {logsPendingNotice && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={logsPendingNotice} />}
                  <Space style={{ marginBottom: 12 }}>
                    <Select
                      allowClear
                      placeholder="日志级别"
                      style={{ width: 130 }}
                      value={logsLevel}
                      onChange={(val) => {
                        setLogsLevel(val)
                        setLogsPage(1)
                      }}
                      options={[
                        { label: 'INFO', value: 'INFO' },
                        { label: 'WARN', value: 'WARN' },
                        { label: 'ERROR', value: 'ERROR' }
                      ]}
                    />
                    <Button icon={<ReloadOutlined />} loading={logsLoading} onClick={loadLogs}>
                      刷新日志
                    </Button>
                  </Space>
                  <Table<GatewayLogItem>
                    rowKey="id"
                    size="small"
                    loading={logsLoading}
                    columns={logColumns}
                    dataSource={logs}
                    pagination={{
                      current: logsPage,
                      pageSize: 20,
                      total: logsTotal,
                      onChange: setLogsPage
                    }}
                  />
                </div>
              )
            }
          ]}
        />
      </Card>

      <TradeQuoteModal
        open={editorOpen}
        initialRecord={editingGateway}
        accountGroupTree={accountGroupTree}
        symbolTree={symbolTree}
        onCancel={() => setEditorOpen(false)}
        onSaved={() => {
          setEditorOpen(false)
          loadGateways()
        }}
      />

      <UpdateSymbolInfoModal
        open={Boolean(updateInfoGateway)}
        gateway={updateInfoGateway}
        onCancel={() => setUpdateInfoGateway(null)}
        onSaved={() => {
          setUpdateInfoGateway(null)
          loadGateways()
        }}
      />

      <BrowseSymbolsModal
        open={browseOpen}
        minimized={browseMinimized}
        gateway={browseGateway}
        activeTask={importTask}
        onTaskChange={setImportTask}
        onMinimize={() => setBrowseMinimized(true)}
        onClose={() => {
          setBrowseOpen(false)
          setBrowseMinimized(false)
          if (importTask && importTask.status !== 'RUNNING') {
            setImportTask(null)
          }
        }}
      />

      {browseMinimized && importTask && (
        <div
          style={{
            position: 'fixed',
            right: 24,
            bottom: 24,
            zIndex: 1050,
            background: '#1677ff',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 24,
            boxShadow: '0 6px 16px rgba(0,0,0,0.2)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
          onClick={() => setBrowseMinimized(false)}
        >
          <SyncOutlined spin={importTask.status === 'RUNNING'} />
          <span>
            {importTask.gatewayName} 品种同步 {importTask.progressPercent}%（点击展开）
          </span>
        </div>
      )}
    </PageContainer>
  )
}
