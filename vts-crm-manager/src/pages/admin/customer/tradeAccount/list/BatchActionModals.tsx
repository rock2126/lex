import { ReloadOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  message as antdMessage,
  Modal,
  Radio,
  Select,
  Space,
  Switch,
  Tag,
  Typography
} from 'antd'
import { useEffect, useMemo, useState } from 'react'

import { batchRechargeAccounts, batchRemoveAccounts, batchUpdateAccounts } from '@/services/api/tradeCore/account'
import { message } from '@/utils/message'

import {
  BALANCE_ADJUSTMENT_TYPES,
  type BalanceAdjustmentType,
  DEFAULT_BALANCE_REMARKS,
  generateConfirmCode,
  REAL_CLOSE_REASONS,
  type RealCloseReasonCode,
  roundPreDepositAmount,
  validateBalanceAdjustment,
  validateBatchAccountAction,
  validateTransferGroup,
  verifyConfirmCode
} from '../../parityUtils'

const LEVERAGE_OPTIONS = [1, 10, 20, 50, 100, 200, 300, 400, 500, 1000, 2000, 5000].map((v) => ({
  label: `1:${v}`,
  value: v
}))

type BatchEditModalProps = {
  open: boolean
  accounts: Account.AccountPageListItem[]
  groups: AccountGroup.AccountGroupPageListItem[]
  onClose: () => void
  onDone: () => void
}

type BatchEditFormValues = {
  accountGroupId?: string
  leverage?: number
  maxPositions?: number
  maxOrders?: number
  isTrade?: boolean
  remark?: string
}

