import { BellOutlined, ReloadOutlined, WarningOutlined } from '@ant-design/icons'
import { Alert, Button, Checkbox, DatePicker, Form, Input, InputNumber, message, Modal, Select, Space, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import React, { useCallback, useEffect, useRef, useState } from 'react'

import type {
  GatewayAlertRuleConfig,
  GatewayAlerts,
  GatewayHistoryOrderType,
  GatewayHistoryRecord,
  GatewayHistoryStatus,
  GatewayRecord
} from '@/services/api/tradeEngine'
import {
  extractTradeEngineError,
  getGatewayAlertConfig,
  getGatewayHistory,
  isPendingBackendResponse,
  saveGatewayAlertConfig
} from '@/services/api/tradeEngine'

const { RangePicker } = DatePicker

export interface HistoryTabProps {
  gateways: readonly GatewayRecord[]
  initialStatusFilter?: GatewayHistoryStatus
}

const ORDER_TYPE_OPTIONS: Array<{ label: string; value: GatewayHistoryOrderType }> = [
  { label: 'buy', value: 'buy' },
  { label: 'sell', value: 'sell' },
  { label: 'buylimit', value: 'buylimit' },
  { label: 'selllimit', value: 'selllimit' },
  { label: 'buystop', value: 'buystop' },
  { label: 'sellstop', value: 'sellstop' }
]

const STATUS_OPTIONS: Array<{ label: string; value: GatewayHistoryStatus }> = [
  { label: 'placed', value: 'placed' },
  { label: 'filled', value: 'filled' },
  { label: 'partial Filled', value: 'partial_filled' },
  { label: 'partial Filled Partial canceled', value: 'partial_filled_partial_canceled' },
  { label: 'rejected', value: 'rejected' },
  { label: 'canceled', value: 'canceled' },
  { label: 'expired', value: 'expired' },
  { label: 'timeout', value: 'timeout' }
]

const STATUS_COLOR_MAP: Record<GatewayHistoryStatus, string> = {
  placed: 'processing',
  filled: 'success',
  partial_filled: 'cyan',
  partial_filled_partial_canceled: 'geekblue',
  rejected: 'error',
  canceled: 'default',
  expired: 'warning',
  timeout: 'magenta'
}

export const HistoryTab: React.FC<HistoryTabProps> = ({ gateways, initialStatusFilter }) => {
  const [gatewayId, setGatewayId] = useState<string | undefined>(undefined)
  const [symbol, setSymbol] = useState<string>('')
  const [orderType, setOrderType] = useState<GatewayHistoryOrderType | undefined>(undefined)
  const [status, setStatus] = useState<GatewayHistoryStatus | undefined>(initialStatusFilter)
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().startOf('month'), dayjs().endOf('day')])
  const [current, setCurrent] = useState(1)
  const [size, setSize] = useState(20)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [records, setRecords] = useState<GatewayHistoryRecord[]>([])
  const [pendingNotice, setPendingNotice] = useState<string>('')

  const [alerts, setAlerts] = useState<GatewayAlerts>()
  const [alertError, setAlertError] = useState('')
  const alertRequest = useRef(0)
  const alertConfig = alerts?.config
  const [alertModalOpen, setAlertModalOpen] = useState(false)
  const [savingAlert, setSavingAlert] = useState(false)
  const [dismissedTimeoutAlert, setDismissedTimeoutAlert] = useState(false)
  const [dismissedRejectAlert, setDismissedRejectAlert] = useState(false)
  const [alertForm] = Form.useForm<GatewayAlertRuleConfig>()

  useEffect(() => {
    if (initialStatusFilter) {
      setStatus(initialStatusFilter)
    }
  }, [initialStatusFilter])

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setPendingNotice('')
    try {
      const res = await getGatewayHistory({
        current,
        size,
        gatewayId,
        symbol: symbol.trim() || undefined,
        orderType,
        status,
        startTime: dateRange[0].format('YYYY-MM-DD HH:mm:ss'),
        endTime: dateRange[1].format('YYYY-MM-DD HH:mm:ss')
      })
      if (!res?.success) {
        const pending = isPendingBackendResponse(res)
        setPendingNotice(
          pending.pendingBackend
            ? 'Wave-3 网关请求与 LP 执行历史接口尚未部署（HTTP 404），待后端上线后自动展示 LEX 请求 vs LP 执行明细。'
            : extractTradeEngineError(res, '加载网关历史记录失败')
        )
        setRecords([])
        setTotal(0)
        return
      }
      setRecords(res.data?.records || [])
      setTotal(res.data?.total || 0)
    } finally {
      setLoading(false)
    }
  }, [current, size, gatewayId, symbol, orderType, status, dateRange])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const loadAlerts = useCallback(async () => {
    const requestId = ++alertRequest.current
    setDismissedTimeoutAlert(false)
    setDismissedRejectAlert(false)
    setAlerts(undefined)
    setAlertError('')
    const res = await getGatewayAlertConfig({
      gatewayId,
      symbol: symbol.trim() || undefined,
      orderType,
      startTime: dateRange[0].format('YYYY-MM-DD HH:mm:ss'),
      endTime: dateRange[1].format('YYYY-MM-DD HH:mm:ss')
    })
    if (requestId !== alertRequest.current) return
    if (!res.success || !res.data?.config || !Array.isArray(res.data.breachedSymbols)) {
      setAlertError(extractTradeEngineError(res, '读取预警配置失败，请刷新重试'))
      return
    }
    setAlerts(res.data)
  }, [gatewayId, symbol, orderType, dateRange])

  useEffect(() => {
    loadAlerts()
    return () => {
      alertRequest.current++
    }
  }, [loadAlerts])

  const handleOpenAlertSettings = () => {
    if (!alertConfig) return
    alertForm.setFieldsValue(alertConfig)
    setAlertModalOpen(true)
  }

  const handleSaveAlertSettings = async () => {
    const values = await alertForm.validateFields()
    setSavingAlert(true)
    try {
      const res = await saveGatewayAlertConfig(values)
      if (!res?.success || res.data !== true) {
        message.error(extractTradeEngineError(res, '保存预警阈值失败，服务端未生效'))
        return
      }
      loadAlerts()
      setAlertModalOpen(false)
      message.success('网关异常预警配置已保存')
    } finally {
      setSavingAlert(false)
    }
  }

  const handleReset = () => {
    setGatewayId(undefined)
    setSymbol('')
    setOrderType(undefined)
    setStatus(undefined)
    setDateRange([dayjs().startOf('month'), dayjs().endOf('day')])
    setCurrent(1)
  }

  const columns: ColumnsType<GatewayHistoryRecord> = [
    {
      title: 'LEX 请求侧',
      children: [
        { title: '网关', dataIndex: 'gatewayName', width: 150, fixed: 'left' },
        { title: '请求时间', dataIndex: 'requestTime', width: 165 },
        { title: '账号', dataIndex: 'accountId', width: 110 },
        { title: 'Order ID', dataIndex: 'orderId', width: 130 },
        {
          title: '状态',
          dataIndex: 'status',
          width: 150,
          render: (val: GatewayHistoryStatus) => <Tag color={STATUS_COLOR_MAP[val] || 'default'}>{val}</Tag>
        },
        { title: '品种', dataIndex: 'symbol', width: 110 },
        { title: '执行类型', dataIndex: 'execType', width: 100 },
        { title: '订单类型', dataIndex: 'orderType', width: 100 },
        { title: '交易量', dataIndex: 'volume', align: 'right', width: 95 },
        { title: 'Customer Price', dataIndex: 'customerPrice', align: 'right', width: 125 },
        { title: '成交模式', dataIndex: 'fillMode', width: 90 },
        { title: '执行模式', dataIndex: 'executionPolicy', width: 85 },
        { title: '过期时间', dataIndex: 'expireTime', width: 155, render: (v?: string) => v || '-' },
        { title: '交易原因', dataIndex: 'tradeReason', width: 110 },
        { title: '备注', dataIndex: 'comment', width: 140, ellipsis: true }
      ]
    },
    {
      title: 'LP 执行侧返回',
      children: [
        { title: 'Broker Price', dataIndex: 'brokerPrice', align: 'right', width: 120 },
        { title: 'Broker Order ID', dataIndex: 'brokerOrderId', width: 140, render: (v?: string) => v || '-' },
        { title: 'Broker Deal ID', dataIndex: 'brokerDealId', width: 140, render: (v?: string) => v || '-' },
        { title: '成交数量', dataIndex: 'filledVolume', align: 'right', width: 95 },
        { title: '取消数量', dataIndex: 'canceledVolume', align: 'right', width: 95 },
        { title: '成交均价', dataIndex: 'avgFillPrice', align: 'right', width: 115 },
        { title: '执行时间', dataIndex: 'executionTime', width: 165, render: (v?: string) => v || '-' },
        { title: '取消时间', dataIndex: 'cancelTime', width: 165, render: (v?: string) => v || '-' }
      ]
    }
  ]

  return (
    <div>
      {pendingNotice && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={pendingNotice} />}

      {alertError && <Alert type="warning" showIcon message={alertError} />}
      {alerts && alerts.timeoutCount > 0 && !dismissedTimeoutAlert && (
        <Alert
          type="error"
          showIcon
          icon={<WarningOutlined />}
          closable
          onClose={() => setDismissedTimeoutAlert(true)}
          style={{ marginBottom: 12 }}
          message={`超时订单警告：检测到 ${alerts.timeoutCount} 笔 timeout 异常订单，请及时查看`}
          action={
            <Button
              size="small"
              danger
              onClick={() => {
                setStatus('timeout')
                setCurrent(1)
              }}
            >
              立刻查看
            </Button>
          }
        />
      )}

      {alerts && alertConfig && alerts.breachedSymbols.length > 0 && !dismissedRejectAlert && (
        <Alert
          type="warning"
          showIcon
          closable
          onClose={() => setDismissedRejectAlert(true)}
          style={{ marginBottom: 12 }}
          message={`拒单率异常警告：以下品种在最近 ${alertConfig.windowSize}${
            alertConfig.windowType === 'MINUTES' ? '分钟' : '个请求'
          } 内交易成功率低于 ${alertConfig.minSuccessRatePercent}%`}
          description={alerts.breachedSymbols
            .map((m) => `${m.symbol}（成功率 ${m.successRatePercent}%，被拒 ${m.rejectedCount}/${m.totalRequests}）`)
            .join('；')}
          action={
            <Button
              size="small"
              onClick={() => {
                setStatus('rejected')
                setCurrent(1)
              }}
            >
              立刻查看
            </Button>
          }
        />
      )}

      <Space wrap style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <Space wrap>
          <Select
            allowClear
            placeholder="所有网关"
            style={{ width: 190 }}
            value={gatewayId}
            onChange={(val) => {
              setGatewayId(val)
              setCurrent(1)
            }}
            options={gateways.map((g) => ({ label: g.name, value: g.id }))}
          />
          <RangePicker
            showTime
            value={dateRange}
            onChange={(val) => {
              if (val && val[0] && val[1]) {
                setDateRange([val[0], val[1]])
                setCurrent(1)
              }
            }}
          />
          <Input placeholder="LEX 品种" allowClear style={{ width: 130 }} value={symbol} onChange={(e) => setSymbol(e.target.value)} />
          <Select
            allowClear
            placeholder="订单类型"
            style={{ width: 120 }}
            value={orderType}
            onChange={(val) => {
              setOrderType(val)
              setCurrent(1)
            }}
            options={ORDER_TYPE_OPTIONS}
          />
          <Select
            allowClear
            placeholder="状态"
            style={{ width: 185 }}
            value={status}
            onChange={(val) => {
              setStatus(val)
              setCurrent(1)
            }}
            options={STATUS_OPTIONS}
          />
          <Button onClick={handleReset}>重置</Button>
          <Button
            type="primary"
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => {
              loadHistory()
              loadAlerts()
            }}
          >
            刷新
          </Button>
        </Space>

        <Button icon={<BellOutlined />} disabled={!alertConfig} onClick={handleOpenAlertSettings}>
          预警设置
        </Button>
      </Space>

      <Table<GatewayHistoryRecord>
        rowKey="id"
        size="small"
        bordered
        loading={loading}
        columns={columns}
        dataSource={records}
        scroll={{ x: 2600 }}
        pagination={{
          current,
          pageSize: size,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条记录`,
          onChange: (p, ps) => {
            setCurrent(p)
            setSize(ps)
          }
        }}
      />

      <Modal
        open={alertModalOpen}
        title="网关历史异常预警设置"
        width={560}
        confirmLoading={savingAlert}
        onCancel={() => setAlertModalOpen(false)}
        onOk={handleSaveAlertSettings}
        okText="确定"
        cancelText="取消"
      >
        <Form form={alertForm} layout="vertical">
          <Form.Item name="monitorTimeout" valuePropName="checked">
            <Checkbox>监控 timeout 的订单（一旦出现即触发全局预警，需用户主动关闭）</Checkbox>
          </Form.Item>
          <Form.Item name="monitorRejectRate" valuePropName="checked">
            <Checkbox>监控短时间内同一品种大量被拒订单（交易成功率 = 非 rejected 请求占比）</Checkbox>
          </Form.Item>
          <Space align="baseline" wrap>
            <span>最近</span>
            <Form.Item name="windowSize" rules={[{ required: true }]} style={{ marginBottom: 0 }}>
              <InputNumber min={1} max={10000} style={{ width: 90 }} />
            </Form.Item>
            <Form.Item name="windowType" rules={[{ required: true }]} style={{ marginBottom: 0 }}>
              <Select
                style={{ width: 120 }}
                options={[
                  { label: '分钟', value: 'MINUTES' },
                  { label: '（个）请求', value: 'REQUESTS' }
                ]}
              />
            </Form.Item>
            <span>，同一品种交易成功率低于</span>
            <Form.Item
              name="minSuccessRatePercent"
              rules={[
                { required: true, message: '请输入阈值' },
                { pattern: /^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/, message: '请输入 0~100 的百分比' }
              ]}
              style={{ marginBottom: 0 }}
            >
              <Input style={{ width: 85 }} suffix="%" />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </div>
  )
}

export default HistoryTab
