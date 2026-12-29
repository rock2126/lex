import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CalculatorOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  HolderOutlined,
  PlusOutlined,
  ReloadOutlined,
  UploadOutlined
} from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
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
  Popconfirm,
  Radio,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { WildcardCascader, type WildcardTreeNode } from '@/components/Admin/WildcardCascader'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import {
  getHoldingFeeRuleList,
  getOrderHoldingFeeCharges,
  type HoldingFeeChargeEntry,
  type HoldingFeeChargeMode,
  type HoldingFeeRule,
  type HoldingFeeSymbolItem,
  removeHoldingFeeRule,
  saveHoldingFeeRule,
  sortHoldingFeeRules,
  toggleHoldingFeeRuleStatus,
  type WeekdayCoefficientMap
} from '@/services/api/tradeCore/holdingFee'
import { getSymbolPageList } from '@/services/api/tradeCore/symbol'

import {
  buildHoldingFeeExportFilename,
  buildHoldingFeeRefundPreview,
  DEFAULT_WEEKDAY_COEFFICIENTS,
  exportHoldingFeeSymbolsCsv,
  formatCoefficientsDisplay,
  HOLDING_FEE_MODE_LABELS,
  HOLDING_FEE_WEEKDAYS,
  parseHoldingFeeSymbolsCsv,
  simulateHoldingFeeSchedule,
  validateHoldingFeeRule
} from './model'

const { Text } = Typography

interface DraftRuleState {
  id?: string
  name: string
  status: HoldingFeeRule['status']
  accountGroupExpression: string
  includeAccounts: string
  excludeAccounts: string
  chargeMode: HoldingFeeChargeMode
  exemptionDays: number
  chargeFrequencyDays: number
  cumulative: boolean
  weekdayCoefficients: WeekdayCoefficientMap
  chargeTime: string
  serverTimeZone: string
  skipBalanceCheck: boolean
  remark: string
  symbols: HoldingFeeSymbolItem[]
}

function createInitialDraft(): DraftRuleState {
  return {
    name: '',
    status: 'DISABLED',
    accountGroupExpression: '/Real/*',
    includeAccounts: '',
    excludeAccounts: '',
    chargeMode: 'POINTS',
    exemptionDays: 5,
    chargeFrequencyDays: 0,
    cumulative: false,
    weekdayCoefficients: { ...DEFAULT_WEEKDAY_COEFFICIENTS },
    chargeTime: '00:00',
    serverTimeZone: 'UTC',
    skipBalanceCheck: false,
    remark: 'Holding Fees',
    symbols: []
  }
}

