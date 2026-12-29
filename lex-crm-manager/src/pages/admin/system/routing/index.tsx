import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Input, message, Popconfirm, Select, Space, Table, Tabs, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import type { GatewayRecord, RoutingActionType, RoutingLogItem, RoutingRule } from '@/services/api/tradeEngine'
import {
  extractTradeEngineError,
  fetchAccountGroupWildcardTree,
  fetchSymbolWildcardTree,
  getGatewayList,
  getRoutingLogs,
  getRoutingRuleList,
  isPendingBackendResponse,
  removeRoutingRule,
  reorderRoutingRules,
  toggleRoutingRuleStatus
} from '@/services/api/tradeEngine'
import type { WildcardTreeNode } from '@/utils/wildcard'

import { checkRoutingRuleCap, MAX_ROUTING_RULES, reorderRoutingRuleList } from './model'
import RoutingRuleModal from './RoutingRuleModal'

const ACTION_TAG: Record<RoutingActionType, { label: string; color: string }> = {
  GATEWAY: { label: '转发网关 (A-Book)', color: 'blue' },
  INTERNAL_B_BOOK: { label: '内部清算 (B-Book)', color: 'purple' },
  DEALER: { label: 'Dealer 人工', color: 'orange' },
  REJECT: { label: '拒绝订单', color: 'error' }
}

