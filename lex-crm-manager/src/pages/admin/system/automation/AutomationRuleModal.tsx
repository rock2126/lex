import { ApiOutlined, DeleteOutlined, FolderAddOutlined, PlusOutlined } from '@ant-design/icons'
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
  Radio,
  Row,
  Select,
  Space,
  Tag,
  Typography
} from 'antd'
import React, { useEffect, useState } from 'react'

import WildcardCascader from '@/components/Admin/WildcardCascader'
import type {
  AutomationAction,
  AutomationActionType,
  AutomationCombinator,
  AutomationConditionField,
  AutomationConditionGroup,
  AutomationConditionLeaf,
  AutomationConditionNode,
  AutomationOperator,
  AutomationRule,
  AutomationTriggerEvent,
  AutomationWebhookAction,
  SaveAutomationRulePayload
} from '@/services/api/tradeEngine'
import { extractTradeEngineError, saveAutomationRule, testAutomationWebhook } from '@/services/api/tradeEngine'
import type { WildcardTreeNode } from '@/utils/wildcard'
import { ALL_CURRENCIES } from '@/utils/wildcard'

import {
  AUTOMATION_FIELD_SPECS,
  AUTOMATION_TRIGGER_OPTIONS,
  createDefaultConditionTree,
  MAX_CONDITION_NESTING_DEPTH,
  validateAutomationRule
} from './model'

const { Text } = Typography

export interface AutomationRuleModalProps {
  open: boolean
  initialRecord?: AutomationRule | null
  accountGroupTree: readonly WildcardTreeNode[]
  symbolTree: readonly WildcardTreeNode[]
  onCancel: () => void
  onSaved: () => void
}

interface AutomationFormValues {
  name: string
  triggerEvent: AutomationTriggerEvent
  accountGroupWildcard: string
  cooldownSec: number
  maxExecutionsPerAccount?: number
  remark?: string
}

const OPERATOR_LABELS: Record<AutomationOperator, string> = {
  EQ: '=',
  NEQ: '≠',
  GT: '>',
  GTE: '≥',
  LT: '<',
  LTE: '≤',
  IN: 'IN',
  NOT_IN: 'NOT IN',
  CONTAINS: '包含',
  WILDCARD: '通配符'
}

function updateGroupTree(
  root: AutomationConditionGroup,
  targetId: string,
  updater: (node: AutomationConditionNode) => AutomationConditionNode | null
): AutomationConditionGroup {
  if (root.id === targetId) {
    const updated = updater(root)
    return updated && updated.kind === 'GROUP' ? updated : root
  }
  const nextChildren: AutomationConditionNode[] = []
  for (const child of root.children) {
    if (child.id === targetId) {
      const updated = updater(child)
      if (updated) nextChildren.push(updated)
    } else if (child.kind === 'GROUP') {
      nextChildren.push(updateGroupTree(child, targetId, updater))
    } else {
      nextChildren.push(child)
    }
  }
  return { ...root, children: nextChildren }
}