export default function HoldingFeePage() {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [backendNotice, setBackendNotice] = useState<string | null>(null)

  const [rules, setRules] = useState<HoldingFeeRule[]>([])
  const [groupTreeData, setGroupTreeData] = useState<WildcardTreeNode[]>([])
  const [availableSymbols, setAvailableSymbols] = useState<string[]>([])
  const [dragIndex, setDragIndex] = useState<number | null>(null)

  // Editor modal
  const [modalOpen, setModalOpen] = useState(false)
  const [draft, setDraft] = useState<DraftRuleState>(createInitialDraft())

  // Symbol sub-modal
  const [symbolModalOpen, setSymbolModalOpen] = useState(false)
  const [newSymbolCode, setNewSymbolCode] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Refund preview modal (Balance:Charge)
  const [refundModalOpen, setRefundModalOpen] = useState(false)
  const [refundOrderId, setRefundOrderId] = useState('123456')
  const [refundCharges, setRefundCharges] = useState<HoldingFeeChargeEntry[]>([])
  const [refundLoading, setRefundLoading] = useState(false)
  const [manualChargeAmount, setManualChargeAmount] = useState('-12.00')

  // Exemption schedule simulator
  const [simOpenDate, setSimOpenDate] = useState('2025-07-18')
  const [simUnitFee, setSimUnitFee] = useState('-2.50')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [ruleRes, groupRes, symRes] = await Promise.all([
        getHoldingFeeRuleList(),
        getAccountGroupPageList({ current: 1, size: 300 }).catch(() => ({ success: false, data: undefined })),
        getSymbolPageList({ current: 1, size: 500 }).catch(() => ({ success: false, data: undefined }))
      ])

      if (ruleRes.success && Array.isArray(ruleRes.data)) {
        setRules([...ruleRes.data].sort((a, b) => a.sortOrder - b.sortOrder))
        setBackendNotice(null)
      } else {
        setBackendNotice(
          '持仓费后端接口（/api/trade-core/coreApi/holdingFeeRule/*）暂未部署或返回异常。保存和删除将严格校验服务端响应，CSV 导入导出与豁免/退款试算可本地即时校验。'
        )
      }

      if (groupRes?.success && Array.isArray(groupRes.data?.records)) {
        const realNodes: WildcardTreeNode[] = []
        const demoNodes: WildcardTreeNode[] = []
        for (const grp of groupRes.data.records) {
          const code = String(grp.groupCode || grp.groupName || grp.id || '')
          const prefix = grp.isSimulate ? 'Demo' : 'Real'
          const path = code.includes('/') ? code : `${prefix}/${code}`
          const node: WildcardTreeNode = { key: String(grp.id || path), label: code, path, isLeaf: true }
          if (grp.isSimulate) demoNodes.push(node)
          else realNodes.push(node)
        }
        setGroupTreeData([
          { key: 'hf-real', label: 'Real', path: 'Real', children: realNodes },
          { key: 'hf-demo', label: 'Demo', path: 'Demo', children: demoNodes }
        ])
      }

      if (symRes?.success && Array.isArray(symRes.data?.records)) {
        setAvailableSymbols(symRes.data.records.map((s: Symbol.SymbolListItem) => String(s.symbol || '')).filter(Boolean))
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openEditor = (record?: HoldingFeeRule, isCopy = false) => {
    if (record) {
      setDraft({
        id: isCopy ? undefined : record.id,
        name: isCopy ? `${record.name} (Copy)` : record.name,
        status: isCopy ? 'DISABLED' : record.status,
        accountGroupExpression: record.accountGroupExpression,
        includeAccounts: record.includeAccounts || '',
        excludeAccounts: record.excludeAccounts || '',
        chargeMode: record.chargeMode,
        exemptionDays: record.exemptionDays,
        chargeFrequencyDays: record.chargeFrequencyDays,
        cumulative: record.cumulative,
        weekdayCoefficients: { ...record.weekdayCoefficients },
        chargeTime: record.chargeTime || '00:00',
        serverTimeZone: record.serverTimeZone || 'UTC',
        skipBalanceCheck: Boolean(record.skipBalanceCheck),
        remark: record.remark || '',
        symbols: record.symbols.map((s) => ({ ...s }))
      })
    } else {
      setDraft(createInitialDraft())
    }
    setModalOpen(true)
  }

  const handleSaveRule = async () => {
    const check = validateHoldingFeeRule(draft)
    if (!check.valid) {
      message.error(check.message || '请检查必填项')
      return
    }
    setSaving(true)
    try {
      const res = await saveHoldingFeeRule({
        id: draft.id,
        name: draft.name.trim(),
        status: draft.status,
        accountGroupExpression: draft.accountGroupExpression.trim(),
        includeAccounts: draft.includeAccounts.trim(),
        excludeAccounts: draft.excludeAccounts.trim(),
        chargeMode: draft.chargeMode,
        exemptionDays: draft.exemptionDays,
        chargeFrequencyDays: draft.chargeFrequencyDays,
        cumulative: draft.cumulative,
        weekdayCoefficients: draft.weekdayCoefficients,
        chargeTime: draft.chargeTime,
        serverTimeZone: draft.serverTimeZone.trim() || 'UTC',
        skipBalanceCheck: draft.skipBalanceCheck,
        remark: draft.remark.trim(),
        symbols: draft.symbols
      })
      if (!res?.success || !res.data?.id || res.data.status !== draft.status) {
        message.error(res?.success ? '未能确认持仓费配置已保存' : res?.msg || '保存持仓费配置失败')
        return
      }
      message.success(draft.status === 'ENABLED' ? '持仓费规则已启用' : '持仓费规则已保存')
      setModalOpen(false)
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const handleToggle = async (record: HoldingFeeRule) => {
    const status = record.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
    const res = await toggleHoldingFeeRuleStatus(record.id, status)
    if (!res?.success || res.data?.id !== record.id || res.data.status !== status) {
      message.error(res?.msg || '未能确认持仓费规则状态')
      return
    }
    message.success(status === 'ENABLED' ? '持仓费规则已启用' : '持仓费规则已停用')
    await loadData()
  }

  const handleDeleteRule = async (id: string) => {
    const res = await removeHoldingFeeRule(id)
    if (!res?.success) {
      message.error(res?.msg || '删除持仓费规则失败：后端接口未响应成功')
      return
    }
    message.success('已删除持仓费规则')
    await loadData()
  }

  const handleReorder = async (fromIdx: number, toIdx: number) => {
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= rules.length || toIdx >= rules.length || fromIdx === toIdx) return
    const copy = [...rules]
    const [moved] = copy.splice(fromIdx, 1)
    copy.splice(toIdx, 0, moved)
    setSaving(true)
    try {
      const res = await sortHoldingFeeRules(copy.map((r) => r.id))
      if (!res?.success) {
        message.error(res?.msg || '更新持仓费优先级失败：后端接口未响应成功')
        return
      }
      setRules(copy.map((r, i) => ({ ...r, sortOrder: i + 1 })))
      message.success('持仓费规则排序已保存')
    } finally {
      setSaving(false)
    }
  }

  const handleAddSymbolToDraft = () => {
    const code = newSymbolCode.trim()
    if (!code) return
    if (draft.symbols.some((s) => s.symbol.toUpperCase() === code.toUpperCase())) {
      message.error('不可添加重复的品种')
      return
    }
    setDraft((prev) => ({
      ...prev,
      symbols: [...prev.symbols, { symbol: code, buyFee: '0', sellFee: '0' }]
    }))
    setNewSymbolCode('')
  }

  const handleExportCsv = () => {
    const csv = exportHoldingFeeSymbolsCsv(draft.symbols)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = buildHoldingFeeExportFilename()
    a.click()
    URL.revokeObjectURL(url)
    message.success('已导出英文标准格式持仓费品种 CSV')
  }

  const handleImportCsvFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      const parsed = parseHoldingFeeSymbolsCsv(text)
      if (parsed.errors.length > 0) {
        message.warning(`导入完成但跳过 ${parsed.errors.length} 行异常：${parsed.errors[0]}`)
      }
      if (parsed.items.length > 0) {
        setDraft((prev) => ({ ...prev, symbols: parsed.items }))
        message.success(`已全量替换导入 ${parsed.items.length} 个交易品种配置`)
      }
    }
    reader.readAsText(file)
    event.target.value = ''
  }

  const loadRefundCharges = async () => {
    if (!refundOrderId.trim()) return
    setRefundLoading(true)
    try {
      const res = await getOrderHoldingFeeCharges(refundOrderId.trim())
      if (res.success && Array.isArray(res.data)) {
        setRefundCharges(res.data)
      } else {
        setRefundCharges([])
        message.info('未从后端查询到历史扣费明细，可手动添加样本记录预览 Balance:Charge 退款单格式')
      }
    } finally {
      setRefundLoading(false)
    }
  }

  const refundPreview = useMemo(
    () => buildHoldingFeeRefundPreview(refundOrderId.trim() || '123456', refundCharges),
    [refundOrderId, refundCharges]
  )

  const scheduleSim = useMemo(() => {
    return simulateHoldingFeeSchedule({
      openDate: simOpenDate,
      horizonDays: 10,
      exemptionDays: draft.exemptionDays,
      chargeFrequencyDays: draft.chargeFrequencyDays,
      cumulative: draft.cumulative,
      weekdayCoefficients: draft.weekdayCoefficients,
      dailyUnitFee: simUnitFee
    })
  }, [simOpenDate, draft.exemptionDays, draft.chargeFrequencyDays, draft.cumulative, draft.weekdayCoefficients, simUnitFee])

  const columns: ColumnsType<HoldingFeeRule> = [
    {
      title: '拖拽',
      key: 'drag',
      width: 56,
      align: 'center',
      render: () => <HolderOutlined style={{ cursor: 'grab', color: '#8c8c8c' }} />
    },
    {
      title: '状态',
      key: 'status',
      width: 180,
      render: (_, row) => (
        <Space size={4}>
          <Tag color={row.status === 'ENABLED' ? 'green' : 'default'}>{row.status === 'ENABLED' ? '已启用' : '已停用'}</Tag>
          <Popconfirm
            title={row.status === 'ENABLED' ? '停用这条持仓费规则？' : '启用后将按规则自动计提持仓费，确认启用？'}
            onConfirm={() => handleToggle(row)}
          >
            <Button size="small">{row.status === 'ENABLED' ? '停用' : '启用'}</Button>
          </Popconfirm>
        </Space>
      )
    },
    { title: '名称', dataIndex: 'name', width: 160, render: (v: string) => <Text strong>{v}</Text> },
    {
      title: '账户组',
      dataIndex: 'accountGroupExpression',
      width: 170,
      render: (v: string) => <Tag color="blue">{v}</Tag>
    },
    {
      title: '模式',
      dataIndex: 'chargeMode',
      width: 120,
      render: (m: HoldingFeeChargeMode) => HOLDING_FEE_MODE_LABELS[m]
    },
    { title: '豁免期', dataIndex: 'exemptionDays', width: 90, render: (d: number) => `${d} 天` },
    {
      title: '累计收取',
      dataIndex: 'cumulative',
      width: 90,
      render: (c: boolean) => <Tag color={c ? 'orange' : 'default'}>{c ? '是' : '否'}</Tag>
    },
    {
      title: '系数（周日~周六）',
      dataIndex: 'weekdayCoefficients',
      width: 190,
      render: (coeffs: WeekdayCoefficientMap) => <Text code>{formatCoefficientsDisplay(coeffs)}</Text>
    },
    {
      title: '收取频率',
      dataIndex: 'chargeFrequencyDays',
      width: 130,
      render: (f: number) => (f === 0 ? '首次后不收' : `每 ${f} 天收取一次`)
    },
    { title: '收取时间', dataIndex: 'chargeTime', width: 180, render: (time: string, row) => `${time} ${row.serverTimeZone || 'UTC'}` },
    { title: '品种数', key: 'symCount', width: 80, render: (_, r) => r.symbols.length },
    { title: '备注', dataIndex: 'remark', width: 140, render: (v?: string) => v || '无' },
    {
      title: '操作',
      key: 'action',
      width: 260,
      fixed: 'right',
      render: (_, record, index) => (
        <Space size={4}>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEditor(record, false)}>
            编辑
          </Button>
          <Button type="link" size="small" icon={<CopyOutlined />} onClick={() => openEditor(record, true)}>
            复制
          </Button>
          <Button
            type="link"
            size="small"
            icon={<ArrowUpOutlined />}
            disabled={index === 0 || saving}
            onClick={() => handleReorder(index, index - 1)}
          />
          <Button
            type="link"
            size="small"
            icon={<ArrowDownOutlined />}
            disabled={index === rules.length - 1 || saving}
            onClick={() => handleReorder(index, index + 1)}
          />
          <Popconfirm title={`确认删除持仓费规则「${record.name}」？`} onConfirm={() => handleDeleteRule(record.id)}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  return (
    <PageContainer
      pageTitle="持仓费"
      subTitle="独立持仓费规则管理：豁免期、收取频率、工作日系数、品种 CSV 导入导出与 Balance:Charge 退款预览"
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {backendNotice && <Alert type="warning" showIcon message="后端 Wave-3 接口状态提示" description={backendNotice} />}

        <Alert
          type="warning"
          showIcon
          message="已启用的规则按指定时区自动计提持仓费，平仓时结算。"
          description="同一账户和品种按最后一条匹配的启用规则计费，替代原品种隔夜利息。负数为扣费，正数为补贴。退款预览不会生成退款单。"
        />

        <ProCard
          bordered
          title="持仓费规则列表"
          extra={
            <Space>
              <Button icon={<CalculatorOutlined />} onClick={() => setRefundModalOpen(true)}>
                Balance:Charge 退款预览
              </Button>
              <Button icon={<ReloadOutlined />} loading={loading} onClick={loadData}>
                刷新
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor()}>
                新增
              </Button>
            </Space>
          }
        >
          <Table<HoldingFeeRule>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={rules}
            scroll={{ x: 1550 }}
            pagination={false}
            onRow={(_record, index) => ({
              draggable: true,
              onDragStart: () => setDragIndex(index ?? null),
              onDragOver: (e) => e.preventDefault(),
              onDrop: () => {
                if (dragIndex !== null && index !== undefined && dragIndex !== index) {
                  handleReorder(dragIndex, index)
                }
                setDragIndex(null)
              }
            })}
          />
        </ProCard>
      </Space>

      {/* 新增 / 编辑持仓费规则 Modal */}
      <Modal
        title={draft.id ? '编辑持仓费规则' : '创建持仓费规则'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSaveRule}
        okText="保存配置"
        confirmLoading={saving}
        width={900}
      >
        <Form layout="vertical">
          <Row gutter={16}>
            <Col span={10}>
              <Form.Item label="名称" required>
                <Input
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="如：通用持仓费"
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="收取模式" required>
                <Select
                  value={draft.chargeMode}
                  onChange={(chargeMode: HoldingFeeChargeMode) => setDraft((p) => ({ ...p, chargeMode }))}
                  options={(Object.keys(HOLDING_FEE_MODE_LABELS) as HoldingFeeChargeMode[]).map((k) => ({
                    value: k,
                    label: HOLDING_FEE_MODE_LABELS[k]
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item label="状态">
                <Radio.Group value={draft.status} onChange={(e) => setDraft((p) => ({ ...p, status: e.target.value }))}>
                  <Radio value="ENABLED">启用</Radio>
                  <Radio value="DISABLED">停用</Radio>
                </Radio.Group>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label="账户组（支持 * 和 ! 通配符）" required>
            <WildcardCascader
              treeData={groupTreeData}
              value={draft.accountGroupExpression}
              onChange={(accountGroupExpression) => setDraft((p) => ({ ...p, accountGroupExpression }))}
              multiple
              previewModalTitle="浏览匹配账户组"
              placeholder="/Real/*"
            />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="账户（包含）" extra="多个账号以英文逗号分隔">
                <Input
                  value={draft.includeAccounts}
                  onChange={(e) => setDraft((p) => ({ ...p, includeAccounts: e.target.value }))}
                  placeholder="66882732, 66882918"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="账户（排除）" extra="匹配范围 = (账户组 ∪ 包含) - 排除">
                <Input
                  value={draft.excludeAccounts}
                  onChange={(e) => setDraft((p) => ({ ...p, excludeAccounts: e.target.value }))}
                  placeholder="66881564, 66881563"
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={6}>
              <Form.Item label="豁免期（天）" required extra="0 表示无豁免期">
                <InputNumber
                  min={0}
                  precision={0}
                  style={{ width: '100%' }}
                  value={draft.exemptionDays}
                  onChange={(v) => setDraft((p) => ({ ...p, exemptionDays: Number(v ?? 0) }))}
                />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item label="收取频率（天）" required extra="0 表示首次后不再收">
                <InputNumber
                  min={0}
                  precision={0}
                  style={{ width: '100%' }}
                  value={draft.chargeFrequencyDays}
                  onChange={(v) => setDraft((p) => ({ ...p, chargeFrequencyDays: Number(v ?? 0) }))}
                />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item label="累计收取" required>
                <Radio.Group value={draft.cumulative} onChange={(e) => setDraft((p) => ({ ...p, cumulative: Boolean(e.target.value) }))}>
                  <Radio value={false}>否</Radio>
                  <Radio value={true}>是</Radio>
                </Radio.Group>
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item label="收取时间（服务器时区）" required>
                <Input
                  value={draft.chargeTime}
                  onChange={(e) => setDraft((p) => ({ ...p, chargeTime: e.target.value }))}
                  placeholder="00:00"
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label="服务器时区" extra="例如 UTC 或 Asia/Shanghai">
            <Input value={draft.serverTimeZone} onChange={(e) => setDraft((p) => ({ ...p, serverTimeZone: e.target.value }))} />
          </Form.Item>
          <Form.Item label="每日系数（勾选启用；取消勾选=不配置，跳过且顺延豁免期；配置 0=计入天数但当日免费）" required>
            <Row gutter={8}>
              {HOLDING_FEE_WEEKDAYS.map(({ key, label }) => {
                const rawVal = draft.weekdayCoefficients[key]
                const configured = rawVal !== undefined && rawVal !== null
                return (
                  <Col span={3} key={key}>
                    <Space direction="vertical" size={4} style={{ width: '100%' }}>
                      <Checkbox
                        checked={configured}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setDraft((p) => ({
                            ...p,
                            weekdayCoefficients: {
                              ...p.weekdayCoefficients,
                              [key]: checked ? '1' : null
                            }
                          }))
                        }}
                      >
                        {label}
                      </Checkbox>
                      <Input
                        size="small"
                        disabled={!configured}
                        value={configured ? String(rawVal) : ''}
                        placeholder="-"
                        onChange={(e) => {
                          const val = e.target.value
                          setDraft((p) => ({
                            ...p,
                            weekdayCoefficients: { ...p.weekdayCoefficients, [key]: val }
                          }))
                        }}
                      />
                    </Space>
                  </Col>
                )
              })}
            </Row>
          </Form.Item>

          <Row gutter={16} align="middle">
            <Col span={12}>
              <Form.Item label="备注">
                <Input
                  value={draft.remark}
                  onChange={(e) => setDraft((p) => ({ ...p, remark: e.target.value }))}
                  placeholder="Holding Fees"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Space direction="vertical" size={8}>
                <Checkbox
                  checked={draft.skipBalanceCheck}
                  onChange={(e) => setDraft((p) => ({ ...p, skipBalanceCheck: e.target.checked }))}
                >
                  在不检查余额和可用保证金的情况下执行操作
                </Checkbox>
                <Button type="primary" ghost onClick={() => setSymbolModalOpen(true)}>
                  配置交易品种 ({draft.symbols.length})
                </Button>
              </Space>
            </Col>
          </Row>

          <Divider style={{ margin: '8px 0 12px' }} />

          <ProCard bordered size="small" title="豁免期与累计收取 10 日排期模拟">
            <Space wrap style={{ marginBottom: 8 }}>
              <Input
                size="small"
                style={{ width: 190 }}
                addonBefore="开仓日"
                value={simOpenDate}
                onChange={(e) => setSimOpenDate(e.target.value)}
              />
              <Input
                size="small"
                style={{ width: 190 }}
                addonBefore="日基费"
                value={simUnitFee}
                onChange={(e) => setSimUnitFee(e.target.value)}
              />
              <Tag color="blue">首次收费日：{scheduleSim.firstChargeDate || '模拟窗口内未触发'}</Tag>
              <Tag color="purple">窗口合计：{scheduleSim.totalFee}</Tag>
            </Space>
            <Space wrap size={4}>
              {scheduleSim.days.map((d) => (
                <Tag
                  key={d.date}
                  color={
                    d.action === 'CHARGE_FIRST'
                      ? 'red'
                      : d.action === 'CHARGE_RECURRING'
                      ? 'orange'
                      : d.action === 'SKIPPED_UNCONFIGURED'
                      ? 'default'
                      : 'green'
                  }
                >
                  {d.date.slice(5)} ({HOLDING_FEE_WEEKDAYS[d.weekday].shortLabel}):{' '}
                  {d.action === 'SKIPPED_UNCONFIGURED'
                    ? '跳过'
                    : d.action === 'EXEMPT'
                    ? '豁免'
                    : d.action === 'NO_CHARGE'
                    ? '0'
                    : `${d.feeAmount} (×${d.multiplierApplied})`}
                </Tag>
              ))}
            </Space>
          </ProCard>
        </Form>
      </Modal>

      {/* 配置交易品种 + CSV 导入导出 Modal */}
      <Modal
        title={`配置交易品种 (${draft.symbols.length})`}
        open={symbolModalOpen}
        onCancel={() => setSymbolModalOpen(false)}
        onOk={() => setSymbolModalOpen(false)}
        width={760}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space>
              <Select
                showSearch
                allowClear
                placeholder="选择品种"
                style={{ width: 200 }}
                value={newSymbolCode || undefined}
                onChange={(val) => setNewSymbolCode(val || '')}
                options={availableSymbols.map((s) => ({ value: s, label: s }))}
              />
              <Input
                placeholder="或手动输入品种代码"
                style={{ width: 170 }}
                value={newSymbolCode}
                onChange={(e) => setNewSymbolCode(e.target.value)}
              />
              <Button type="primary" icon={<PlusOutlined />} onClick={handleAddSymbolToDraft}>
                添加品种
              </Button>
            </Space>
            <Space>
              <input ref={fileInputRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={handleImportCsvFile} />
              <Button icon={<UploadOutlined />} onClick={() => fileInputRef.current?.click()}>
                导入 CSV（全替换）
              </Button>
              <Button icon={<DownloadOutlined />} onClick={handleExportCsv}>
                导出 CSV
              </Button>
            </Space>
          </Space>

          <Table<HoldingFeeSymbolItem>
            rowKey="symbol"
            size="small"
            pagination={{ pageSize: 8 }}
            dataSource={draft.symbols}
            columns={[
              { title: '品种', dataIndex: 'symbol', width: 160, render: (v: string) => <Text strong>{v}</Text> },
              {
                title: '持仓费（买入）',
                dataIndex: 'buyFee',
                render: (val: string, record) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) => {
                      const next = e.target.value
                      setDraft((p) => ({
                        ...p,
                        symbols: p.symbols.map((s) => (s.symbol === record.symbol ? { ...s, buyFee: next } : s))
                      }))
                    }}
                  />
                )
              },
              {
                title: '持仓费（卖出）',
                dataIndex: 'sellFee',
                render: (val: string, record) => (
                  <Input
                    size="small"
                    value={val}
                    onChange={(e) => {
                      const next = e.target.value
                      setDraft((p) => ({
                        ...p,
                        symbols: p.symbols.map((s) => (s.symbol === record.symbol ? { ...s, sellFee: next } : s))
                      }))
                    }}
                  />
                )
              },
              {
                title: '操作',
                key: 'op',
                width: 80,
                render: (_, record) => (
                  <Button
                    type="link"
                    danger
                    size="small"
                    onClick={() => setDraft((p) => ({ ...p, symbols: p.symbols.filter((s) => s.symbol !== record.symbol) }))}
                  >
                    删除
                  </Button>
                )
              }
            ]}
          />
        </Space>
      </Modal>

      {/* Balance:Charge 退款预览 Modal */}
      <Modal
        title="市价单 Cancel/Remove 反向 Balance:Charge 持仓费退款预览"
        open={refundModalOpen}
        onCancel={() => setRefundModalOpen(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setRefundModalOpen(false)}>
            关闭
          </Button>
        ]}
        width={720}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Alert type="info" showIcon message="退款预览仅供试算" description="根据当前明细或手动添加的样本计算退款金额，不会提交退款。" />

          <Space wrap>
            <Input
              addonBefore="市价单 ID"
              value={refundOrderId}
              onChange={(e) => setRefundOrderId(e.target.value)}
              style={{ width: 220 }}
            />
            <Button type="primary" loading={refundLoading} onClick={loadRefundCharges}>
              查询已收持仓费
            </Button>
            <Input
              addonBefore="模拟扣费"
              value={manualChargeAmount}
              onChange={(e) => setManualChargeAmount(e.target.value)}
              style={{ width: 180 }}
            />
            <Button
              onClick={() =>
                setRefundCharges((prev) => [
                  ...prev,
                  {
                    chargeId: `chg-${Date.now()}`,
                    orderId: refundOrderId.trim() || '123456',
                    chargeDate: new Date().toISOString().slice(0, 10),
                    amount: manualChargeAmount,
                    currency: 'USD',
                    remark: `Holding Fees (#${refundOrderId.trim() || '123456'})`
                  }
                ])
              }
            >
              添加试算行
            </Button>
          </Space>

          <ProCard bordered size="small" title="生成反向资金单预览">
            <Space direction="vertical" size={4}>
              <Text>
                订单类型：<Tag color="purple">{refundPreview.balanceOrderType}</Tag>
              </Text>
              <Text>
                关联市价单：#{refundPreview.orderId}（累计扣费 {refundPreview.chargeCount} 笔，合计 {refundPreview.totalCharged}{' '}
                {refundPreview.currency}）
              </Text>
              <Text>
                反向退款金额：
                <Tag color="green">
                  {refundPreview.refundAmount} {refundPreview.currency}
                </Tag>
              </Text>
              <Text>
                资金单备注：<Text code>{refundPreview.refundRemark}</Text>
              </Text>
            </Space>
          </ProCard>
        </Space>
      </Modal>
    </PageContainer>
  )
}
