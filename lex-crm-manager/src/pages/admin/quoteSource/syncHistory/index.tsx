import { EyeOutlined, FileSearchOutlined, ReloadOutlined, StopOutlined, SyncOutlined, WarningOutlined } from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  message,
  Modal,
  Progress,
  Radio,
  Select,
  Space,
  Table,
  Tag,
  Typography
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { Dayjs } from 'dayjs'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import {
  getQuoteSyncHistoryList,
  getQuoteSyncLogs,
  getQuoteSyncRoutes,
  type QuoteSyncDataType,
  type QuoteSyncHistoryItem,
  type QuoteSyncLogEntry,
  type QuoteSyncMode,
  type QuoteSyncRoute,
  type QuoteSyncStatus,
  startQuoteSyncTask,
  stopQuoteSyncTask
} from '@/services/api/market/syncHistory'

import {
  findNextAnomalyIndex,
  isAnomalySyncLog,
  MAX_CONCURRENT_SYNC_TASKS,
  SYNC_STATUS_META,
  syncLogLabel,
  validateSyncTaskConfig
} from './model'

const { RangePicker } = DatePicker
const { Text } = Typography

export default function QuoteSyncHistoryPage() {
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [backendNotice, setBackendNotice] = useState<string | null>(null)

  const [tasks, setTasks] = useState<QuoteSyncHistoryItem[]>([])
  const [statusFilter, setStatusFilter] = useState<QuoteSyncStatus | 'ALL'>('ALL')
  const [typeFilter, setTypeFilter] = useState<QuoteSyncDataType | 'ALL'>('ALL')

  // Sync modal
  const [syncModalOpen, setSyncModalOpen] = useState(false)
  const [routes, setRoutes] = useState<QuoteSyncRoute[]>([])
  const [sourceCode, setSourceCode] = useState('')
  const [symbols, setSymbols] = useState<string[]>([])
  const [timeRange, setTimeRange] = useState<[Dayjs | null, Dayjs | null] | null>(null)
  const selectedRoutes = routes.filter((route) => route.sourceCode === sourceCode && symbols.includes(route.symbol))
  const [current, setCurrent] = useState(1)
  const [total, setTotal] = useState(0)
  const taskRequest = useRef(0)
  const logRequest = useRef<symbol>()

  const openSync = async () => {
    const res = await getQuoteSyncRoutes()
    if (!res?.success || !Array.isArray(res.data) || !res.data.length) {
      message.warning(res?.msg && !res.success ? res.msg : '没有可用的 MT5 历史行情映射，请检查服务端行情源、时区和订阅配置')
      return
    }
    setRoutes(res.data)
    setSourceCode(res.data[0].sourceCode)
    setSymbols([])
    setTimeRange(null)
    setSyncModalOpen(true)
  }

  // Config inspect drawer
  const [inspectTask, setInspectTask] = useState<QuoteSyncHistoryItem | null>(null)

  // Log viewer modal
  const [logModalOpen, setLogModalOpen] = useState(false)
  const [logTaskId, setLogTaskId] = useState('')
  const [logs, setLogs] = useState<QuoteSyncLogEntry[]>([])
  const [logLoading, setLogLoading] = useState(false)
  const [oldestFirst, setOldestFirst] = useState(false)
  const [focusedLogId, setFocusedLogId] = useState<string>()
  const logPanel = useRef<HTMLDivElement>(null)
  const visibleLogs = useMemo(() => (oldestFirst ? [...logs].reverse() : logs), [logs, oldestFirst])

  const loadTasks = useCallback(
    async (quiet = false) => {
      const seq = ++taskRequest.current
      if (!quiet) setLoading(true)
      try {
        const res = await getQuoteSyncHistoryList({
          current,
          size: 15,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          dataType: typeFilter === 'ALL' ? undefined : typeFilter
        })
        if (seq !== taskRequest.current) return
        if (res?.success && Array.isArray(res.data?.records)) {
          setTasks(res.data.records)
          setTotal(Number(res.data.total))
          setBackendNotice(null)
        } else {
          setBackendNotice(res?.msg || '任务记录加载失败，请刷新重试')
        }
      } finally {
        if (seq === taskRequest.current) setLoading(false)
      }
    },
    [current, statusFilter, typeFilter]
  )

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  const activeTasksCount = useMemo(() => tasks.filter((t) => t.status === 'WAITING' || t.status === 'SYNCING').length, [tasks])

  const [queryTaskId, setQueryTaskId] = useState('')
  const fetchLogs = useCallback(async (id: string, quiet = false) => {
    if (quiet && logRequest.current) return
    const seq = Symbol()
    logRequest.current = seq
    if (!quiet) setLogLoading(true)
    try {
      const res = await getQuoteSyncLogs({ taskId: id || undefined })
      if (seq !== logRequest.current) return
      if (res?.success && Array.isArray(res.data)) {
        setLogs(res.data)
      } else {
        setLogs([])
        if (!quiet) message.error(res?.msg || '同步日志加载失败')
      }
    } finally {
      if (seq === logRequest.current) {
        logRequest.current = undefined
        setLogLoading(false)
      }
    }
  }, [])

  const openLogsForTask = (id: string) => {
    setLogTaskId(id)
    setQueryTaskId(id)
    setLogModalOpen(true)
    setFocusedLogId(undefined)
    fetchLogs(id)
  }

  useEffect(() => {
    if (!activeTasksCount && !logModalOpen) return
    const timer = window.setInterval(() => {
      if (activeTasksCount) loadTasks(true)
      if (logModalOpen) fetchLogs(queryTaskId, true)
    }, 3000)
    return () => window.clearInterval(timer)
  }, [activeTasksCount, fetchLogs, loadTasks, logModalOpen, queryTaskId])

  const handleStartSync = async () => {
    const payload = {
      sourceCode,
      dataType: 'M1' as const,
      mode: 'REPLACE' as const,
      fromTime: timeRange?.[0]?.format('YYYY-MM-DD HH:mm:00'),
      toTime: timeRange?.[1]?.format('YYYY-MM-DD HH:mm:00'),
      onlyQuoteSession: false,
      symbols: selectedRoutes.map((route) => ({ sourcePattern: route.sourceSymbol, targetTransform: route.symbol }))
    }

    const validation = validateSyncTaskConfig(payload, activeTasksCount, MAX_CONCURRENT_SYNC_TASKS)
    if (!validation.valid) {
      message.error(validation.errors[0])
      return
    }

    setSubmitting(true)
    try {
      const res = await startQuoteSyncTask(payload)
      if (!res?.success) {
        message.error(res?.msg || '启动同步任务失败：后端接口未响应成功')
        return
      }
      message.success(`同步任务已启动${res.data?.id ? ` (ID: ${res.data.id})` : ''}`)
      setSyncModalOpen(false)
      setCurrent(1)
      setStatusFilter('ALL')
      setTypeFilter('ALL')
      if (current === 1 && statusFilter === 'ALL' && typeFilter === 'ALL') await loadTasks()
      if (res.data?.id) {
        openLogsForTask(res.data.id)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleStopTask = (record: QuoteSyncHistoryItem) => {
    Modal.confirm({
      title: '确认停止同步？',
      content: '停止后将终止当前任务，已同步的数据会保留，是否确认停止？',
      okText: '确认停止',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await stopQuoteSyncTask(record.id)
        if (!res?.success) {
          message.error(res?.msg || '停止同步任务失败：后端接口未响应成功')
          return Promise.reject(new Error(res?.msg || 'stop failed'))
        }
        message.success('已发送停止同步指令，已写入数据将保留')
        await loadTasks()
      }
    })
  }

  const jumpAnomaly = (direction: 'next' | 'prev') => {
    const currentIdx = visibleLogs.findIndex((entry) => entry.id === focusedLogId)
    const nextIdx = findNextAnomalyIndex(visibleLogs, currentIdx, direction)
    if (nextIdx === -1) {
      message.info('当前日志中没有异常记录')
      return
    }
    setFocusedLogId(visibleLogs[nextIdx].id)
    logPanel.current?.children[nextIdx]?.scrollIntoView({ block: 'nearest' })
  }

  const columns: ColumnsType<QuoteSyncHistoryItem> = [
    { title: 'ID', dataIndex: 'id', width: 110, render: (v: string) => <Text strong>{v}</Text> },
    { title: '开始时间', dataIndex: 'startTime', width: 170 },
    {
      title: '同步状态',
      dataIndex: 'status',
      width: 140,
      render: (status: QuoteSyncStatus, record) => {
        const meta = SYNC_STATUS_META[status] || { label: status, color: 'default', canStop: false }
        return (
          <Space direction="vertical" size={2}>
            <Tag color={meta.color} style={{ cursor: 'pointer' }} onClick={() => openLogsForTask(record.id)}>
              {meta.label}
            </Tag>
            {status === 'SYNCING' && record.progressPercent !== undefined && (
              <Progress percent={record.progressPercent} size="small" style={{ width: 96 }} />
            )}
          </Space>
        )
      }
    },
    { title: '行情源', dataIndex: 'server', width: 200 },
    {
      title: '类型',
      dataIndex: 'dataType',
      width: 110,
      render: (t: QuoteSyncDataType) => <Tag color={t === 'M1' ? 'blue' : 'purple'}>{t === 'M1' ? '1分钟K线' : 'Ticks'}</Tag>
    },
    {
      title: '模式',
      dataIndex: 'mode',
      width: 90,
      render: (m: QuoteSyncMode) => (m === 'REPLACE' ? '替换' : '合并')
    },
    { title: '起点 UTC', dataIndex: 'fromTime', width: 165, render: (v?: string) => v || '不限' },
    { title: '终点 UTC', dataIndex: 'toTime', width: 165, render: (v?: string) => v || '不限' },
    {
      title: 'Symbol',
      dataIndex: 'symbolSummary',
      width: 180,
      ellipsis: true,
      render: (v: string) => v || '*'
    },
    {
      title: '成功 / 失败',
      key: 'progress',
      width: 120,
      render: (_, r) => (
        <Space size={4}>
          <Text type="success">{r.successSymbols}</Text>
          <span>/</span>
          <Text type={r.failedSymbols > 0 ? 'danger' : 'secondary'}>{r.failedSymbols}</Text>
        </Space>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 240,
      fixed: 'right',
      render: (_, record) => {
        const canStop = SYNC_STATUS_META[record.status]?.canStop
        return (
          <Space size={4}>
            <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => setInspectTask(record)}>
              查看配置
            </Button>
            <Button type="link" size="small" icon={<FileSearchOutlined />} onClick={() => openLogsForTask(record.id)}>
              日志
            </Button>
            {canStop && (
              <Button type="link" size="small" danger icon={<StopOutlined />} onClick={() => handleStopTask(record)}>
                停止同步
              </Button>
            )}
          </Space>
        )
      }
    }
  ]

  return (
    <PageContainer pageTitle="同步历史" subTitle="按服务端 MT5 映射同步已收盘的 1 分钟 K 线，追踪任务进度和异常日志">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {backendNotice && <Alert type="warning" showIcon message={backendNotice} />}
        <ProCard
          bordered
          title="同步任务记录"
          extra={
            <Space wrap>
              <Select
                value={statusFilter}
                onChange={(value) => {
                  setCurrent(1)
                  setStatusFilter(value)
                }}
                style={{ width: 130 }}
                options={[
                  { label: '全部状态', value: 'ALL' },
                  { label: '等待中', value: 'WAITING' },
                  { label: '同步中', value: 'SYNCING' },
                  { label: '同步成功', value: 'SUCCESS' },
                  { label: '部分成功', value: 'PARTIAL_SUCCESS' },
                  { label: '同步失败', value: 'FAILED' }
                ]}
              />
              <Select
                value={typeFilter}
                onChange={(value) => {
                  setCurrent(1)
                  setTypeFilter(value)
                }}
                style={{ width: 130 }}
                options={[
                  { label: '全部类型', value: 'ALL' },
                  { label: '1分钟K线', value: 'M1' },
                  { label: 'Ticks', value: 'TICKS' }
                ]}
              />
              <Button icon={<FileSearchOutlined />} onClick={() => openLogsForTask('')}>
                同步日志
              </Button>
              <Button icon={<ReloadOutlined />} loading={loading} onClick={() => loadTasks()}>
                刷新
              </Button>
              <Button type="primary" icon={<SyncOutlined />} disabled={activeTasksCount > 0} onClick={openSync}>
                同步
              </Button>
            </Space>
          }
        >
          <Table<QuoteSyncHistoryItem>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={tasks}
            scroll={{ x: 1550 }}
            pagination={{
              current,
              total,
              onChange: setCurrent,
              pageSize: 15,
              showSizeChanger: false,
              showTotal: (t) => `共 ${t} 条同步记录`
            }}
          />
        </ProCard>
      </Space>

      {/* 数据同步 Modal */}
      <Modal
        title="数据同步"
        open={syncModalOpen}
        onCancel={() => setSyncModalOpen(false)}
        onOk={handleStartSync}
        okText="开始同步"
        cancelText="取消"
        confirmLoading={submitting}
        width={760}
      >
        <Form layout="vertical">
          <Form.Item label="MT5 行情源" required extra="使用服务端已配置的账号。仅支持 M1 分钟线，暂不支持历史逐笔数据。">
            <Select
              value={sourceCode}
              onChange={(value) => {
                setSourceCode(value)
                setSymbols([])
              }}
              options={Array.from(new Set(routes.map((route) => route.sourceCode)), (value) => ({ value, label: value }))}
            />
          </Form.Item>
          <Form.Item label="上游品种 → 平台品种" required extra="单次最多 50 个品种，仅可选择已配置的映射。">
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="选择品种"
              value={symbols}
              onChange={setSymbols}
              options={routes
                .filter((route) => route.sourceCode === sourceCode)
                .map((route) => ({
                  value: route.symbol,
                  label: `${route.sourceSymbol} → ${route.symbol} （起点 ${route.fromTime}）`
                }))}
            />
          </Form.Item>
          <Form.Item label="时间范围（UTC）" required extra="按 UTC 输入，包含开始分钟，不包含结束分钟。单次最长 7 天。">
            <RangePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
              value={timeRange}
              onChange={setTimeRange}
            />
          </Form.Item>
          <Alert
            type="warning"
            showIcon
            message="同步模式：替换"
            description="用源服务器数据覆盖本地同一分钟的 K 线，补齐缺失的 K 线。源端未返回的分钟保留原数据。"
          />
        </Form>
      </Modal>

      {/* 查看配置（只读）Drawer */}
      <Drawer
        title={`同步配置详情 — ${inspectTask?.id || ''}`}
        open={Boolean(inspectTask)}
        onClose={() => setInspectTask(null)}
        width={520}
      >
        {inspectTask && (
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="任务 ID">{inspectTask.id}</Descriptions.Item>
            <Descriptions.Item label="状态">
              <Tag color={SYNC_STATUS_META[inspectTask.status]?.color}>
                {SYNC_STATUS_META[inspectTask.status]?.label || inspectTask.status}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="行情源">{inspectTask.server}</Descriptions.Item>
            {!inspectTask.configId && <Descriptions.Item label="账号">{inspectTask.account}</Descriptions.Item>}
            <Descriptions.Item label="类型">{inspectTask.dataType === 'M1' ? '1分钟K线' : 'Ticks'}</Descriptions.Item>
            <Descriptions.Item label="模式">{inspectTask.mode === 'REPLACE' ? '替换' : '合并'}</Descriptions.Item>
            <Descriptions.Item label="时间范围">
              {inspectTask.fromTime || '不限'} ~ {inspectTask.toTime || '不限'}
            </Descriptions.Item>
            <Descriptions.Item label="仅同步报价时段">{inspectTask.onlyQuoteSession ? '已启用' : '已禁用'}</Descriptions.Item>
            <Descriptions.Item label="同步品种">
              {inspectTask.symbols?.map((entry) => entry.targetTransform || entry.sourcePattern).join(', ') || inspectTask.symbolSummary}
            </Descriptions.Item>
            <Descriptions.Item label="统计">
              总计 {inspectTask.totalSymbols} / 成功 {inspectTask.successSymbols} / 失败 {inspectTask.failedSymbols}
            </Descriptions.Item>
            {inspectTask.errorSummary && (
              <Descriptions.Item label="失败原因">
                <Text type="danger">{inspectTask.errorSummary}</Text>
              </Descriptions.Item>
            )}
          </Descriptions>
        )}
      </Drawer>

      {/* 同步日志 Modal */}
      <Modal
        title="同步日志（最新 500 条）"
        open={logModalOpen}
        onCancel={() => setLogModalOpen(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setLogModalOpen(false)}>
            关闭
          </Button>
        ]}
        width={1080}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space>
              <Input.Search
                placeholder="输入同步任务 ID 查询日志"
                value={logTaskId}
                onChange={(e) => setLogTaskId(e.target.value)}
                onSearch={(val) => openLogsForTask(val)}
                style={{ width: 280 }}
                enterButton="查询"
              />
            </Space>
            <Space>
              <Radio.Group value={oldestFirst} onChange={(event) => setOldestFirst(event.target.value)}>
                <Radio.Button value={false}>最新在前</Radio.Button>
                <Radio.Button value={true}>最早在前</Radio.Button>
              </Radio.Group>
              <Button icon={<WarningOutlined />} onClick={() => jumpAnomaly('prev')}>
                上一条异常
              </Button>
              <Button icon={<WarningOutlined />} onClick={() => jumpAnomaly('next')}>
                下一条异常
              </Button>
            </Space>
          </Space>

          <div
            ref={logPanel}
            style={{
              maxHeight: 'min(56vh, 600px)',
              overflowWrap: 'anywhere',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.7,
              overflowY: 'auto',
              background: '#141414',
              color: '#e6f4ff',
              padding: 12,
              borderRadius: 6,
              fontFamily: 'monospace',
              fontSize: 12
            }}
          >
            {logLoading ? (
              <div>加载日志中...</div>
            ) : logs.length === 0 ? (
              <div style={{ color: '#8c8c8c' }}>暂无同步日志</div>
            ) : (
              visibleLogs.map((entry) => {
                const anomaly = isAnomalySyncLog(entry)
                const focused = entry.id === focusedLogId
                return (
                  <div
                    key={entry.id}
                    style={{
                      padding: '4px 6px',
                      marginBottom: 2,
                      borderRadius: 4,
                      color: anomaly ? '#ff7875' : '#d9d9d9',
                      background: focused ? 'rgba(255, 77, 79, 0.25)' : anomaly ? 'rgba(255, 77, 79, 0.1)' : 'transparent',
                      borderLeft: focused ? '3px solid #ff4d4f' : '3px solid transparent'
                    }}
                  >
                    <span style={{ color: '#a6b6cb' }}>[{entry.timestamp}]</span> {!queryTaskId && <span>[{entry.taskId}] </span>}
                    <strong style={{ color: anomaly ? 'inherit' : '#69c0ff' }}>【{syncLogLabel(entry.tag)}】</strong> {entry.message}
                  </div>
                )
              })
            )}
          </div>
        </Space>
      </Modal>
    </PageContainer>
  )
}
