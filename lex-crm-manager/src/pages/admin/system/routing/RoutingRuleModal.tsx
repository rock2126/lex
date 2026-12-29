import { DeleteOutlined, InfoCircleOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Card,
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
  Tag,
  Tooltip,
  Typography
} from 'antd'
import React, { useEffect, useState } from 'react'

import WildcardCascader from '@/components/Admin/WildcardCascader'
import type {
  GatewayRecord,
  RoutingActionType,
  RoutingConditionGroupKey,
  RoutingConditionItem,
  RoutingConditionOperator,
  RoutingFillMode,
  RoutingPriceMode,
  RoutingRule,
  SaveRoutingRulePayload
} from '@/services/api/tradeEngine'
import { extractTradeEngineError, saveRoutingRule } from '@/services/api/tradeEngine'
import type { WildcardTreeNode } from '@/utils/wildcard'

import {
  DEFAULT_INSTANT_MAX_TIME_DEVIATION_SEC,
  DEFAULT_PREPROCESSING,
  ROUTING_BATCH1_FIELDS,
  ROUTING_CONDITION_GROUP_LABELS,
  validateRoutingRule
} from './model'

const { Text } = Typography

export interface RoutingRuleModalProps {
  open: boolean
  initialRecord?: RoutingRule | null
  existingRuleCount: number
  gateways: readonly GatewayRecord[]
  accountGroupTree: readonly WildcardTreeNode[]
  symbolTree: readonly WildcardTreeNode[]
  onCancel: () => void
  onSaved: () => void
}

interface RoutingFormValues {
  name: string
  priority: number
  actionType: RoutingActionType
  targetGatewayId?: string
  dealerPriority: number
  delayMs: number
  priceMode: RoutingPriceMode
  preprocessingEnabled: boolean
  fillMode: RoutingFillMode
  instantMaxTimeDeviationSec: number
  instantMaxPositiveSlippagePoints?: string
  instantMaxNegativeSlippagePoints?: string
  autoConfirm: boolean
  checkStopLevel: boolean
  rejectOnPriceGap: boolean
  remark?: string
}

const OPERATOR_LABELS: Record<RoutingConditionOperator, string> = {
  MATCH: '通配符匹配',
  EQ: '等于 (=)',
  NEQ: '不等于 (≠)',
  IN: '包含于 (IN)',
  NOT_IN: '不包含于 (NOT IN)',
  GT: '大于 (>)',
  GTE: '大于等于 (≥)',
  LT: '小于 (<)',
  LTE: '小于等于 (≤)',
  BETWEEN: '介于区间'
}

const GROUP_OPTIONS: Array<{ label: string; value: RoutingConditionGroupKey }> = (
  Object.keys(ROUTING_CONDITION_GROUP_LABELS) as RoutingConditionGroupKey[]
).map((key) => ({ label: ROUTING_CONDITION_GROUP_LABELS[key], value: key }))

