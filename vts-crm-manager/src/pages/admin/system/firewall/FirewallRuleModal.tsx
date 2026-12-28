import { SafetyCertificateOutlined } from '@ant-design/icons'
import { Alert, Form, Input, Modal, Radio, Space, Switch, Typography } from 'antd'
import React, { useEffect, useMemo } from 'react'

import {
  FIREWALL_ACTION_META,
  FIREWALL_REMARK_MAX_LENGTH,
  FIREWALL_SCOPE_META,
  type FirewallAction,
  type FirewallRulePayload,
  type FirewallRuleRecord,
  type FirewallScope,
  simulateRuleCandidateLockout,
  validateFirewallIpExpression
} from './model'

const { Text } = Typography

export interface FirewallRuleModalProps {
  open: boolean
  editingRule: FirewallRuleRecord | null
  existingRules: readonly FirewallRuleRecord[]
  currentIp?: string
  submitting: boolean
  onCancel: () => void
  onSubmit: (payload: FirewallRulePayload, editingId?: string) => Promise<void>
}

interface FirewallFormValues {
  action: FirewallAction
  scope: FirewallScope
  ipExpression: string
  remark?: string
  enabled: boolean
}

export const FirewallRuleModal: React.FC<FirewallRuleModalProps> = ({
  open,
  editingRule,
  existingRules,
  currentIp,
  submitting,
  onCancel,
  onSubmit
}) => {
  const [form] = Form.useForm<FirewallFormValues>()

  const watchedAction = Form.useWatch('action', form) ?? 'DENY'
  const watchedScope = Form.useWatch('scope', form) ?? 'ADMIN'
  const watchedIp = Form.useWatch('ipExpression', form) ?? ''
  const watchedEnabled = Form.useWatch('enabled', form) ?? true

  useEffect(() => {
    if (!open) return
    if (editingRule) {
      form.setFieldsValue({
        action: editingRule.action,
        scope: editingRule.scope,
        ipExpression: editingRule.ipExpression,
        remark: editingRule.remark ?? '',
        enabled: editingRule.enabled
      })
    } else {
      form.setFieldsValue({
        action: 'DENY',
        scope: 'ADMIN',
        ipExpression: '',
        remark: '',
        enabled: true
      })
    }
  }, [open, editingRule, form])

  const ipValidation = useMemo(() => {
    if (!watchedIp.trim()) return null
    return validateFirewallIpExpression(watchedIp)
  }, [watchedIp])

  const lockoutCheck = useMemo(() => {
    if (!currentIp || !ipValidation?.valid) {
      return { lockedOut: false }
    }
    return simulateRuleCandidateLockout(currentIp, existingRules, {
      id: editingRule?.id,
      action: watchedAction,
      scope: watchedScope,
      ipExpression: watchedIp,
      enabled: watchedEnabled
    })
  }, [currentIp, ipValidation, existingRules, editingRule?.id, watchedAction, watchedScope, watchedIp, watchedEnabled])

  const handleOk = async () => {
    const values = await form.validateFields()
    const check = validateFirewallIpExpression(values.ipExpression)
    if (!check.valid) {
      return
    }
    if (lockoutCheck.lockedOut) {
      return
    }
    await onSubmit(
      {
        action: values.action,
        scope: values.scope,
        ipExpression: check.normalized || values.ipExpression.trim(),
        remark: values.remark?.trim() || '',
        enabled: values.enabled
      },
      editingRule?.id
    )
  }

  return (
    <Modal
      open={open}
      title={
        <Space>
          <SafetyCertificateOutlined />
          <span>{editingRule ? '编辑防火墙规则' : '新增防火墙'}</span>
        </Space>
      }
      width={620}
      confirmLoading={submitting}
      okText={editingRule ? '保存变更（待应用）' : '新增规则（待应用）'}
      cancelText="取消"
      okButtonProps={{ disabled: lockoutCheck.lockedOut }}
      onCancel={onCancel}
      onOk={handleOk}
      destroyOnClose
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {currentIp ? (
          <Alert
            type="info"
            showIcon
            message={
              <span>
                当前访问 IP：<Text code>{currentIp}</Text>（系统已开启防误封保护，避免将自己锁出管理端）
              </span>
            }
          />
        ) : null}

        {lockoutCheck.lockedOut ? <Alert type="error" showIcon message="触发自身 IP 防锁死保护" description={lockoutCheck.reason} /> : null}

        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item
            label="规则动作"
            name="action"
            rules={[{ required: true, message: '请选择规则动作' }]}
            extra={FIREWALL_ACTION_META[watchedAction]?.description}
          >
            <Radio.Group optionType="button" buttonStyle="solid">
              <Radio.Button value="ALWAYS_ALLOW">{FIREWALL_ACTION_META.ALWAYS_ALLOW.label}</Radio.Button>
              <Radio.Button value="ALLOW">{FIREWALL_ACTION_META.ALLOW.label}</Radio.Button>
              <Radio.Button value="DENY">{FIREWALL_ACTION_META.DENY.label}</Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Form.Item label="生效范围" name="scope" rules={[{ required: true, message: '请选择生效范围' }]}>
            <Radio.Group optionType="button">
              <Radio.Button value="CLIENT">{FIREWALL_SCOPE_META.CLIENT.label}</Radio.Button>
              <Radio.Button value="ADMIN">{FIREWALL_SCOPE_META.ADMIN.label}</Radio.Button>
              <Radio.Button value="ALL">{FIREWALL_SCOPE_META.ALL.label}</Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Form.Item
            label="IP 地址 / 网段 / 末段范围"
            name="ipExpression"
            rules={[
              { required: true, message: '请输入 IP 地址或网段' },
              {
                validator: async (_, value: string) => {
                  const result = validateFirewallIpExpression(value || '')
                  if (!result.valid) {
                    throw new Error(result.message || 'IP 格式无效')
                  }
                }
              }
            ]}
            extra="支持单个 IPv4（192.168.1.10）、CIDR 网段（192.168.1.0/24）或末段范围（192.168.1.10-50）"
          >
            <Input placeholder="例如 192.168.1.0/24 或 203.0.113.10-50" allowClear />
          </Form.Item>

          <Form.Item
            label="备注"
            name="remark"
            rules={[{ max: FIREWALL_REMARK_MAX_LENGTH, message: `备注最多 ${FIREWALL_REMARK_MAX_LENGTH} 字` }]}
          >
            <Input.TextArea rows={3} maxLength={FIREWALL_REMARK_MAX_LENGTH} showCount placeholder="可选，记录规则用途或工单号" />
          </Form.Item>

          <Form.Item label="启用状态" name="enabled" valuePropName="checked">
            <Switch checkedChildren="启用" unCheckedChildren="停用" />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  )
}

export default FirewallRuleModal
