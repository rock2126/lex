import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useEffect, useState } from 'react'

import WildcardCascader from '@/components/Admin/WildcardCascader'
import type {
  GatewayFixCustomParam,
  GatewayOrderType,
  GatewayProviderType,
  GatewayRecord,
  GatewaySymbolMapping,
  GatewayType,
  SaveGatewayPayload,
  SymbolConflictStrategy
} from '@/services/api/tradeEngine'
import { extractTradeEngineError, saveGateway } from '@/services/api/tradeEngine'
import type { WildcardTreeNode } from '@/utils/wildcard'

import { GATEWAY_ORDER_TYPES, isCreateGatewayTypeVisible, supportsTradeOrders } from './model'

const { Text } = Typography

export interface TradeQuoteModalProps {
  open: boolean
  initialRecord?: GatewayRecord | null
  accountGroupTree: readonly WildcardTreeNode[]
  symbolTree: readonly WildcardTreeNode[]
  onCancel: () => void
  onSaved: () => void
}

interface GatewayFormValues {
  name: string
  code: string
  gatewayType: GatewayType
  providerType: GatewayProviderType
  enabled: boolean
  priority: number
  remark?: string
  host: string
  port: number
  senderCompId: string
  targetCompId: string
  username?: string
  password?: string
  heartbeatIntervalSec: number
  resetOnLogon: boolean
  sslEnabled: boolean
  quoteHost?: string
  quotePort?: number
  quoteSenderCompId?: string
  quoteTargetCompId?: string
  authAccount?: string
  accountGroupWildcard: string
  symbolWildcard: string
  autoReconnect: boolean
  reconnectIntervalSec: number
  maxRetries: number
  requestTimeoutMs: number
  backfillMissedTradesOnReconnect: boolean
  orderTypes: GatewayOrderType[]
  syncHistoryTicks: boolean
  syncHistoryKline: boolean
  syncSymbolInfo: boolean
  conflictStrategy: SymbolConflictStrategy
  autoSyncSymbolsWildcard: string
}

const PROVIDER_OPTIONS: Array<{ label: string; value: GatewayProviderType }> = [
  { label: 'OneZero Bridge', value: 'ONEZERO' },
  { label: 'LMAX Bridge', value: 'LMAX' },
  { label: 'LEX Gateway', value: 'LEX' },
  { label: 'PrimeXM XCore', value: 'PRIME_XM' },
  { label: 'Standard FIX 4.4', value: 'FIX_44' },
  { label: 'Custom LP', value: 'CUSTOM' }
]

const CONFLICT_OPTIONS: Array<{ label: string; value: SymbolConflictStrategy }> = [
  { label: '覆盖本地配置 (Overwrite)', value: 'OVERWRITE' },
  { label: '跳过冲突品种 (Skip)', value: 'SKIP' },
  { label: '仅补充缺失字段 (Merge)', value: 'MERGE' }
]

const CREATE_TYPE_OPTIONS: Array<{ label: string; value: GatewayType }> = [
  { label: 'Trade + Quote（交易和报价）', value: 'TRADE_QUOTE' },
  { label: 'Trade（仅交易）', value: 'TRADE' },
  { label: 'Quote（仅报价）', value: 'QUOTE' }
]

const LEGACY_TYPE_LABELS: Record<GatewayType, string> = {
  TRADE: 'Trade（仅交易）',
  QUOTE: 'Quote（仅报价）',
  TRADE_QUOTE: 'Trade + Quote（交易和报价）',
  SPLIT: 'Split（拆合股 - V2.1.0已隐藏）',
  DIVIDEND: 'Dividend（现金分红 - V2.1.0已隐藏）',
  SWAP: 'Swap（隔夜利息 - V2.1.0已隐藏）'
}