export const RoutingRuleModal: React.FC<RoutingRuleModalProps> = ({
  open,
  initialRecord,
  existingRuleCount,
  gateways,
  accountGroupTree,
  symbolTree,
  onCancel,
  onSaved
}) => {
  const [form] = Form.useForm<RoutingFormValues>()
  const [conditions, setConditions] = useState<RoutingConditionItem[]>([])
  const [submitting, setSubmitting] = useState(false)

  const actionType = Form.useWatch('actionType', form) || 'GATEWAY'
  const preprocessingEnabled = Form.useWatch('preprocessingEnabled', form) ?? false
  const fillMode = Form.useWatch('fillMode', form) || 'MARKET'

  useEffect(() => {
    if (!open) return
    if (initialRecord) {
      form.setFieldsValue({
        name: initialRecord.name,
        priority: initialRecord.priority,
        actionType: initialRecord.actionType,
        targetGatewayId: initialRecord.targetGatewayId,
        dealerPriority: initialRecord.dealerPriority,
        delayMs: initialRecord.delayMs,
        priceMode: initialRecord.priceMode,
        preprocessingEnabled: initialRecord.preprocessing?.enabled ?? false,
        fillMode: initialRecord.preprocessing?.fillMode ?? 'MARKET',
        instantMaxTimeDeviationSec: initialRecord.preprocessing?.instantMaxTimeDeviationSec ?? DEFAULT_INSTANT_MAX_TIME_DEVIATION_SEC,
        instantMaxPositiveSlippagePoints: initialRecord.preprocessing?.instantMaxPositiveSlippagePoints,
        instantMaxNegativeSlippagePoints: initialRecord.preprocessing?.instantMaxNegativeSlippagePoints,
        autoConfirm: initialRecord.preprocessing?.autoConfirm ?? true,
        checkStopLevel: initialRecord.preprocessing?.checkStopLevel ?? true,
        rejectOnPriceGap: initialRecord.preprocessing?.rejectOnPriceGap ?? false,
        remark: initialRecord.remark
      })
      setConditions(initialRecord.conditions || [])
    } else {
      form.resetFields()
      form.setFieldsValue({
        priority: existingRuleCount + 1,
        actionType: 'GATEWAY',
        dealerPriority: 10,
        delayMs: 0,
        priceMode: 'MARKET_PRICE',
        preprocessingEnabled: DEFAULT_PREPROCESSING.enabled,
        fillMode: DEFAULT_PREPROCESSING.fillMode,
        instantMaxTimeDeviationSec: DEFAULT_INSTANT_MAX_TIME_DEVIATION_SEC,
        autoConfirm: DEFAULT_PREPROCESSING.autoConfirm,
        checkStopLevel: DEFAULT_PREPROCESSING.checkStopLevel,
        rejectOnPriceGap: DEFAULT_PREPROCESSING.rejectOnPriceGap
      })
      setConditions([
        {
          id: `cond_${Date.now()}`,
          group: 'ACCOUNT',
          field: 'accountGroup',
          operator: 'MATCH',
          value: '*'
        }
      ])
    }
  }, [open, initialRecord, existingRuleCount, form])

  const handleAddCondition = () => {
    setConditions((prev) => [
      ...prev,
      {
        id: `cond_${Date.now()}_${prev.length}`,
        group: 'SYMBOL',
        field: 'symbol',
        operator: 'MATCH',
        value: '*'
      }
    ])
  }

  const updateCondition = (id: string, patch: Partial<RoutingConditionItem>) => {
    setConditions((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  const handleGroupChange = (id: string, group: RoutingConditionGroupKey) => {
    const firstField = ROUTING_BATCH1_FIELDS.find((f) => f.group === group)
    if (!firstField) return
    updateCondition(id, {
      group,
      field: firstField.field,
      operator: firstField.operators[0],
      value: '',
      valueMax: undefined
    })
  }

  const handleFieldChange = (id: string, fieldName: string) => {
    const def = ROUTING_BATCH1_FIELDS.find((f) => f.field === fieldName)
    if (!def) return
    updateCondition(id, {
      field: def.field,
      operator: def.operators[0],
      value: '',
      valueMax: undefined
    })
  }

  const handleSubmit = async () => {
    const values = await form.validateFields()
    const targetGw = gateways.find((g) => g.id === values.targetGatewayId)
    const payload: SaveRoutingRulePayload = {
      id: initialRecord?.id,
      name: values.name.trim(),
      enabled: initialRecord?.enabled ?? false,
      priority: Number(values.priority),
      conditions,
      actionType: values.actionType,
      targetGatewayId: values.actionType === 'GATEWAY' ? values.targetGatewayId : undefined,
      targetGatewayName: values.actionType === 'GATEWAY' ? targetGw?.name : undefined,
      dealerPriority: Number(values.dealerPriority),
      delayMs: Number(values.delayMs),
      priceMode: values.priceMode,
      preprocessing: {
        enabled: values.preprocessingEnabled,
        fillMode: values.fillMode,
        instantMaxTimeDeviationSec: Number(values.instantMaxTimeDeviationSec ?? DEFAULT_INSTANT_MAX_TIME_DEVIATION_SEC),
        instantMaxPositiveSlippagePoints: values.instantMaxPositiveSlippagePoints?.trim() || undefined,
        instantMaxNegativeSlippagePoints: values.instantMaxNegativeSlippagePoints?.trim() || undefined,
        autoConfirm: values.autoConfirm,
        checkStopLevel: values.checkStopLevel,
        rejectOnPriceGap: values.rejectOnPriceGap
      },
      remark: values.remark?.trim()
    }

    const validation = validateRoutingRule(payload, existingRuleCount, Boolean(initialRecord))
    if (!validation.valid) {
      message.error(validation.errors[0])
      return
    }

    setSubmitting(true)
    try {
      const res = await saveRoutingRule(payload)
      if (!res?.success || !res.data?.id || res.data.enabled !== payload.enabled) {
        message.error(res?.success ? '未能确认路由配置已保存' : extractTradeEngineError(res, '保存路由配置失败'))
        return
      }
      message.success('路由配置已保存')
      onSaved()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={initialRecord ? `编辑路由规则 - ${initialRecord.name}` : '新增路由规则（最多 32 条）'}
      width={940}
      destroyOnClose
      maskClosable={false}
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={handleSubmit}
      okText="保存配置"
      cancelText="取消"
    >
      <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="已启用规则保存后应用于后续新开仓订单。" />
      <Form form={form} layout="vertical">
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="name" label="规则名称" rules={[{ required: true, message: '请输入规则名称' }]}>
              <Input placeholder="例如 VIP_XAUUSD_A_Book" maxLength={64} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item name="priority" label="匹配优先级（自上而下）" rules={[{ required: true }]}>
              <InputNumber min={1} max={32} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item label="配置标记">
              <Tag>{initialRecord?.enabled ? '执行中' : '停用'}</Tag>
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" plain>
          监测条件（6 大条件分组，V1.0.0 仅展示批次 1 条件）
        </Divider>

        <Space direction="vertical" style={{ width: '100%', marginBottom: 12 }}>
          {conditions.map((cond) => {
            const fieldsInGroup = ROUTING_BATCH1_FIELDS.filter((f) => f.group === cond.group)
            const fieldDef = ROUTING_BATCH1_FIELDS.find((f) => f.field === cond.field) || fieldsInGroup[0]
            return (
              <Card key={cond.id} size="small" bodyStyle={{ padding: 10 }}>
                <Row gutter={8} align="middle">
                  <Col span={4}>
                    <Select
                      size="small"
                      style={{ width: '100%' }}
                      value={cond.group}
                      options={GROUP_OPTIONS}
                      onChange={(g) => handleGroupChange(cond.id, g)}
                    />
                  </Col>
                  <Col span={5}>
                    <Space size={4} style={{ width: '100%' }}>
                      <Select
                        size="small"
                        style={{ width: 150 }}
                        value={cond.field}
                        options={fieldsInGroup.map((f) => ({ label: f.label, value: f.field }))}
                        onChange={(f) => handleFieldChange(cond.id, f)}
                      />
                      {fieldDef && (
                        <Tooltip title={fieldDef.tooltip}>
                          <InfoCircleOutlined style={{ color: '#8c8c8c' }} />
                        </Tooltip>
                      )}
                    </Space>
                  </Col>
                  <Col span={4}>
                    <Select
                      size="small"
                      style={{ width: '100%' }}
                      value={cond.operator}
                      options={(fieldDef?.operators || ['EQ']).map((op) => ({
                        label: OPERATOR_LABELS[op],
                        value: op
                      }))}
                      onChange={(op) => updateCondition(cond.id, { operator: op })}
                    />
                  </Col>
                  <Col span={9}>
                    {fieldDef?.valueType === 'WILDCARD_GROUP' ? (
                      <WildcardCascader
                        treeData={accountGroupTree}
                        multiple
                        showPreviewButton
                        value={cond.value}
                        onChange={(v) => updateCondition(cond.id, { value: v })}
                        placeholder="Real/*, !Demo/*"
                      />
                    ) : fieldDef?.valueType === 'WILDCARD_SYMBOL' ? (
                      <WildcardCascader
                        treeData={symbolTree}
                        multiple
                        showPreviewButton
                        value={cond.value}
                        onChange={(v) => updateCondition(cond.id, { value: v })}
                        placeholder="Forex/*, Metals/XAUUSD"
                      />
                    ) : fieldDef?.valueType === 'CURRENCY' || fieldDef?.valueType === 'ENUM' ? (
                      <Select
                        size="small"
                        style={{ width: '100%' }}
                        mode={cond.operator === 'IN' || cond.operator === 'NOT_IN' ? 'multiple' : undefined}
                        showSearch
                        placeholder="请选择"
                        value={
                          cond.operator === 'IN' || cond.operator === 'NOT_IN'
                            ? cond.value
                              ? cond.value.split(',').filter(Boolean)
                              : []
                            : cond.value || undefined
                        }
                        options={fieldDef.options}
                        onChange={(val) =>
                          updateCondition(cond.id, {
                            value: Array.isArray(val) ? val.join(',') : String(val || '')
                          })
                        }
                      />
                    ) : cond.operator === 'BETWEEN' ? (
                      <Space size={4} style={{ width: '100%' }}>
                        <Input
                          size="small"
                          placeholder={fieldDef?.valueType === 'TIME_RANGE' ? '00:00' : '最小值'}
                          value={cond.value}
                          onChange={(e) => updateCondition(cond.id, { value: e.target.value })}
                        />
                        <Text>~</Text>
                        <Input
                          size="small"
                          placeholder={fieldDef?.valueType === 'TIME_RANGE' ? '23:59' : '最大值'}
                          value={cond.valueMax || ''}
                          onChange={(e) => updateCondition(cond.id, { valueMax: e.target.value })}
                        />
                      </Space>
                    ) : (
                      <Input
                        size="small"
                        placeholder="输入条件值（多值用逗号分隔）"
                        value={cond.value}
                        onChange={(e) => updateCondition(cond.id, { value: e.target.value })}
                      />
                    )}
                  </Col>
                  <Col span={2} style={{ textAlign: 'right' }}>
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => setConditions((prev) => prev.filter((item) => item.id !== cond.id))}
                    />
                  </Col>
                </Row>
              </Card>
            )
          })}

          <Button type="dashed" block icon={<PlusOutlined />} onClick={handleAddCondition}>
            添加监测条件（全部满足 AND）
          </Button>
        </Space>

        <Divider orientation="left" plain>
          执行动作与 Dealer 优先级
        </Divider>

        <Row gutter={16}>
          <Col span={8}>
            <Form.Item name="actionType" label="路由动作" rules={[{ required: true }]}>
              <Select
                options={[
                  { label: '转发 LP 网关（A-Book）', value: 'GATEWAY' },
                  { label: '内部清算（B-Book）', value: 'INTERNAL_B_BOOK' },
                  { label: '交由 Dealer 人工处理', value: 'DEALER' },
                  { label: '直接拒绝（Reject）', value: 'REJECT' }
                ]}
              />
            </Form.Item>
          </Col>
          {actionType === 'GATEWAY' && (
            <Col span={8}>
              <Form.Item name="targetGatewayId" label="目标网关" rules={[{ required: true, message: '请选择目标网关' }]}>
                <Select
                  placeholder="选择已配置的 Trade / Trade+Quote 网关"
                  options={gateways.map((g) => ({ label: `${g.name} (${g.code})`, value: g.id }))}
                />
              </Form.Item>
            </Col>
          )}
          <Col span={8}>
            <Form.Item name="dealerPriority" label="Dealer 处理优先级（0~100）" rules={[{ required: true }]}>
              <InputNumber min={0} max={100} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="delayMs" label="路由延迟 (ms)" rules={[{ required: true }]}>
              <InputNumber min={0} max={60000} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="priceMode" label="报价 / 成交价格模式" rules={[{ required: true }]}>
              <Select
                options={[
                  { label: '按实时市场价 (Market Price)', value: 'MARKET_PRICE' },
                  { label: '按客户端请求价 (Request Price)', value: 'REQUEST_PRICE' },
                  { label: '最优 LP 报价 (Best LP)', value: 'BEST_LP' },
                  { label: '加权均价 (VWAP)', value: 'VWAP' }
                ]}
              />
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" plain>
          订单预处理与 V1.0.0 Instant 模式偏差控制
        </Divider>

        <Row gutter={16}>
          <Col span={6}>
            <Form.Item name="preprocessingEnabled" label="配置订单预处理" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
          {preprocessingEnabled && (
            <>
              <Col span={6}>
                <Form.Item name="fillMode" label="预处理成交模式" rules={[{ required: true }]}>
                  <Select
                    options={[
                      { label: '按 Market 模式成交', value: 'MARKET' },
                      { label: '按 Instant 模式成交', value: 'INSTANT' }
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col span={4}>
                <Form.Item name="autoConfirm" label="自动确认" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={4}>
                <Form.Item name="checkStopLevel" label="校验止损距离" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={4}>
                <Form.Item name="rejectOnPriceGap" label="跳空拒单" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
            </>
          )}
        </Row>

        {preprocessingEnabled && fillMode === 'INSTANT' && (
          <Alert
            type="info"
            style={{ marginBottom: 16 }}
            message="V1.0.0 Instant 模式参数（默认：最大时间偏差 7s，正/负滑点不设限）"
            description={
              <Row gutter={16} style={{ marginTop: 8 }}>
                <Col span={8}>
                  <Form.Item
                    name="instantMaxTimeDeviationSec"
                    label="最大时间偏差 (s)"
                    rules={[{ required: true, message: '请输入最大时间偏差' }]}
                    style={{ marginBottom: 0 }}
                  >
                    <InputNumber min={0} max={300} addonAfter="s" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="instantMaxPositiveSlippagePoints" label="最大正滑点 (points，留空=未设置)" style={{ marginBottom: 0 }}>
                    <Input placeholder="未设置" suffix="points" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="instantMaxNegativeSlippagePoints" label="最大负滑点 (points，留空=未设置)" style={{ marginBottom: 0 }}>
                    <Input placeholder="未设置" suffix="points" />
                  </Form.Item>
                </Col>
              </Row>
            }
          />
        )}

        <Form.Item name="remark" label="备注">
          <Input.TextArea rows={2} maxLength={256} placeholder="规则说明与风控备注" />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export default RoutingRuleModal
