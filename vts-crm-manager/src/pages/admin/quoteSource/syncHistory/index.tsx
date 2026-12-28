import {
  DeleteOutlined,
  EyeOutlined,
  FileSearchOutlined,
  PlusOutlined,
  ReloadOutlined,
  StopOutlined,
  SyncOutlined,
  WarningOutlined
} from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import {
  Alert,
  Button,
  Checkbox,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  message,
  Modal,
  Progress,
  Radio,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import {
  getQuoteSyncHistoryList,
  getQuoteSyncLogs,
  type QuoteSyncDataType,
  type QuoteSyncHistoryItem,
  type QuoteSyncLogEntry,
  type QuoteSyncMode,
  type QuoteSyncStatus,
  type QuoteSyncSymbolRow,
  startQuoteSyncTask,
  stopQuoteSyncTask
} from '@/services/api/market/syncHistory'

import {
  findNextAnomalyIndex,
  isAnomalySyncLog,
  MAX_CONCURRENT_SYNC_TASKS,
  normalizeSyncSymbols,
  SYNC_STATUS_META,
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
  const [server, setServer] = useState('access.demo.ct4.com:443')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [dataType, setDataType] = useState<QuoteSyncDataType>('M1')
  const [mode, setMode] = useState<QuoteSyncMode>('REPLACE')
  const [timeRange, setTimeRange] = useState<[Dayjs | null, Dayjs | null] | null>(null)
  const [onlyQuoteSession, setOnlyQuoteSession] = useState(true)
  const [symbolRows, setSymbolRows] = useState<QuoteSyncSymbolRow[]>([{ sourcePattern: 'Forex/*', targetTransform: '' }])

  // Config inspect drawer
  const [inspectTask, setInspectTask] = useState<QuoteSyncHistoryItem | null>(null)

  // Log viewer modal
  const [logModalOpen, setLogModalOpen] = useState(false)
  const [logTaskId, setLogTaskId] = useState('')
  const [logs, setLogs] = useState<QuoteSyncLogEntry[]>([])
  const [logLoading, setLogLoading] = useState(false)
  const [focusedLogIndex, setFocusedLogIndex] = useState<number>(-1)

  const loadTasks = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getQuoteSyncHistoryList({
        current: 1,
        size: 100,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        dataType: typeFilter === 'ALL' ? undefined : typeFilter
      })
      if (res.success && Array.isArray(res.data?.records)) {
        setTasks(res.data.records)
        setBackendNotice(null)
      } else {
        setTasks([])
        setBackendNotice(
          'V2.1.0 报价同步历史后端接口（/api/trade-market/marketApi/syncHistory/*）暂未部署或返回异常。任务启动/停止将严格校验服务端响应。'
        )
      }
    } finally {
      setLoading(false)
    }
  }, [statusFilter, typeFilter])

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  const activeTasksCount = useMemo(() => tasks.filter((t) => t.status === 'WAITING' || t.status === 'SYNCING').length, [tasks])

  const openLogsForTask = async (taskId?: string) => {
    const id = taskId ?? logTaskId
    setLogTaskId(id)
    setLogModalOpen(true)
    setLogLoading(true)
    setFocusedLogIndex(-1)
    try {
      const res = await getQuoteSyncLogs({ taskId: id || undefined })
      if (res.success && Array.isArray(res.data)) {
        setLogs(res.data)
      } else {
        setLogs([])
      }
    } finally {
      setLogLoading(false)
    }
  }

  const handleStartSync = async () => {
    const fromTime = timeRange?.[0] ? timeRange[0].format('YYYY-MM-DD HH:mm:ss') : undefined
    const toTime = timeRange?.[1] ? timeRange[1].format('YYYY-MM-DD HH:mm:ss') : undefined
    const normalizedSymbols = normalizeSyncSymbols(symbolRows)

    const payload = {
      server: server.trim(),
      account: account.trim(),
      password: password.trim(),
      dataType,
      mode,
      fromTime,
      toTime,
      onlyQuoteSession,
      symbols: normalizedSymbols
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
      await loadTasks()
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
    const nextIdx = findNextAnomalyIndex(logs, focusedLogIndex, direction)
    if (nextIdx === -1) {
      message.info('当前日志中没有异常记录')
      return
    }
    setFocusedLogIndex(nextIdx)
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
    { title: '服务器', dataIndex: 'server', width: 200 },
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
    { title: 'From', dataIndex: 'fromTime', width: 165, render: (v?: string) => v || '不限' },
    { title: 'To', dataIndex: 'toTime', width: 165, render: (v?: string) => v || '不限' },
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
    <PageContainer pageTitle="同步历史" subTitle="V2.1.0 历史行情数据（1分钟K线 / Ticks）异步同步任务与异常日志追踪">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {backendNotice && <Alert type="warning" showIcon message="后端 Wave-3 接口状态提示" description={backendNotice} />}

        <Alert
          type="info"
          showIcon
          message="V2.1.0 报价同步规则"
          description="同一时间默认最多运行 1 条同步任务；当前 1 分钟 K 线与 Ticks 均固定使用「替换」模式（兼容保留合并选项字段）；支持按品种报价时段（跨时区校准）过滤；日志默认保留 180 天，支持按任务 ID 检索及异常高亮定位。"
        />

        <ProCard
          bordered
          title="同步任务记录"
          extra={
            <Space wrap>
              <Select
                value={statusFilter}
                onChange={setStatusFilter}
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
                onChange={setTypeFilter}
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
              <Button icon={<ReloadOutlined />} loading={loading} onClick={loadTasks}>
                刷新
              </Button>
              <Button type="primary" icon={<SyncOutlined />} onClick={() => setSyncModalOpen(true)}>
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
            pagination={{ pageSize: 15, showTotal: (t) => `共 ${t} 条同步记录` }}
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
        <Tabs
          items={[
            {
              key: 'general',
              label: '常规',
              children: (
                <Form layout="vertical">
                  <Form.Item label="服务器（地址:端口）" required>
                    <Input value={server} onChange={(e) => setServer(e.target.value)} placeholder="access.demo.ct4.com:443" />
                  </Form.Item>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item label="账号" required>
                        <Input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="交易账号 / 观摩账号" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label="密码" required>
                        <Input.Password value={password} onChange={(e) => setPassword(e.target.value)} placeholder="交易密码或观摩密码" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item label="类型" required>
                        <Radio.Group value={dataType} onChange={(e) => setDataType(e.target.value as QuoteSyncDataType)}>
                          <Radio value="M1">1分钟K线</Radio>
                          <Radio value="TICKS">Ticks</Radio>
                        </Radio.Group>
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label="模式" required extra="当前版本固定为替换模式（暂不可切换合并）">
                        <Radio.Group value={mode} onChange={(e) => setMode(e.target.value as QuoteSyncMode)}>
                          <Radio value="REPLACE">替换</Radio>
                          <Radio value="MERGE" disabled>
                            合并
                          </Radio>
                        </Radio.Group>
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item label="时间范围（可仅填开始或结束时间）">
                    <RangePicker
                      showTime
                      allowEmpty={[true, true]}
                      style={{ width: '100%' }}
                      value={timeRange}
                      onChange={(vals) => setTimeRange(vals)}
                    />
                  </Form.Item>
                  <Form.Item>
                    <Checkbox checked={onlyQuoteSession} onChange={(e) => setOnlyQuoteSession(e.target.checked)}>
                      仅同步当前报价时段的数据（按品种报价时段与服务器时区校准过滤）
                    </Checkbox>
                  </Form.Item>
                </Form>
              )
            },
            {
              key: 'symbols',
              label: `品种 (${symbolRows.length})`,
              children: (
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  <Text type="secondary">
                    指定数据将被同步的交易品种（支持通配符，留空默认同步全部
                    `*`）；转换栏可填写目标品种映射，未填则需两端代码+后缀完全一致。
                  </Text>
                  {symbolRows.map((row, idx) => (
                    <Row gutter={8} key={`sym-row-${idx}`} align="middle">
                      <Col span={11}>
                        <Input
                          addonBefore="品种"
                          value={row.sourcePattern}
                          placeholder="如 Forex/* 或 EURUSD"
                          onChange={(e) => {
                            const val = e.target.value
                            setSymbolRows((prev) => prev.map((r, i) => (i === idx ? { ...r, sourcePattern: val } : r)))
                          }}
                        />
                      </Col>
                      <Col span={11}>
                        <Input
                          addonBefore="转换"
                          value={row.targetTransform}
                          placeholder="可选，如 *m"
                          onChange={(e) => {
                            const val = e.target.value
                            setSymbolRows((prev) => prev.map((r, i) => (i === idx ? { ...r, targetTransform: val } : r)))
                          }}
                        />
                      </Col>
                      <Col span={2}>
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          disabled={symbolRows.length <= 1}
                          onClick={() => setSymbolRows((prev) => prev.filter((_, i) => i !== idx))}
                        />
                      </Col>
                    </Row>
                  ))}
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => setSymbolRows((prev) => [...prev, { sourcePattern: '', targetTransform: '' }])}
                  >
                    + 添加
                  </Button>
                </Space>
              )
            }
          ]}
        />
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
            <Descriptions.Item label="服务器">{inspectTask.server}</Descriptions.Item>
            <Descriptions.Item label="账号">{inspectTask.account}</Descriptions.Item>
            <Descriptions.Item label="类型">{inspectTask.dataType === 'M1' ? '1分钟K线' : 'Ticks'}</Descriptions.Item>
            <Descriptions.Item label="模式">{inspectTask.mode === 'REPLACE' ? '替换' : '合并'}</Descriptions.Item>
            <Descriptions.Item label="时间范围">
              {inspectTask.fromTime || '不限'} ~ {inspectTask.toTime || '不限'}
            </Descriptions.Item>
            <Descriptions.Item label="仅同步报价时段">{inspectTask.onlyQuoteSession ? '已启用' : '已禁用'}</Descriptions.Item>
            <Descriptions.Item label="同步品种">{inspectTask.symbolSummary || '*'}</Descriptions.Item>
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
        title="同步日志（最新显示在最底部，异常日志高亮）"
        open={logModalOpen}
        onCancel={() => setLogModalOpen(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setLogModalOpen(false)}>
            关闭
          </Button>
        ]}
        width={900}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space>
              <Input.Search
                placeholder="输入同步任务 ID 查询全流程日志"
                value={logTaskId}
                onChange={(e) => setLogTaskId(e.target.value)}
                onSearch={(val) => openLogsForTask(val)}
                style={{ width: 280 }}
                enterButton="查询"
              />
            </Space>
            <Space>
              <Button icon={<WarningOutlined />} onClick={() => jumpAnomaly('prev')}>
                上一条异常
              </Button>
              <Button icon={<WarningOutlined />} onClick={() => jumpAnomaly('next')}>
                下一条异常
              </Button>
            </Space>
          </Space>

          <div
            style={{
              maxHeight: 420,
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
              <div style={{ color: '#8c8c8c' }}>暂无同步日志（支持查询近 30 天实时日志及 180 天归档日志）</div>
            ) : (
              logs.map((entry, idx) => {
                const anomaly = isAnomalySyncLog(entry)
                const focused = idx === focusedLogIndex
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
                    [{entry.timestamp}] 【{entry.tag}】 {entry.message}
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