export default function RoutingEnginePage() {
  const [activeTab, setActiveTab] = useState<string>('rules')
  const [loading, setLoading] = useState(false)
  const [rules, setRules] = useState<RoutingRule[]>([])
  const [pendingBanner, setPendingBanner] = useState<string>('')
  const [keyword, setKeyword] = useState('')

  const [gateways, setGateways] = useState<GatewayRecord[]>([])
  const [accountGroupTree, setAccountGroupTree] = useState<WildcardTreeNode[]>([])
  const [symbolTree, setSymbolTree] = useState<WildcardTreeNode[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<RoutingRule | null>(null)

  // Routing Logs state
  const [logsLoading, setLogsLoading] = useState(false)
  const [logs, setLogs] = useState<RoutingLogItem[]>([])
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsPage, setLogsPage] = useState(1)
  const [logsSymbol, setLogsSymbol] = useState('')
  const [logsStatus, setLogsStatus] = useState<string | undefined>(undefined)
  const [logsPendingBanner, setLogsPendingBanner] = useState('')

  const loadContext = useCallback(async () => {
    const [groupTree, symTree, gwRes] = await Promise.all([fetchAccountGroupWildcardTree(), fetchSymbolWildcardTree(), getGatewayList()])
    setAccountGroupTree(groupTree)
    setSymbolTree(symTree)
    if (gwRes?.success && Array.isArray(gwRes.data)) {
      setGateways(gwRes.data)
    }
  }, [])

  const loadRules = useCallback(async () => {
    setLoading(true)
    setPendingBanner('')
    try {
      const res = await getRoutingRuleList({ keyword: keyword.trim() || undefined })
      if (!res?.success) {
        const pending = isPendingBackendResponse(res)
        setPendingBanner(
          pending.pendingBackend
            ? 'Wave-3 路由引擎接口尚未部署（HTTP 404）。新建/修改/排序/删除将严格 fail-closed 拦截。'
            : extractTradeEngineError(res, '加载路由规则失败')
        )
        setRules([])
        return
      }
      const sorted = Array.isArray(res.data) ? [...res.data].sort((a, b) => a.priority - b.priority) : []
      setRules(sorted)
    } finally {
      setLoading(false)
    }
  }, [keyword])

  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    setLogsPendingBanner('')
    try {
      const res = await getRoutingLogs({
        current: logsPage,
        size: 20,
        symbol: logsSymbol.trim() || undefined,
        status: logsStatus
      })
      if (!res?.success) {
        const pending = isPendingBackendResponse(res)
        setLogsPendingBanner(
          pending.pendingBackend ? 'Wave-3 路由日志接口尚未部署（HTTP 404）。' : extractTradeEngineError(res, '加载路由日志失败')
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
  }, [logsPage, logsSymbol, logsStatus])

  useEffect(() => {
    loadContext()
    loadRules()
  }, [loadContext, loadRules])

  useEffect(() => {
    if (activeTab === 'logs') {
      loadLogs()
    }
  }, [activeTab, loadLogs])

  const capCheck = useMemo(() => checkRoutingRuleCap(rules.length, false), [rules.length])

  const filteredRules = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return rules
    return rules.filter((r) => r.name.toLowerCase().includes(kw) || (r.targetGatewayName || '').toLowerCase().includes(kw))
  }, [rules, keyword])

  const handleReorder = async (index: number, direction: 'up' | 'down') => {
    const next = reorderRoutingRuleList(rules, index, direction)
    const res = await reorderRoutingRules(next.map((r) => r.id))
    if (!res?.success) {
      message.error(extractTradeEngineError(res, '调整路由优先级失败'))
      return
    }
    setRules(next)
    message.success('路由优先级已保存')
  }

  const handleToggle = async (record: RoutingRule, enabled: boolean) => {
    const res = await toggleRoutingRuleStatus(record.id, enabled)
    if (!res?.success || res.data !== true) {
      message.error(extractTradeEngineError(res, '路由状态修改失败'))
      return
    }
    message.success(enabled ? '新开仓路由已启用' : '路由配置已停用')
    await loadRules()
  }

  const handleDelete = async (record: RoutingRule) => {
    const res = await removeRoutingRule(record.id)
    if (!res?.success) {
      message.error(extractTradeEngineError(res, '删除路由规则失败'))
      return
    }
    message.success(`规则 ${record.name} 已删除`)
    loadRules()
  }

  const ruleColumns: ColumnsType<RoutingRule> = [
    {
      title: '优先级',
      dataIndex: 'priority',
      width: 115,
      render: (priority: number, _, idx) => (
        <Space size={4}>
          <Tag color="blue">#{priority}</Tag>
          <Button size="small" type="text" icon={<ArrowUpOutlined />} disabled={idx === 0} onClick={() => handleReorder(idx, 'up')} />
          <Button
            size="small"
            type="text"
            icon={<ArrowDownOutlined />}
            disabled={idx === filteredRules.length - 1}
            onClick={() => handleReorder(idx, 'down')}
          />
        </Space>
      )
    },
    { title: '规则名称', dataIndex: 'name', width: 190 },
    {
      title: '匹配条件',
      dataIndex: 'conditions',
      width: 260,
      render: (conds: RoutingRule['conditions']) => (
        <Space size={[4, 4]} wrap>
          {conds?.length ? (
            conds.map((c) => (
              <Tag key={c.id}>
                {c.field} {c.operator} {c.value}
                {c.valueMax ? `~${c.valueMax}` : ''}
              </Tag>
            ))
          ) : (
            <Tag color="default">匹配全部</Tag>
          )}
        </Space>
      )
    },
    {
      title: '路由动作',
      dataIndex: 'actionType',
      width: 170,
      render: (action: RoutingActionType, row) => {
        const meta = ACTION_TAG[action] || { label: action, color: 'default' }
        return (
          <Space direction="vertical" size={2}>
            <Tag color={meta.color}>{meta.label}</Tag>
            {action === 'GATEWAY' && row.targetGatewayName && (
              <span style={{ fontSize: 12, color: '#595959' }}>→ {row.targetGatewayName}</span>
            )}
          </Space>
        )
      }
    },
    {
      title: '延迟 / 价格模式 / Dealer',
      width: 200,
      render: (_, row) => (
        <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
          <span>
            延迟: {row.delayMs} ms | Dealer: P{row.dealerPriority}
          </span>
          <span>价格: {row.priceMode}</span>
        </Space>
      )
    },
    {
      title: '预处理',
      width: 185,
      render: (_, row) =>
        row.preprocessing?.enabled ? (
          <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
            <Tag color="geekblue">{row.preprocessing.fillMode}</Tag>
            {row.preprocessing.fillMode === 'INSTANT' && (
              <span>
                偏差 ≤ {row.preprocessing.instantMaxTimeDeviationSec}s / 滑点 +
                {row.preprocessing.instantMaxPositiveSlippagePoints || '不限'}/-
                {row.preprocessing.instantMaxNegativeSlippagePoints || '不限'}
              </span>
            )}
          </Space>
        ) : (
          <Tag color="default">未配置</Tag>
        )
    },
    {
      title: '执行状态',
      key: 'status',
      width: 195,
      render: (_, row) => (
        <Space>
          <Tag color={row.enabled ? 'green' : 'default'}>{row.enabled ? '执行中' : '停用'}</Tag>
          <Popconfirm title={row.enabled ? '确认停用？' : '确认用于后续新开仓订单？'} onConfirm={() => handleToggle(row, !row.enabled)}>
            <Button size="small">{row.enabled ? '停用' : '启用'}</Button>
          </Popconfirm>
        </Space>
      )
    },
    {
      title: '操作',
      width: 150,
      fixed: 'right',
      render: (_, row) => (
        <Space size={4}>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingRule(row)
              setModalOpen(true)
            }}
          >
            编辑
          </Button>
          <Popconfirm title={`确认删除路由规则 ${row.name}？`} onConfirm={() => handleDelete(row)}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  const logColumns: ColumnsType<RoutingLogItem> = [
    { title: '时间', dataIndex: 'createdAt', width: 170 },
    { title: '命中规则', dataIndex: 'ruleName', width: 170 },
    { title: '订单 ID', dataIndex: 'orderId', width: 140 },
    { title: '账号', dataIndex: 'accountId', width: 110 },
    { title: '品种', dataIndex: 'symbol', width: 110 },
    { title: '类型 / 手数', width: 130, render: (_, row) => `${row.orderType} / ${row.volume}` },
    {
      title: '动作 / 目标',
      width: 180,
      render: (_, row) => `${row.matchedAction}${row.targetGatewayName ? ` (${row.targetGatewayName})` : ''}`
    },
    { title: '延迟 (ms)', dataIndex: 'delayMs', width: 95, align: 'right' },
    {
      title: '结果',
      dataIndex: 'status',
      width: 100,
      render: (st: RoutingLogItem['status']) => (
        <Tag color={st === 'ROUTED' ? 'success' : st === 'FALLBACK' ? 'warning' : 'error'}>{st}</Tag>
      )
    },
    { title: '说明', dataIndex: 'reason', ellipsis: true }
  ]

  return (
    <PageContainer
      pageTitle="路由规则"
      pageBgColorMode="gray"
      contentStyle={{ paddingTop: 16, paddingInline: 24 }}
      renderRight={() => (
        <Space>
          <Tag color={capCheck.allowed ? 'blue' : 'red'}>
            规则上限：{rules.length} / {MAX_ROUTING_RULES}
          </Tag>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            disabled={!capCheck.allowed}
            onClick={() => {
              setEditingRule(null)
              setModalOpen(true)
            }}
          >
            新增路由规则
          </Button>
        </Space>
      )}
    >
      <Card bordered={false}>
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="启用后按优先级匹配新开仓订单。支持拒单、内部成交和实盘网关对冲。平仓仍沿用原持仓的对冲分配。"
        />
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'rules',
              label: '路由规则',
              children: (
                <div>
                  {pendingBanner && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={pendingBanner} />}
                  <Space style={{ marginBottom: 16 }}>
                    <Input.Search
                      placeholder="搜索规则名称或目标网关"
                      allowClear
                      style={{ width: 260 }}
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                    />
                    <Button icon={<ReloadOutlined />} loading={loading} onClick={loadRules}>
                      刷新
                    </Button>
                  </Space>
                  <Table<RoutingRule>
                    rowKey="id"
                    size="small"
                    loading={loading}
                    columns={ruleColumns}
                    dataSource={filteredRules}
                    scroll={{ x: 1380 }}
                    pagination={false}
                  />
                </div>
              )
            },
            {
              key: 'logs',
              label: '路由日志',
              children: (
                <div>
                  {logsPendingBanner && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={logsPendingBanner} />}
                  <Space wrap style={{ marginBottom: 12 }}>
                    <Input
                      placeholder="品种代码"
                      allowClear
                      style={{ width: 150 }}
                      value={logsSymbol}
                      onChange={(e) => setLogsSymbol(e.target.value)}
                    />
                    <Select
                      allowClear
                      placeholder="执行状态"
                      style={{ width: 140 }}
                      value={logsStatus}
                      onChange={(val) => {
                        setLogsStatus(val)
                        setLogsPage(1)
                      }}
                      options={[
                        { label: 'ROUTED', value: 'ROUTED' },
                        { label: 'FALLBACK', value: 'FALLBACK' },
                        { label: 'REJECTED', value: 'REJECTED' }
                      ]}
                    />
                    <Button icon={<ReloadOutlined />} loading={logsLoading} onClick={loadLogs}>
                      刷新日志
                    </Button>
                  </Space>
                  <Table<RoutingLogItem>
                    rowKey="id"
                    size="small"
                    loading={logsLoading}
                    columns={logColumns}
                    dataSource={logs}
                    scroll={{ x: 1320 }}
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

      <RoutingRuleModal
        open={modalOpen}
        initialRecord={editingRule}
        existingRuleCount={rules.length}
        gateways={gateways}
        accountGroupTree={accountGroupTree}
        symbolTree={symbolTree}
        onCancel={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false)
          loadRules()
        }}
      />
    </PageContainer>
  )
}