export function BatchEditModal({ open, accounts, groups, onClose, onDone }: BatchEditModalProps) {
  const [form] = Form.useForm<BatchEditFormValues>()
  const [changedKeys, setChangedKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  const initialValues = useMemo<BatchEditFormValues>(() => {
    const first = accounts[0]
    if (!first) return {}
    return {
      accountGroupId: first.accountGroupId,
      leverage: first.leverage,
      maxPositions: first.maxPositions,
      maxOrders: first.maxOrders,
      isTrade: first.isTrade,
      remark: first.remark
    }
  }, [accounts])

  useEffect(() => {
    if (open) {
      form.setFieldsValue(initialValues)
      setChangedKeys(new Set())
    }
  }, [open, initialValues, form])

  const labelStyle = (field: string): React.CSSProperties => (changedKeys.has(field) ? { color: '#cf1322', fontWeight: 600 } : {})

  const handleSubmit = async () => {
    const values = await form.validateFields()
    if (changedKeys.size === 0) {
      message.info('未修改任何字段')
      return
    }

    const patch: Omit<Account.UpdateAccount, 'id'> = {}
    if (changedKeys.has('accountGroupId') && values.accountGroupId) patch.accountGroupId = values.accountGroupId
    if (changedKeys.has('leverage') && values.leverage !== undefined) patch.leverage = values.leverage
    if (changedKeys.has('maxPositions') && values.maxPositions !== undefined) patch.maxPositions = values.maxPositions
    if (changedKeys.has('maxOrders') && values.maxOrders !== undefined) patch.maxOrders = values.maxOrders
    if (changedKeys.has('isTrade') && values.isTrade !== undefined) patch.isTrade = values.isTrade
    if (changedKeys.has('remark')) patch.remark = values.remark || ''

    const execute = async () => {
      setSaving(true)
      try {
        const res = await batchUpdateAccounts(
          accounts.map((a) => a.id),
          patch
        )
        if (res.failed.length === 0) {
          message.info(`批量修改成功：${res.succeeded.length} / ${accounts.length}`)
          onDone()
          onClose()
        } else {
          antdMessage.error(`部分失败：成功 ${res.succeeded.length}，失败 ${res.failed.length}（${res.failed[0]?.reason}）`)
          if (res.succeeded.length > 0) onDone()
        }
      } finally {
        setSaving(false)
      }
    }

    if (patch.accountGroupId) {
      const target = groups.find((g) => String(g.id) === String(patch.accountGroupId))
      if (target) {
        const check = validateTransferGroup(
          accounts,
          {
            id: String(target.id),
            groupName: target.groupName,
            currencyUnit: target.currencyUnit,
            isSimulate: target.isSimulate,
            orderMode: target.orderMode
          },
          [],
          false
        )
        if (!check.allowed) {
          antdMessage.error(check.hardBlockReason || '无法转组')
          return
        }
        if (check.warnings.length > 0) {
          Modal.confirm({
            title: '转组风险确认',
            content: (
              <ul style={{ paddingLeft: 18, margin: 0 }}>
                {check.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ),
            onOk: execute
          })
          return
        }
      }
    }

    await execute()
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      confirmLoading={saving}
      title={`批量修改交易账户（已选 ${accounts.length} 个）`}
      width={600}
      destroyOnClose
    >
      <Alert
        type="info"
        showIcon
        className="mb-4"
        message="批量修改仅应用已更改字段（已改字段以红色标识）；订单、交易、安全及状态修改不可在此同时操作。"
      />
      <Form<BatchEditFormValues>
        form={form}
        layout="vertical"
        onValuesChange={(changed) => {
          setChangedKeys((prev) => {
            const next = new Set(prev)
            Object.keys(changed).forEach((k) => next.add(k))
            return next
          })
        }}
      >
        <Form.Item name="accountGroupId" label={<span style={labelStyle('accountGroupId')}>账户组（转组将校验币种一致性）</span>}>
          <Select
            showSearch
            optionFilterProp="label"
            options={groups.map((g) => ({
              value: String(g.id),
              label: `${g.groupName} · ${g.isSimulate ? 'Demo' : 'Real'} · ${g.currencyUnit || 'USD'}`
            }))}
          />
        </Form.Item>
        <Form.Item name="leverage" label={<span style={labelStyle('leverage')}>杠杆</span>}>
          <Select allowClear options={LEVERAGE_OPTIONS} placeholder="保持不变" />
        </Form.Item>
        <Space style={{ width: '100%' }} size={16}>
          <Form.Item name="maxPositions" label={<span style={labelStyle('maxPositions')}>最大持仓数量</span>}>
            <InputNumber min={0} max={100000} placeholder="默认" />
          </Form.Item>
          <Form.Item name="maxOrders" label={<span style={labelStyle('maxOrders')}>最大挂单数量</span>}>
            <InputNumber min={0} max={100000} placeholder="默认" />
          </Form.Item>
          <Form.Item name="isTrade" valuePropName="checked" label={<span style={labelStyle('isTrade')}>启用交易</span>}>
            <Switch />
          </Form.Item>
        </Space>
        <Form.Item name="remark" label={<span style={labelStyle('remark')}>备注</span>}>
          <Input.TextArea rows={2} maxLength={256} />
        </Form.Item>
      </Form>
    </Modal>
  )
}

type BatchBalanceModalProps = {
  open: boolean
  accounts: Account.AccountPageListItem[]
  onClose: () => void
  onDone: () => void
}

type BatchBalanceFormValues = {
  adjustmentType: BalanceAdjustmentType
  amount: string
  remark: string
  skipMarginCheck: boolean
}

export function BatchBalanceModal({ open, accounts, onClose, onDone }: BatchBalanceModalProps) {
  const [form] = Form.useForm<BatchBalanceFormValues>()
  const [confirmCode, setConfirmCode] = useState('')
  const [typedCode, setTypedCode] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      form.setFieldsValue({ adjustmentType: 'DEPOSIT', amount: '', remark: 'Deposit', skipMarginCheck: false })
      setConfirmCode(generateConfirmCode(8))
      setTypedCode('')
    }
  }, [open, form])

  const selectedType = Form.useWatch('adjustmentType', form) || 'DEPOSIT'
  const rawAmount = Form.useWatch('amount', form) || ''
  const previewRounded = useMemo(() => {
    if (!rawAmount || !/^-?\d{1,16}(?:\.\d{1,8})?$/.test(rawAmount.trim())) return '—'
    const scale = accounts[0]?.currencyDecimal ?? 2
    return roundPreDepositAmount(rawAmount, scale)
  }, [rawAmount, accounts])

  const handleSubmit = async () => {
    const values = await form.validateFields()
    if (!verifyConfirmCode(typedCode, confirmCode)) {
      antdMessage.error('确认码不正确（区分大小写）')
      return
    }

    const payloads: Account.RechargeParams[] = []
    for (const acc of accounts) {
      const check = validateBalanceAdjustment({
        type: values.adjustmentType,
        amount: values.amount,
        balance: String(acc.money ?? '0'),
        freeMargin: String(acc.freeMargin ?? acc.money ?? '0'),
        credit: String(acc.credit ?? '0'),
        scale: acc.currencyDecimal ?? 2,
        skipMarginCheck: values.skipMarginCheck
      })
      if (!check.valid || !check.signedAmount) {
        antdMessage.error(`账户 #${acc.id}: ${check.message || '参数无效'}`)
        return
      }
      const meta = BALANCE_ADJUSTMENT_TYPES.find((m) => m.code === values.adjustmentType)
      payloads.push({
        accountId: acc.id,
        money: check.signedAmount,
        type: meta?.backendType || 'DEPOSIT',
        adjustmentType: values.adjustmentType,
        remark: values.remark.trim(),
        skipMarginCheck: values.skipMarginCheck
      })
    }

    setSaving(true)
    try {
      const res = await batchRechargeAccounts(payloads)
      if (res.failed.length === 0) {
        message.info(`批量余额调整成功：${res.succeeded.length} / ${payloads.length}`)
        onDone()
        onClose()
      } else {
        antdMessage.error(`部分失败：成功 ${res.succeeded.length}，失败 ${res.failed.length}（${res.failed[0]?.reason}）`)
        if (res.succeeded.length > 0) onDone()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      confirmLoading={saving}
      title={`批量余额调整（已选 ${accounts.length} 个账户）`}
      width={560}
      destroyOnClose
    >
      <Form<BatchBalanceFormValues> form={form} layout="vertical">
        <Form.Item name="adjustmentType" label="调整类型（11 类）" rules={[{ required: true }]}>
          <Select
            options={BALANCE_ADJUSTMENT_TYPES.map((item) => ({ label: item.labelZh, value: item.code }))}
            onChange={(val: BalanceAdjustmentType) => {
              const meta = BALANCE_ADJUSTMENT_TYPES.find((m) => m.code === val)
              if (meta) form.setFieldValue('remark', meta.defaultRemark)
            }}
          />
        </Form.Item>
        <Form.Item
          name="amount"
          label="调整金额"
          extra={`预存入金额（按账户组小数位四舍五入）：${previewRounded}`}
          rules={[{ required: true, message: '请输入调整金额' }]}
        >
          <Input
            placeholder={BALANCE_ADJUSTMENT_TYPES.find((m) => m.code === selectedType)?.nonNegativeOnly ? '仅允许正数' : '允许正负数'}
          />
        </Form.Item>
        <Form.Item name="remark" label="备注" rules={[{ required: true, whitespace: true }]}>
          <Select
            mode="tags"
            maxCount={1}
            options={DEFAULT_BALANCE_REMARKS.map((r) => ({ label: r, value: r }))}
            onChange={(vals: string[]) => form.setFieldValue('remark', vals[vals.length - 1] || '')}
          />
        </Form.Item>
        <Form.Item name="skipMarginCheck" valuePropName="checked">
          <Checkbox>在不检查保证金和账户当前余额的情况下执行余额调整操作</Checkbox>
        </Form.Item>
        <Alert
          type="warning"
          showIcon
          message={
            <Space>
              <span>请输入下方 8 位区分大小写确认码：</span>
              <Tag color="red" style={{ fontSize: 15, letterSpacing: 2, fontFamily: 'monospace' }}>
                {confirmCode}
              </Tag>
              <Button size="small" icon={<ReloadOutlined />} onClick={() => setConfirmCode(generateConfirmCode(8))} />
            </Space>
          }
          description={
            <Input
              className="mt-2"
              placeholder="输入 8 位确认码（区分大小写）"
              value={typedCode}
              onChange={(e) => setTypedCode(e.target.value)}
            />
          }
        />
      </Form>
    </Modal>
  )
}

type BatchCloseModalProps = {
  open: boolean
  accounts: Account.AccountPageListItem[]
  onClose: () => void
  onDone: () => void
}

export function BatchCloseModal({ open, accounts, onClose, onDone }: BatchCloseModalProps) {
  const [reason, setReason] = useState<RealCloseReasonCode | ''>('')
  const [customReason, setCustomReason] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setReason('')
      setCustomReason('')
    }
  }, [open])

  const preview = useMemo(
    () => validateBatchAccountAction(accounts, 'CLOSE', { closeReason: reason || 'NOT_TRADING', customReason }),
    [accounts, reason, customReason]
  )

  const handleConfirm = async () => {
    const check = validateBatchAccountAction(accounts, 'CLOSE', { closeReason: reason, customReason })
    if (!check.allowed) {
      antdMessage.error(check.error || '无法批量注销')
      return
    }
    const doClose = async () => {
      setSaving(true)
      try {
        const res = await batchRemoveAccounts(check.actionableIds)
        if (res.failed.length === 0) {
          message.info(`批量注销成功：${res.succeeded.length} / ${check.actionableIds.length}`)
          onDone()
          onClose()
        } else {
          antdMessage.error(`部分失败：成功 ${res.succeeded.length}，失败 ${res.failed.length}（${res.failed[0]?.reason}）`)
          if (res.succeeded.length > 0) onDone()
        }
      } finally {
        setSaving(false)
      }
    }

    if (check.nonZeroBalanceIds.length > 0) {
      Modal.confirm({
        title: '账户余额不为 0，确认清零并注销？',
        content: `以下账户余额非零（${check.nonZeroBalanceIds.join(', ')}），注销将清零余额并记录 Close Account 备注。`,
        onOk: doClose
      })
      return
    }
    await doClose()
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={handleConfirm}
      confirmLoading={saving}
      title={`批量注销交易账户（已选 ${accounts.length} 个）`}
      destroyOnClose
    >
      <Typography.Paragraph>
        账户类型：<Tag color="blue">{preview.accountType || '混合'}</Tag> 可执行：{preview.actionableIds.length} 个，已跳过终态：
        {preview.skippedIds.length} 个
      </Typography.Paragraph>
      {preview.requiresReason && (
        <Space direction="vertical" style={{ width: '100%' }}>
          <Typography.Text strong>请选择 Real 账户注销原因（必选）：</Typography.Text>
          <Radio.Group
            value={reason}
            onChange={(e) => setReason(e.target.value as RealCloseReasonCode)}
            options={REAL_CLOSE_REASONS.map((r) => ({ label: r.label, value: r.value }))}
          />
          {reason === 'OTHER' && (
            <Input.TextArea
              rows={2}
              maxLength={100}
              showCount
              placeholder="可选填写具体原因（最多 100 字）"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
            />
          )}
        </Space>
      )}
    </Modal>
  )
}