export const AutomationRuleModal: React.FC<AutomationRuleModalProps> = ({
  open,
  initialRecord,
  accountGroupTree,
  symbolTree,
  onCancel,
  onSaved
}) => {
  const [form] = Form.useForm<AutomationFormValues>()
  const [conditionTree, setConditionTree] = useState<AutomationConditionGroup>(() => createDefaultConditionTree())
  const [actions, setActions] = useState<AutomationAction[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [testingWebhookId, setTestingWebhookId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    if (initialRecord) {
      form.setFieldsValue({
        name: initialRecord.name,
        triggerEvent: initialRecord.triggerEvent,
        accountGroupWildcard: initialRecord.accountGroupWildcard || '*',
        cooldownSec: initialRecord.cooldownSec,
        maxExecutionsPerAccount: initialRecord.maxExecutionsPerAccount,
        remark: initialRecord.remark
      })
      setConditionTree(initialRecord.conditionTree || createDefaultConditionTree())
      setActions(initialRecord.actions || [])
    } else {
      form.resetFields()
      form.setFieldsValue({
        triggerEvent: 'ACCOUNT_DEPOSIT',
        accountGroupWildcard: '*',
        cooldownSec: 60
      })
      setConditionTree(createDefaultConditionTree())
      setActions([
        {
          id: `act_${Date.now()}`,
          type: 'CONFIG',
          targetField: 'TRADE_LICENSE',
          targetValue: 'DISABLED'
        }
      ])
    }
  }, [open, initialRecord, form])

  const handleAddLeaf = (groupId: string) => {
    const newLeaf: AutomationConditionLeaf = {
      id: `leaf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'LEAF',
      field: 'balance',
      operator: 'GTE',
      value: '0'
    }
    setConditionTree((prev) =>
      updateGroupTree(prev, groupId, (node) => (node.kind === 'GROUP' ? { ...node, children: [...node.children, newLeaf] } : node))
    )
  }

  const handleAddSubGroup = (groupId: string) => {
    const subGroup: AutomationConditionGroup = {
      id: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'GROUP',
      combinator: 'OR',
      children: [
        {
          id: `leaf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'LEAF',
          field: 'depositCurrency',
          operator: 'EQ',
          value: 'USD'
        }
      ]
    }
    setConditionTree((prev) =>
      updateGroupTree(prev, groupId, (node) => (node.kind === 'GROUP' ? { ...node, children: [...node.children, subGroup] } : node))
    )
  }

  const handleChangeCombinator = (groupId: string, combinator: AutomationCombinator) => {
    setConditionTree((prev) => updateGroupTree(prev, groupId, (node) => (node.kind === 'GROUP' ? { ...node, combinator } : node)))
  }

  const handleUpdateLeaf = (leafId: string, patch: Partial<AutomationConditionLeaf>) => {
    setConditionTree((prev) => updateGroupTree(prev, leafId, (node) => (node.kind === 'LEAF' ? { ...node, ...patch } : node)))
  }

  const handleDeleteNode = (nodeId: string) => {
    setConditionTree((prev) => updateGroupTree(prev, nodeId, () => null))
  }

  const renderConditionGroup = (group: AutomationConditionGroup, depth: number): React.ReactNode => {
    const isRoot = depth === 1
    return (
      <Card
        key={group.id}
        size="small"
        style={{
          marginBottom: 8,
          borderLeft: `3px solid ${group.combinator === 'AND' ? '#1677ff' : '#fa8c16'}`,
          background: depth % 2 === 0 ? 'var(--crm-surface-subtle)' : 'var(--crm-surface)'
        }}
        title={
          <Space size={8}>
            <Text strong>{isRoot ? '根条件组' : `嵌套条件组 (L${depth})`}</Text>
            <Radio.Group
              size="small"
              optionType="button"
              value={group.combinator}
              onChange={(e) => handleChangeCombinator(group.id, e.target.value as AutomationCombinator)}
              options={[
                { label: '满足全部 (AND)', value: 'AND' },
                { label: '满足任一 (OR)', value: 'OR' }
              ]}
            />
          </Space>
        }
        extra={
          <Space size={4}>
            <Button size="small" icon={<PlusOutlined />} onClick={() => handleAddLeaf(group.id)}>
              添加条件
            </Button>
            {depth < MAX_CONDITION_NESTING_DEPTH && (
              <Button size="small" icon={<FolderAddOutlined />} onClick={() => handleAddSubGroup(group.id)}>
                添加嵌套组
              </Button>
            )}
            {!isRoot && <Button size="small" danger type="text" icon={<DeleteOutlined />} onClick={() => handleDeleteNode(group.id)} />}
          </Space>
        }
      >
        <Space direction="vertical" style={{ width: '100%' }} size={8}>
          {group.children.map((child) => {
            if (child.kind === 'GROUP') {
              return renderConditionGroup(child, depth + 1)
            }
            const spec = AUTOMATION_FIELD_SPECS.find((f) => f.field === child.field) || AUTOMATION_FIELD_SPECS[0]
            return (
              <Row gutter={8} key={child.id} align="middle">
                <Col span={6}>
                  <Select
                    size="small"
                    style={{ width: '100%' }}
                    value={child.field}
                    options={AUTOMATION_FIELD_SPECS.map((f) => ({ label: f.label, value: f.field }))}
                    onChange={(field: AutomationConditionField) => {
                      const nextSpec = AUTOMATION_FIELD_SPECS.find((f) => f.field === field)
                      handleUpdateLeaf(child.id, {
                        field,
                        operator: nextSpec?.operators[0] || 'EQ',
                        value: ''
                      })
                    }}
                  />
                </Col>
                <Col span={4}>
                  <Select
                    size="small"
                    style={{ width: '100%' }}
                    value={child.operator}
                    options={spec.operators.map((op) => ({ label: OPERATOR_LABELS[op], value: op }))}
                    onChange={(operator: AutomationOperator) => handleUpdateLeaf(child.id, { operator })}
                  />
                </Col>
                <Col span={12}>
                  {child.field === 'accountGroup' && child.operator === 'WILDCARD' ? (
                    <WildcardCascader
                      treeData={accountGroupTree}
                      multiple
                      showPreviewButton
                      value={child.value}
                      onChange={(val) => handleUpdateLeaf(child.id, { value: val })}
                    />
                  ) : spec.options ? (
                    <Select
                      size="small"
                      style={{ width: '100%' }}
                      showSearch
                      mode={child.operator === 'IN' || child.operator === 'NOT_IN' ? 'multiple' : undefined}
                      value={
                        child.operator === 'IN' || child.operator === 'NOT_IN'
                          ? child.value
                            ? child.value.split(',').filter(Boolean)
                            : []
                          : child.value || undefined
                      }
                      options={spec.options}
                      onChange={(val) =>
                        handleUpdateLeaf(child.id, {
                          value: Array.isArray(val) ? val.join(',') : String(val || '')
                        })
                      }
                    />
                  ) : (
                    <Input
                      size="small"
                      placeholder="输入条件值（金额/数值以字符串精确比较）"
                      value={child.value}
                      onChange={(e) => handleUpdateLeaf(child.id, { value: e.target.value })}
                    />
                  )}
                </Col>
                <Col span={2} style={{ textAlign: 'right' }}>
                  <Button size="small" danger type="text" icon={<DeleteOutlined />} onClick={() => handleDeleteNode(child.id)} />
                </Col>
              </Row>
            )
          })}
        </Space>
      </Card>
    )
  }

  const handleAddAction = (type: AutomationActionType) => {
    const id = `act_${Date.now()}_${actions.length}`
    if (type === 'CONFIG') {
      setActions((prev) => [...prev, { id, type: 'CONFIG', targetField: 'TRADE_LICENSE', targetValue: 'DISABLED' }])
    } else if (type === 'BALANCE') {
      setActions((prev) => [
        ...prev,
        { id, type: 'BALANCE', operation: 'CREDIT_IN', amount: '100.00', currency: 'USD', comment: 'Auto bonus' }
      ])
    } else if (type === 'POSITION') {
      setActions((prev) => [...prev, { id, type: 'POSITION', operation: 'CLOSE_ALL', symbolWildcard: '*', comment: 'Auto risk control' }])
    } else {
      setActions((prev) => [
        ...prev,
        {
          id,
          type: 'WEBHOOK',
          method: 'POST',
          url: 'https://hooks.example.com/lex/automation',
          timeoutMs: 5000,
          retryCount: 2,
          headers: [{ key: 'Content-Type', value: 'application/json' }],
          payloadTemplate: '{"event":"{{triggerEvent}}","accountId":"{{accountId}}","balance":"{{balance}}"}'
        }
      ])
    }
  }

  const updateAction = (id: string, next: AutomationAction) => {
    setActions((prev) => prev.map((a) => (a.id === id ? next : a)))
  }

  const handleTestWebhook = async (act: AutomationWebhookAction) => {
    setTestingWebhookId(act.id)
    try {
      const res = await testAutomationWebhook({
        method: act.method,
        url: act.url,
        timeoutMs: act.timeoutMs,
        retryCount: act.retryCount,
        headers: act.headers,
        payloadTemplate: act.payloadTemplate
      })
      if (!res?.success) {
        message.error(extractTradeEngineError(res, 'Webhook 测试失败'))
        return
      }
      const status = res.data?.statusCode
      if (typeof status !== 'number' || !Number.isInteger(status) || status < 200 || status >= 300) {
        message.error(status ? `Webhook 测试失败，HTTP ${status}` : 'Webhook 测试未返回有效的 HTTP 状态码')
        return
      }
      message.success(`Webhook 测试成功，HTTP ${status}`)
    } finally {
      setTestingWebhookId(null)
    }
  }

  const handleSubmit = async () => {
    const values = await form.validateFields()
    const payload: SaveAutomationRulePayload = {
      id: initialRecord?.id,
      name: values.name.trim(),
      enabled: initialRecord?.enabled ?? false,
      phase: 'PHASE_1_ACCOUNT',
      triggerEvent: values.triggerEvent,
      accountGroupWildcard: values.accountGroupWildcard || '*',
      conditionTree,
      actions,
      cooldownSec: Number(values.cooldownSec || 0),
      maxExecutionsPerAccount: values.maxExecutionsPerAccount ? Number(values.maxExecutionsPerAccount) : undefined,
      remark: values.remark?.trim()
    }

    const validation = validateAutomationRule(payload)
    if (!validation.valid) {
      message.error(validation.errors[0])
      return
    }

    setSubmitting(true)
    try {
      const res = await saveAutomationRule(payload)
      if (!res?.success || !res.data?.id || res.data.enabled !== payload.enabled) {
        message.error(res?.success ? '未能确认自动化配置已保存' : extractTradeEngineError(res, '保存自动化配置失败'))
        return
      }
      message.success('自动化配置已保存')
      onSaved()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={initialRecord ? `编辑自动化规则 - ${initialRecord.name}` : '新增自动化规则（账户类）'}
      width={980}
      destroyOnClose
      maskClosable={false}
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={handleSubmit}
      okText="保存配置"
      cancelText="取消"
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="已启用的规则在后续事件中生效。账户状态和交易权限支持 ENABLE 或 DISABLED，其他动作仅可保存草稿。手动测试 Webhook 会发送真实请求。"
      />

      <Form form={form} layout="vertical">
        <Row gutter={16}>
          <Col span={10}>
            <Form.Item name="name" label="规则名称" rules={[{ required: true, message: '请输入规则名称' }]}>
              <Input placeholder="例如 净值达标自动升级VIP组" maxLength={64} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="triggerEvent" label="触发事件（账户类）" rules={[{ required: true }]}>
              <Select options={AUTOMATION_TRIGGER_OPTIONS} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item label="配置标记">
              <Tag>{initialRecord?.enabled ? '已启用' : '停用'}</Tag>
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="accountGroupWildcard" label="监听账户组范围（通配符）" rules={[{ required: true }]}>
              <WildcardCascader
                treeData={accountGroupTree}
                multiple
                showPreviewButton
                previewModalTitle="浏览匹配账户组"
                placeholder="例如 Real/*, !Demo/*"
              />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item name="cooldownSec" label="单账户冷却时间 (秒)" rules={[{ required: true }]}>
              <InputNumber min={0} max={86400 * 30} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item name="maxExecutionsPerAccount" label="单账户最大触发次数（留空=不限）">
              <InputNumber min={1} max={10000} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" plain>
          嵌套条件构建器（AND / OR，最多 {MAX_CONDITION_NESTING_DEPTH} 层）
        </Divider>
        {renderConditionGroup(conditionTree, 1)}

        <Divider orientation="left" plain>
          执行动作编排（配置 / 资金 / 持仓 / Webhook）
        </Divider>

        <Space wrap style={{ marginBottom: 12 }}>
          <Button size="small" icon={<PlusOutlined />} onClick={() => handleAddAction('CONFIG')}>
            + 账户配置变更
          </Button>
          <Button size="small" icon={<PlusOutlined />} onClick={() => handleAddAction('BALANCE')}>
            + 余额/信用金调整
          </Button>
          <Button size="small" icon={<PlusOutlined />} onClick={() => handleAddAction('POSITION')}>
            + 持仓/挂单操作
          </Button>
          <Button size="small" icon={<ApiOutlined />} onClick={() => handleAddAction('WEBHOOK')}>
            + Webhook 回调
          </Button>
        </Space>

        <Space direction="vertical" style={{ width: '100%' }}>
          {actions.map((act, idx) => (
            <Card
              key={act.id}
              size="small"
              title={
                <Space>
                  <Tag color="blue">#{idx + 1}</Tag>
                  <span>
                    {act.type === 'CONFIG'
                      ? '账户配置变更'
                      : act.type === 'BALANCE'
                      ? '资金调整（余额/信用金）'
                      : act.type === 'POSITION'
                      ? '持仓/挂单动作'
                      : 'Webhook 回调'}
                  </span>
                </Space>
              }
              extra={
                <Space size={4}>
                  {act.type === 'WEBHOOK' && (
                    <Button size="small" loading={testingWebhookId === act.id} onClick={() => handleTestWebhook(act)}>
                      测试连通性
                    </Button>
                  )}
                  <Button
                    size="small"
                    danger
                    type="text"
                    icon={<DeleteOutlined />}
                    onClick={() => setActions((prev) => prev.filter((item) => item.id !== act.id))}
                  />
                </Space>
              }
            >
              {act.type === 'CONFIG' && (
                <Row gutter={12}>
                  <Col span={10}>
                    <Select
                      size="small"
                      style={{ width: '100%' }}
                      value={act.targetField}
                      onChange={(targetField) => updateAction(act.id, { ...act, targetField })}
                      options={[
                        { label: '切换账户组 (ACCOUNT_GROUP)', value: 'ACCOUNT_GROUP' },
                        { label: '调整杠杆 (LEVERAGE)', value: 'LEVERAGE' },
                        { label: '修改交易权限 (TRADE_LICENSE)', value: 'TRADE_LICENSE' },
                        { label: '修改账户状态 (STATUS)', value: 'STATUS' },
                        { label: '追加客户标签 (TAG)', value: 'TAG' }
                      ]}
                    />
                  </Col>
                  <Col span={14}>
                    <Input
                      size="small"
                      placeholder="目标值（如 ENABLE 或 DISABLED）"
                      value={act.targetValue}
                      onChange={(e) => updateAction(act.id, { ...act, targetValue: e.target.value })}
                    />
                  </Col>
                </Row>
              )}

              {act.type === 'BALANCE' && (
                <Row gutter={12}>
                  <Col span={6}>
                    <Select
                      size="small"
                      style={{ width: '100%' }}
                      value={act.operation}
                      onChange={(operation) => updateAction(act.id, { ...act, operation })}
                      options={[
                        { label: '余额入账 (DEPOSIT_ADJUST)', value: 'DEPOSIT_ADJUST' },
                        { label: '余额扣除 (WITHDRAW_ADJUST)', value: 'WITHDRAW_ADJUST' },
                        { label: '信用金入账 (CREDIT_IN)', value: 'CREDIT_IN' },
                        { label: '信用金扣除 (CREDIT_OUT)', value: 'CREDIT_OUT' }
                      ]}
                    />
                  </Col>
                  <Col span={5}>
                    <Input
                      size="small"
                      placeholder="金额字符串"
                      value={act.amount}
                      onChange={(e) => updateAction(act.id, { ...act, amount: e.target.value })}
                    />
                  </Col>
                  <Col span={5}>
                    <Select
                      size="small"
                      style={{ width: '100%' }}
                      showSearch
                      value={act.currency}
                      options={ALL_CURRENCIES.map((c) => ({ label: c, value: c }))}
                      onChange={(currency) => updateAction(act.id, { ...act, currency })}
                    />
                  </Col>
                  <Col span={8}>
                    <Input
                      size="small"
                      placeholder="入账/扣款备注"
                      value={act.comment}
                      onChange={(e) => updateAction(act.id, { ...act, comment: e.target.value })}
                    />
                  </Col>
                </Row>
              )}

              {act.type === 'POSITION' && (
                <Row gutter={12}>
                  <Col span={7}>
                    <Select
                      size="small"
                      style={{ width: '100%' }}
                      value={act.operation}
                      onChange={(operation) => updateAction(act.id, { ...act, operation })}
                      options={[
                        { label: '全部市价平仓 (CLOSE_ALL)', value: 'CLOSE_ALL' },
                        { label: '撤销全部挂单 (CANCEL_PENDING)', value: 'CANCEL_PENDING' },
                        { label: '切换对冲簿 (HEDGE_TRANSFER)', value: 'HEDGE_TRANSFER' }
                      ]}
                    />
                  </Col>
                  <Col span={10}>
                    <WildcardCascader
                      treeData={symbolTree}
                      multiple
                      showPreviewButton
                      value={act.symbolWildcard}
                      onChange={(symbolWildcard) => updateAction(act.id, { ...act, symbolWildcard })}
                      placeholder="涉及品种通配符（默认 *）"
                    />
                  </Col>
                  <Col span={7}>
                    <Input
                      size="small"
                      placeholder="操作备注"
                      value={act.comment || ''}
                      onChange={(e) => updateAction(act.id, { ...act, comment: e.target.value })}
                    />
                  </Col>
                </Row>
              )}

              {act.type === 'WEBHOOK' && (
                <Space direction="vertical" style={{ width: '100%' }} size={8}>
                  <Row gutter={8}>
                    <Col span={4}>
                      <Select
                        size="small"
                        style={{ width: '100%' }}
                        value={act.method}
                        onChange={(method) => updateAction(act.id, { ...act, method })}
                        options={[
                          { label: 'POST', value: 'POST' },
                          { label: 'PUT', value: 'PUT' }
                        ]}
                      />
                    </Col>
                    <Col span={12}>
                      <Input
                        size="small"
                        placeholder="https://hooks.example.com/callback"
                        value={act.url}
                        onChange={(e) => updateAction(act.id, { ...act, url: e.target.value })}
                      />
                    </Col>
                    <Col span={4}>
                      <InputNumber
                        size="small"
                        min={500}
                        max={30000}
                        addonAfter="ms"
                        style={{ width: '100%' }}
                        value={act.timeoutMs}
                        onChange={(v) => updateAction(act.id, { ...act, timeoutMs: Number(v || 5000) })}
                      />
                    </Col>
                    <Col span={4}>
                      <InputNumber
                        size="small"
                        min={0}
                        max={5}
                        addonBefore="重试"
                        style={{ width: '100%' }}
                        value={act.retryCount}
                        onChange={(v) => updateAction(act.id, { ...act, retryCount: Number(v || 0) })}
                      />
                    </Col>
                  </Row>
                  <Input.TextArea
                    rows={2}
                    placeholder="JSON Payload 模板（支持 {{accountId}} / {{balance}} / {{triggerEvent}}）"
                    value={act.payloadTemplate}
                    onChange={(e) => updateAction(act.id, { ...act, payloadTemplate: e.target.value })}
                  />
                </Space>
              )}
            </Card>
          ))}
        </Space>

        <Form.Item name="remark" label="备注说明" style={{ marginTop: 12 }}>
          <Input.TextArea rows={2} maxLength={256} />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export default AutomationRuleModal