export const TradeQuoteModal: React.FC<TradeQuoteModalProps> = ({
  open,
  initialRecord,
  accountGroupTree,
  symbolTree,
  onCancel,
  onSaved
}) => {
  const [form] = Form.useForm<GatewayFormValues>()
  const [activeTab, setActiveTab] = useState<string>('basic')
  const [submitting, setSubmitting] = useState(false)
  const [customParams, setCustomParams] = useState<GatewayFixCustomParam[]>([])
  const [mappings, setMappings] = useState<GatewaySymbolMapping[]>([])

  const watchedGatewayType = Form.useWatch('gatewayType', form) || 'TRADE_QUOTE'
  const showOrderTypes = supportsTradeOrders(watchedGatewayType)

  useEffect(() => {
    if (!open) return
    setActiveTab('basic')
    if (initialRecord) {
      form.setFieldsValue({
        name: initialRecord.name,
        code: initialRecord.code,
        gatewayType: initialRecord.gatewayType,
        providerType: initialRecord.providerType,
        enabled: initialRecord.enabled,
        priority: initialRecord.priority,
        remark: initialRecord.remark,
        host: initialRecord.fixParams?.host || '',
        port: initialRecord.fixParams?.port || 9876,
        senderCompId: initialRecord.fixParams?.senderCompId || '',
        targetCompId: initialRecord.fixParams?.targetCompId || '',
        username: initialRecord.fixParams?.username || '',
        password: '',
        heartbeatIntervalSec: initialRecord.fixParams?.heartbeatIntervalSec ?? 30,
        resetOnLogon: initialRecord.fixParams?.resetOnLogon ?? true,
        sslEnabled: initialRecord.fixParams?.sslEnabled ?? true,
        quoteHost: initialRecord.fixParams?.quoteHost || '',
        quotePort: initialRecord.fixParams?.quotePort,
        quoteSenderCompId: initialRecord.fixParams?.quoteSenderCompId || '',
        quoteTargetCompId: initialRecord.fixParams?.quoteTargetCompId || '',
        authAccount: initialRecord.fixParams?.authAccount || '',
        accountGroupWildcard: initialRecord.accountGroupWildcard || '*',
        symbolWildcard: initialRecord.symbolWildcard || '*',
        autoReconnect: initialRecord.reconnectConfig?.autoReconnect ?? true,
        reconnectIntervalSec: initialRecord.reconnectConfig?.reconnectIntervalSec ?? 5,
        maxRetries: initialRecord.reconnectConfig?.maxRetries ?? 10,
        requestTimeoutMs: initialRecord.reconnectConfig?.requestTimeoutMs ?? 5000,
        backfillMissedTradesOnReconnect: initialRecord.reconnectConfig?.backfillMissedTradesOnReconnect ?? true,
        orderTypes: initialRecord.orderTypes?.length ? initialRecord.orderTypes : ['MARKET'],
        syncHistoryTicks: initialRecord.autoSyncConfig?.syncHistoryTicks ?? false,
        syncHistoryKline: initialRecord.autoSyncConfig?.syncHistoryKline ?? false,
        syncSymbolInfo: initialRecord.autoSyncConfig?.syncSymbolInfo ?? true,
        conflictStrategy: initialRecord.autoSyncConfig?.conflictStrategy ?? 'OVERWRITE',
        autoSyncSymbolsWildcard: initialRecord.autoSyncConfig?.autoSyncSymbolsWildcard || '*'
      })
      setCustomParams(initialRecord.fixParams?.customParams || [])
      setMappings(initialRecord.symbolMappings || [])
    } else {
      form.resetFields()
      form.setFieldsValue({
        gatewayType: 'TRADE_QUOTE',
        providerType: 'ONEZERO',
        enabled: true,
        priority: 1,
        port: 9876,
        heartbeatIntervalSec: 30,
        resetOnLogon: true,
        sslEnabled: true,
        accountGroupWildcard: '*',
        symbolWildcard: '*',
        autoReconnect: true,
        reconnectIntervalSec: 5,
        maxRetries: 10,
        requestTimeoutMs: 5000,
        backfillMissedTradesOnReconnect: true,
        orderTypes: ['MARKET'],
        syncHistoryTicks: false,
        syncHistoryKline: false,
        syncSymbolInfo: true,
        conflictStrategy: 'OVERWRITE',
        autoSyncSymbolsWildcard: '*'
      })
      setCustomParams([])
      setMappings([])
    }
  }, [open, initialRecord, form])

  const typeOptions = React.useMemo(() => {
    if (initialRecord && !isCreateGatewayTypeVisible(initialRecord.gatewayType)) {
      return [
        ...CREATE_TYPE_OPTIONS,
        { label: LEGACY_TYPE_LABELS[initialRecord.gatewayType], value: initialRecord.gatewayType, disabled: true }
      ]
    }
    return CREATE_TYPE_OPTIONS
  }, [initialRecord])

  const handleAddMapping = () => {
    setMappings((prev) => [
      ...prev,
      {
        id: `map_${Date.now()}_${prev.length}`,
        sourceSymbol: '',
        sourceSuffix: '',
        targetSymbol: '',
        targetSuffix: '',
        volumeMultiplier: '1',
        priceMultiplier: '1',
        enabled: true
      }
    ])
  }

  const updateMappingField = <K extends keyof GatewaySymbolMapping>(id: string, field: K, value: GatewaySymbolMapping[K]) => {
    setMappings((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)))
  }

  const handleSubmit = async () => {
    const values = await form.validateFields()
    if (supportsTradeOrders(values.gatewayType) && (!values.orderTypes || values.orderTypes.length === 0)) {
      message.warning('Trade / Trade+Quote 网关至少选择一种支持的订单类型')
      setActiveTab('reconnect')
      return
    }

    const payload: SaveGatewayPayload = {
      id: initialRecord?.id,
      name: values.name.trim(),
      code: values.code.trim(),
      gatewayType: values.gatewayType,
      providerType: values.providerType,
      enabled: values.enabled,
      priority: values.priority,
      orderTypes: supportsTradeOrders(values.gatewayType) ? values.orderTypes : [],
      accountGroupWildcard: values.accountGroupWildcard || '*',
      symbolWildcard: values.symbolWildcard || '*',
      remark: values.remark?.trim(),
      fixParams: {
        host: values.host.trim(),
        port: Number(values.port),
        senderCompId: values.senderCompId.trim(),
        targetCompId: values.targetCompId.trim(),
        username: values.username?.trim(),
        password: values.password ? values.password : undefined,
        heartbeatIntervalSec: Number(values.heartbeatIntervalSec),
        resetOnLogon: values.resetOnLogon,
        sslEnabled: values.sslEnabled,
        quoteHost: values.quoteHost?.trim(),
        quotePort: values.quotePort ? Number(values.quotePort) : undefined,
        quoteSenderCompId: values.quoteSenderCompId?.trim(),
        quoteTargetCompId: values.quoteTargetCompId?.trim(),
        authAccount: values.authAccount?.trim(),
        customParams: customParams.filter((p) => p.key.trim().length > 0)
      },
      symbolMappings: mappings.filter((m) => m.sourceSymbol.trim() && m.targetSymbol.trim()),
      reconnectConfig: {
        autoReconnect: values.autoReconnect,
        reconnectIntervalSec: Number(values.reconnectIntervalSec),
        maxRetries: Number(values.maxRetries),
        requestTimeoutMs: Number(values.requestTimeoutMs),
        backfillMissedTradesOnReconnect: values.backfillMissedTradesOnReconnect,
        orderTypes: supportsTradeOrders(values.gatewayType) ? values.orderTypes : []
      },
      autoSyncConfig: {
        syncHistoryTicks: values.syncHistoryTicks,
        syncHistoryKline: values.syncHistoryKline,
        syncSymbolInfo: values.syncSymbolInfo,
        conflictStrategy: values.conflictStrategy,
        autoSyncSymbolsWildcard: values.autoSyncSymbolsWildcard || '*'
      },
      updateSymbolInfoConfig: initialRecord?.updateSymbolInfoConfig
    }

    setSubmitting(true)
    try {
      const res = await saveGateway(payload)
      if (!res?.success) {
        message.error(extractTradeEngineError(res, '保存网关配置失败，未提交生效'))
        return
      }
      message.success(initialRecord ? '网关配置已更新' : '网关创建成功')
      onSaved()
    } finally {
      setSubmitting(false)
    }
  }

  const mappingColumns: ColumnsType<GatewaySymbolMapping> = [
    {
      title: 'LP 源品种',
      dataIndex: 'sourceSymbol',
      width: 130,
      render: (_, row) => (
        <Input
          size="small"
          placeholder="如 EURUSD"
          value={row.sourceSymbol}
          onChange={(e) => updateMappingField(row.id, 'sourceSymbol', e.target.value)}
        />
      )
    },
    {
      title: '源后缀',
      dataIndex: 'sourceSuffix',
      width: 90,
      render: (_, row) => (
        <Input
          size="small"
          placeholder=".a"
          value={row.sourceSuffix}
          onChange={(e) => updateMappingField(row.id, 'sourceSuffix', e.target.value)}
        />
      )
    },
    {
      title: '平台品种',
      dataIndex: 'targetSymbol',
      width: 130,
      render: (_, row) => (
        <Input
          size="small"
          placeholder="如 EURUSD"
          value={row.targetSymbol}
          onChange={(e) => updateMappingField(row.id, 'targetSymbol', e.target.value)}
        />
      )
    },
    {
      title: '平台后缀',
      dataIndex: 'targetSuffix',
      width: 90,
      render: (_, row) => (
        <Input
          size="small"
          placeholder="可留空"
          value={row.targetSuffix}
          onChange={(e) => updateMappingField(row.id, 'targetSuffix', e.target.value)}
        />
      )
    },
    {
      title: '手数乘数',
      dataIndex: 'volumeMultiplier',
      width: 95,
      render: (_, row) => (
        <Input size="small" value={row.volumeMultiplier} onChange={(e) => updateMappingField(row.id, 'volumeMultiplier', e.target.value)} />
      )
    },
    {
      title: '价格乘数',
      dataIndex: 'priceMultiplier',
      width: 95,
      render: (_, row) => (
        <Input size="small" value={row.priceMultiplier} onChange={(e) => updateMappingField(row.id, 'priceMultiplier', e.target.value)} />
      )
    },
    {
      title: '启用',
      dataIndex: 'enabled',
      width: 68,
      render: (_, row) => <Switch size="small" checked={row.enabled} onChange={(val) => updateMappingField(row.id, 'enabled', val)} />
    },
    {
      title: '操作',
      width: 60,
      render: (_, row) => (
        <Button
          type="link"
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => setMappings((prev) => prev.filter((item) => item.id !== row.id))}
        />
      )
    }
  ]

  return (
    <Modal
      open={open}
      title={initialRecord ? `编辑网关（交易和报价） - ${initialRecord.name}` : '新增网关（交易和报价）'}
      width={900}
      destroyOnClose
      maskClosable={false}
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={handleSubmit}
      okText="保存网关"
      cancelText="取消"
    >
      <Form form={form} layout="vertical" preserve>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'basic',
              label: '1. 基础信息',
              forceRender: true,
              children: (
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item name="name" label="网关名称" rules={[{ required: true, message: '请输入网关名称' }]}>
                      <Input placeholder="例如 OneZero Bridge 01" maxLength={64} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="code"
                      label="网关编码 (QuoteSourceCode)"
                      extra="重连和导入使用同编码、同供应商的已启用行情源，仅支持 OneZero 和 PrimeXM。"
                      rules={[{ required: true, message: '请输入网关编码' }]}
                    >
                      <Input placeholder="例如 onezero_lp_01" maxLength={64} disabled={Boolean(initialRecord)} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="gatewayType"
                      label="网关类型"
                      rules={[{ required: true, message: '请选择网关类型' }]}
                      extra="V2.1.0 已隐藏 Split / Dividend / Swap 类型入口"
                    >
                      <Select options={typeOptions} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item name="providerType" label="上游通道类型" rules={[{ required: true }]}>
                      <Select options={PROVIDER_OPTIONS} />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item name="priority" label="优先级（越小越优先）" rules={[{ required: true }]}>
                      <InputNumber min={1} max={999} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item name="enabled" label="启用状态" valuePropName="checked">
                      <Switch checkedChildren="启用" unCheckedChildren="禁用" />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item name="remark" label="备注说明">
                      <Input.TextArea rows={2} maxLength={256} placeholder="填写网关用途、清算商说明等" />
                    </Form.Item>
                  </Col>
                </Row>
              )
            },
            {
              key: 'fix',
              label: '2. FIX / 连接参数',
              forceRender: true,
              children: (
                <div>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item name="host" label="交易服务器地址 (Host)" rules={[{ required: true, message: '请输入服务器地址' }]}>
                        <Input placeholder="fix-trade.lp.example.com" />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item name="port" label="端口 (Port)" rules={[{ required: true, message: '请输入端口' }]}>
                        <InputNumber min={1} max={65535} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item name="heartbeatIntervalSec" label="心跳间隔 (s)" rules={[{ required: true }]}>
                        <InputNumber min={5} max={300} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item name="senderCompId" label="SenderCompID" rules={[{ required: true, message: '请输入 SenderCompID' }]}>
                        <Input placeholder="LEX_CLIENT_01" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item name="targetCompId" label="TargetCompID" rules={[{ required: true, message: '请输入 TargetCompID' }]}>
                        <Input placeholder="LP_TARGET_01" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="username" label="FIX 账号 (Username)">
                        <Input placeholder="可选" autoComplete="off" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="password" label="FIX 密码（留空则保持原密码）">
                        <Input.Password placeholder="不在前端持久化存储" autoComplete="new-password" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="authAccount" label="鉴权交易账户（LEX 规格查看）">
                        <Input placeholder="用于拉取品种规格的鉴权账号" />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item name="sslEnabled" label="启用 TLS/SSL" valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item name="resetOnLogon" label="ResetOnLogon" valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Divider orientation="left" plain>
                    报价会话参数（Trade + Quote / Quote 可选独立通道）
                  </Divider>
                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item name="quoteHost" label="报价服务器 Host">
                        <Input placeholder="同交易地址可留空" />
                      </Form.Item>
                    </Col>
                    <Col span={4}>
                      <Form.Item name="quotePort" label="报价端口">
                        <InputNumber min={1} max={65535} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item name="quoteSenderCompId" label="报价 SenderCompID">
                        <Input />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item name="quoteTargetCompId" label="报价 TargetCompID">
                        <Input />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Space style={{ marginBottom: 8 }}>
                    <Text strong>扩展自定义 FIX 参数</Text>
                    <Button
                      size="small"
                      icon={<PlusOutlined />}
                      onClick={() => setCustomParams((prev) => [...prev, { key: '', value: '' }])}
                    >
                      添加参数
                    </Button>
                  </Space>
                  {customParams.map((item, idx) => (
                    <Row gutter={8} key={idx} style={{ marginBottom: 8 }}>
                      <Col span={10}>
                        <Input
                          size="small"
                          placeholder="Param Key (e.g. Account)"
                          value={item.key}
                          onChange={(e) => setCustomParams((prev) => prev.map((p, i) => (i === idx ? { ...p, key: e.target.value } : p)))}
                        />
                      </Col>
                      <Col span={12}>
                        <Input
                          size="small"
                          placeholder="Param Value"
                          value={item.value}
                          onChange={(e) => setCustomParams((prev) => prev.map((p, i) => (i === idx ? { ...p, value: e.target.value } : p)))}
                        />
                      </Col>
                      <Col span={2}>
                        <Button
                          size="small"
                          danger
                          type="text"
                          icon={<DeleteOutlined />}
                          onClick={() => setCustomParams((prev) => prev.filter((_, i) => i !== idx))}
                        />
                      </Col>
                    </Row>
                  ))}
                </div>
              )
            },
            {
              key: 'permissions',
              label: '3. 账户组与品种范围',
              forceRender: true,
              children: (
                <div>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="支持通配符表达式（如 Real/*, !Demo/*；Forex/*, Metals/XAUUSD），点击右侧眼睛图标可预览生效清单。"
                  />
                  <Form.Item name="accountGroupWildcard" label="允许访问的账户组通配符" rules={[{ required: true }]}>
                    <WildcardCascader
                      treeData={accountGroupTree}
                      multiple
                      showPreviewButton
                      previewModalTitle="浏览生效账户组"
                      placeholder="例如 Real/*, !Real/FREE_QUOTE"
                    />
                  </Form.Item>
                  <Form.Item name="symbolWildcard" label="允许路由/订阅的品种通配符" rules={[{ required: true }]}>
                    <WildcardCascader
                      treeData={symbolTree}
                      multiple
                      showPreviewButton
                      previewModalTitle="浏览生效品种"
                      placeholder="例如 Forex/*, Metals/XAUUSD, !Forex/EXOTIC*"
                    />
                  </Form.Item>
                </div>
              )
            },
            {
              key: 'mapping',
              label: '4. 品种转换映射',
              forceRender: true,
              children: (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Text type="secondary">
                      基于上游 LP 品种代码+后缀映射至本地交易品种（导入新品种时按转换后的代码进入 init/网关名 待审核组）。
                    </Text>
                    <Button type="primary" size="small" icon={<PlusOutlined />} onClick={handleAddMapping}>
                      添加映射
                    </Button>
                  </div>
                  <Table
                    rowKey="id"
                    size="small"
                    pagination={false}
                    columns={mappingColumns}
                    dataSource={mappings}
                    scroll={{ x: 760, y: 280 }}
                  />
                </div>
              )
            },
            {
              key: 'reconnect',
              label: '5. 重连与订单类型',
              forceRender: true,
              children: (
                <div>
                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item name="autoReconnect" label="断线自动重连" valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="reconnectIntervalSec" label="重连间隔（秒）" rules={[{ required: true }]}>
                        <InputNumber min={1} max={3600} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="maxRetries" label="最大连续重试次数" rules={[{ required: true }]}>
                        <InputNumber min={0} max={999} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item name="requestTimeoutMs" label="请求超时阈值 (ms)" rules={[{ required: true }]}>
                        <InputNumber min={100} max={60000} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="backfillMissedTradesOnReconnect"
                        label="断网重连自动拉取离线缺失记录（不覆盖已有成交）"
                        valuePropName="checked"
                      >
                        <Switch />
                      </Form.Item>
                    </Col>
                  </Row>
                  {showOrderTypes ? (
                    <>
                      <Divider orientation="left" plain>
                        V1.0.0 支持的订单类型（仅 Trade / Trade+Quote 显示）
                      </Divider>
                      <Form.Item
                        name="orderTypes"
                        label="订单类型（至少选择一项，默认 Market）"
                        rules={[
                          {
                            validator: async (_, val: GatewayOrderType[] | undefined) => {
                              if (!val || val.length === 0) {
                                throw new Error('至少选择一种订单类型')
                              }
                            }
                          }
                        ]}
                      >
                        <Checkbox.Group
                          options={GATEWAY_ORDER_TYPES.map((t) => ({
                            label: t === 'MARKET' ? 'Market（市价单，默认）' : t === 'LIMIT' ? 'Limit（限价挂单）' : 'Stop（止损挂单）',
                            value: t
                          }))}
                        />
                      </Form.Item>
                      <Alert
                        type="info"
                        showIcon
                        message="送单降级规则：当网关不支持 Limit/Stop 但支持 Market 时，自动以 Market 方式送至 LP；若两者均不支持，则拒绝订单并提示「不支持的订单类型」。"
                      />
                    </>
                  ) : (
                    <Tag color="default">当前网关类型为 Quote（仅报价），无需配置送单订单类型</Tag>
                  )}
                </div>
              )
            },
            {
              key: 'autosync',
              label: '6. 自动同步设置',
              forceRender: true,
              children: (
                <div>
                  {watchedGatewayType === 'TRADE' ? (
                    <Alert
                      type="warning"
                      showIcon
                      style={{ marginBottom: 16 }}
                      message="V2.1.0 规则：仅交易（Trade）类型网关默认不执行行情/品种自动同步。"
                    />
                  ) : null}
                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item name="syncSymbolInfo" label="同步品种信息（规格/利息/时段）" valuePropName="checked">
                        <Switch disabled={watchedGatewayType === 'TRADE'} />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="syncHistoryKline" label="同步历史 K 线" valuePropName="checked">
                        <Switch disabled={watchedGatewayType === 'TRADE'} />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="syncHistoryTicks" label="同步历史 Tick" valuePropName="checked">
                        <Switch disabled={watchedGatewayType === 'TRADE'} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item name="conflictStrategy" label="数据冲突处理策略">
                        <Select options={CONFLICT_OPTIONS} disabled={watchedGatewayType === 'TRADE'} />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item name="autoSyncSymbolsWildcard" label="自动同步品种范围">
                        <WildcardCascader
                          treeData={symbolTree}
                          multiple
                          showPreviewButton
                          disabled={watchedGatewayType === 'TRADE'}
                          placeholder="留空或 * 表示同步全部上游品种"
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </div>
              )
            }
          ]}
        />
      </Form>
    </Modal>
  )
}

export default TradeQuoteModal
