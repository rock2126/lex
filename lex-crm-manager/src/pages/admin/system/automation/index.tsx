import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Input, message, Popconfirm, Select, Space, Table, Tabs, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import type { AutomationExecutionLog, AutomationRule, AutomationTriggerEvent } from '@/services/api/tradeEngine'
import {
  extractTradeEngineError,
  fetchAccountGroupWildcardTree,
  fetchSymbolWildcardTree,
  getAutomationLogs,
  getAutomationRuleList,
  isPendingBackendResponse,
  removeAutomationRule,
  toggleAutomationRuleStatus
} from '@/services/api/tradeEngine'
import type { WildcardTreeNode } from '@/utils/wildcard'

import AutomationRuleModal from './AutomationRuleModal'
import { AUTOMATION_TRIGGER_OPTIONS, summarizeAutomationAction } from './model'

export default function AutomationEnginePage() {
  const [activeTab, setActiveTab] = useState<string>('rules')
  const [loading, setLoading] = useState(false)
  const [rules, setRules] = useState<AutomationRule[]>([])
  const [pendingBanner, setPendingBanner] = useState<string>('')
  const [keyword, setKeyword] = useState('')
  const [triggerFilter, setTriggerFilter] = useState<AutomationTriggerEvent | undefined>(undefined)

  const [accountGroupTree, setAccountGroupTree] = useState<WildcardTreeNode[]>([])
  const [symbolTree, setSymbolTree] = useState<WildcardTreeNode[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<AutomationRule | null>(null)

  // Execution Logs
  const [logsLoading, setLogsLoading] = useState(false)
  const [logs, setLogs] = useState<AutomationExecutionLog[]>([])
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsPage, setLogsPage] = useState(1)
  const [logsAccountId, setLogsAccountId] = useState('')
  const [logsStatus, setLogsStatus] = useState<string | undefined>(undefined)
  const [logsPendingBanner, setLogsPendingBanner] = useState('')

  const loadTrees = useCallback(async () => {
    const [groupTree, symTree] = await Promise.all([fetchAccountGroupWildcardTree(), fetchSymbolWildcardTree()])
    setAccountGroupTree(groupTree)
    setSymbolTree(symTree)
  }, [])

  const loadRules = useCallback(async () => {
    setLoading(true)
    setPendingBanner('')
    try {
      const res = await getAutomationRuleList({
        keyword: keyword.trim() || undefined,
        triggerEvent: triggerFilter
      })
      if (!res?.success) {
        const pending = isPendingBackendResponse(res)
        setPendingBanner(
          pending.pendingBackend
            ? 'Wave-3 自动化引擎接口尚未部署（HTTP 404）。创建/编辑/启停/删除/Webhook测试均将严格 fail-closed 拦截。'
            : extractTradeEngineError(res, '加载自动化规则失败')
        )
        setRules([])
        return
      }
      setRules(Array.isArray(res.data) ? res.data : [])
    } finally {
      setLoading(false)
    }
  }, [keyword, triggerFilter])

  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    setLogsPendingBanner('')
    try {
      const res = await getAutomationLogs({
        current: logsPage,
        size: 20,
        accountId: logsAccountId.trim() || undefined,
        status: logsStatus
      })
      if (!res?.success) {
        const pending = isPendingBackendResponse(res)
        setLogsPendingBanner(
          pending.pendingBackend
            ? 'Wave-3 自动化执行日志接口尚未部署（HTTP 404）。'
            : extractTradeEngineError(res, '加载自动化执行日志失败')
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
  }, [logsPage, logsAccountId, logsStatus])

  useEffect(() => {
    loadTrees()
    loadRules()
  }, [loadTrees, loadRules])

  useEffect(() => {
    if (activeTab === 'logs') {
      loadLogs()
    }
  }, [activeTab, loadLogs])

  const filteredRules = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return rules.filter((r) => {
      if (triggerFilter && r.triggerEvent !== triggerFilter) return false
      if (kw && !r.name.toLowerCase().includes(kw)) return false
      return true
    })
  }, [rules, keyword, triggerFilter])

  const handleToggle = async (record: AutomationRule) => {
    const res = await toggleAutomationRuleStatus(record.id, !record.enabled)
    if (!res?.success || res.data !== true) {
      message.error(extractTradeEngineError(res, '规则状态更新失败'))
      return
    }
    message.success(record.enabled ? '自动化规则已停用' : '自动化规则已启用')
    await loadRules()
  }

  const handleDelete = async (record: AutomationRule) => {
    const res = await removeAutomationRule(record.id)
    if (!res?.success) {
      message.error(extractTradeEngineError(res, '删除自动化规则失败'))
      return
    }
    message.success(`规则 ${record.name} 已删除`)
    loadRules()
  }

  const ruleColumns: ColumnsType<AutomationRule> = [
    { title: '规则名称', dataIndex: 'name', width: 200 },
    {
      title: '触发事件',
      dataIndex: 'triggerEvent',
      width: 210,
      render: (ev: AutomationTriggerEvent) => {
        const opt = AUTOMATION_TRIGGER_OPTIONS.find((o) => o.value === ev)
        return <Tag color="blue">{opt?.label || ev}</Tag>
      }
    },
    {
      title: '账户组范围',
      dataIndex: 'accountGroupWildcard',
      width: 170,
      ellipsis: true
    },
    {
      title: '条件逻辑',
      width: 150,
      render: (_, row) => (
        <Tag color={row.conditionTree?.combinator === 'AND' ? 'geekblue' : 'orange'}>
          {row.conditionTree?.combinator || 'AND'} ({row.conditionTree?.children?.length || 0} 项)
        </Tag>
      )
    },
    {
      title: '执行动作',
      dataIndex: 'actions',
      width: 280,
      render: (acts: AutomationRule['actions']) => (
        <Space direction="vertical" size={2}>
          {(acts || []).map((a) => (
            <Tag key={a.id} color={a.type === 'WEBHOOK' ? 'purple' : a.type === 'BALANCE' ? 'gold' : 'cyan'}>
              {summarizeAutomationAction(a)}
            </Tag>
          ))}
        </Space>
      )
    },
    {
      title: '冷却 / 限次',
      width: 140,
      render: (_, row) => `${row.cooldownSec}s / ${row.maxExecutionsPerAccount ?? '不限'}`
    },
    {
      title: '状态',
      key: 'status',
      width: 180,
      render: (_, row) => (
        <Space size={4}>
          <Tag color={row.enabled ? 'green' : 'default'}>{row.enabled ? '已启用' : '停用'}</Tag>
          <Popconfirm title={row.enabled ? '确认停用？' : '确认在账户事件发生时自动执行？'} onConfirm={() => handleToggle(row)}>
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
          <Popconfirm title={`确认删除自动化规则 ${row.name}？`} onConfirm={() => handleDelete(row)}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  const logColumns: ColumnsType<AutomationExecutionLog> = [
    { title: '执行时间', dataIndex: 'executedAt', width: 170 },
    { title: '规则名称', dataIndex: 'ruleName', width: 180 },
    { title: '触发事件', dataIndex: 'triggerEvent', width: 180 },
    { title: '交易账号', dataIndex: 'accountId', width: 120 },
    { title: '账户组', dataIndex: 'accountGroup', width: 140 },
    { title: '执行动作摘要', dataIndex: 'actionSummary', width: 240, ellipsis: true },
    {
      title: '执行状态',
      dataIndex: 'status',
      width: 120,
      render: (st: AutomationExecutionLog['status']) => (
        <Tag color={st === 'SUCCESS' ? 'success' : st === 'FAILED' ? 'error' : st === 'PARTIAL_FAILED' ? 'warning' : 'default'}>{st}</Tag>
      )
    },
    { title: '耗时 (ms)', dataIndex: 'durationMs', width: 95, align: 'right' },
    { title: '错误信息', dataIndex: 'errorMessage', ellipsis: true }
  ]

  return (
    <PageContainer
      pageTitle="自动化引擎"
      pageBgColorMode="gray"
      contentStyle={{ paddingTop: 16, paddingInline: 24 }}
      renderRight={() => (
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditingRule(null)
            setModalOpen(true)
          }}
        >
          新增自动化规则
        </Button>
      )}
    >
      <Card bordered={false}>
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="启用后自动处理开户、入金、出金和余额变更事件。可修改普通账户状态或交易权限。手动测试 Webhook 会发送真实请求。"
        />
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'rules',
              label: '自动化规则（账户类）',
              children: (
                <div>
                  {pendingBanner && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={pendingBanner} />}
                  <Space wrap style={{ marginBottom: 16 }}>
                    <Input.Search
                      placeholder="搜索规则名称"
                      allowClear
                      style={{ width: 220 }}
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                    />
                    <Select
                      allowClear
                      placeholder="按触发事件筛选"
                      style={{ width: 240 }}
                      value={triggerFilter}
                      onChange={setTriggerFilter}
                      options={AUTOMATION_TRIGGER_OPTIONS}
                    />
                    <Button icon={<ReloadOutlined />} loading={loading} onClick={loadRules}>
                      刷新
                    </Button>
                  </Space>
                  <Table<AutomationRule>
                    rowKey="id"
                    size="small"
                    loading={loading}
                    columns={ruleColumns}
                    dataSource={filteredRules}
                    scroll={{ x: 1400 }}
                    pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条规则` }}
                  />
                </div>
              )
            },
            {
              key: 'logs',
              label: '执行日志',
              children: (
                <div>
                  {logsPendingBanner && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={logsPendingBanner} />}
                  <Space wrap style={{ marginBottom: 12 }}>
                    <Input
                      placeholder="交易账号"
                      allowClear
                      style={{ width: 160 }}
                      value={logsAccountId}
                      onChange={(e) => setLogsAccountId(e.target.value)}
                    />
                    <Select
                      allowClear
                      placeholder="执行状态"
                      style={{ width: 150 }}
                      value={logsStatus}
                      onChange={(val) => {
                        setLogsStatus(val)
                        setLogsPage(1)
                      }}
                      options={[
                        { label: 'SUCCESS', value: 'SUCCESS' },
                        { label: 'PARTIAL_FAILED', value: 'PARTIAL_FAILED' },
                        { label: 'FAILED', value: 'FAILED' },
                        { label: 'SKIPPED', value: 'SKIPPED' }
                      ]}
                    />
                    <Button icon={<ReloadOutlined />} loading={logsLoading} onClick={loadLogs}>
                      刷新日志
                    </Button>
                  </Space>
                  <Table<AutomationExecutionLog>
                    rowKey="id"
                    size="small"
                    loading={logsLoading}
                    columns={logColumns}
                    dataSource={logs}
                    scroll={{ x: 1380 }}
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

      <AutomationRuleModal
        open={modalOpen}
        initialRecord={editingRule}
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
