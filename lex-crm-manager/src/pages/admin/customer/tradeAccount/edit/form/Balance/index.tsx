import { ReloadOutlined } from '@ant-design/icons'
import { ActionType } from '@ant-design/pro-components'
import { FormattedMessage, useAccess, useIntl, useParams } from '@umijs/max'
import { Alert, Button, Checkbox, Form, Input, message as antdMessage, Modal, Select, Space, Tag, Typography } from 'antd'
import { useMemo, useRef, useState } from 'react'

import StatisticCard from '@/components/Trade/comp/StatisticCard'
import {
  BALANCE_ADJUSTMENT_TYPES,
  type BalanceAdjustmentType,
  calculateWithdrawalCap,
  DEFAULT_BALANCE_REMARKS,
  generateConfirmCode,
  roundPreDepositAmount,
  safeBig,
  validateBalanceAdjustment,
  verifyConfirmCode
} from '@/pages/admin/customer/parityUtils'
import { rechargeAccount } from '@/services/api/tradeCore/account'
import { message } from '@/utils/message'

import { useAccountLabels } from '../../../labels'
import Table from './comp/Table'

const CUSTOM_REMARKS_KEY = 'vts.crm.account.balance.customRemarks.v1'

function loadCustomRemarks(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(CUSTOM_REMARKS_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 12) : []
  } catch {
    return []
  }
}

function persistCustomRemark(remark: string): string[] {
  const trimmed = remark.trim()
  if (!trimmed || (DEFAULT_BALANCE_REMARKS as readonly string[]).includes(trimmed)) {
    return loadCustomRemarks()
  }
  const next = [trimmed, ...loadCustomRemarks().filter((r) => r !== trimmed)].slice(0, 12)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_REMARKS_KEY, JSON.stringify(next))
    } catch {
      // ignore storage errors
    }
  }
  return next
}

type Props = {
  initialValues: Account.AccountPageListItem
  reload: (params: API.IdParam) => void
  active: boolean
}

type Values = {
  adjustmentType: BalanceAdjustmentType
  amount: string
  remark: string
  skipMarginCheck: boolean
}

export default function Balance({ initialValues: account, reload, active }: Props) {
  const intl = useIntl()
  const text = useAccountLabels()
  const [form] = Form.useForm<Values>()
  const [saving, setSaving] = useState(false)
  const [customRemarks, setCustomRemarks] = useState<string[]>(() => loadCustomRemarks())
  const [pendingSubmission, setPendingSubmission] = useState<{
    values: Values
    signedAmount: string
    backendType: 'DEPOSIT' | 'WITHDRAWAL'
    confirmCode: string
  } | null>(null)
  const [typedCode, setTypedCode] = useState('')
  const tableRef = useRef<ActionType>()
  const { id } = useParams()
  const canEdit = useAccess().canAction('customer:account:edit')
  const scale = account.currencyDecimal ?? 2

  const selectedType = Form.useWatch('adjustmentType', form) || 'DEPOSIT'
  const rawAmount = Form.useWatch('amount', form) || ''
  const skipMarginCheck = Form.useWatch('skipMarginCheck', form) || false

  const freeMarginStr = useMemo(() => {
    if (account.freeMargin !== undefined && account.freeMargin !== null) {
      return safeBig(account.freeMargin).toFixed(scale)
    }
    const equity =
      account.equity !== undefined && account.equity !== null
        ? safeBig(account.equity)
        : safeBig(account.money).plus(safeBig(account.totalProfitLoss))
    const used = safeBig(account.margin).plus(safeBig(account.isolatedMargin))
    return equity.minus(used).toFixed(scale)
  }, [account, scale])

  const maxWithdrawable = useMemo(
    () => calculateWithdrawalCap(String(account.money ?? '0'), freeMarginStr, scale),
    [account.money, freeMarginStr, scale]
  )

  const preDepositPreview = useMemo(() => {
    if (!rawAmount || !/^-?\d{1,16}(?:\.\d{1,8})?$/.test(rawAmount.trim())) return null
    return roundPreDepositAmount(rawAmount, scale)
  }, [rawAmount, scale])

  const remarkOptions = useMemo(
    () => [...customRemarks, ...DEFAULT_BALANCE_REMARKS].map((item) => ({ label: item, value: item })),
    [customRemarks]
  )

  if (!active || !id || id !== account.id) return null

  const submit = (values: Values) => {
    if (saving || !canEdit || account.status !== 'ENABLE') return
    const check = validateBalanceAdjustment({
      type: values.adjustmentType,
      amount: values.amount,
      balance: String(account.money ?? '0'),
      freeMargin: freeMarginStr,
      credit: String(account.credit ?? '0'),
      scale,
      skipMarginCheck: values.skipMarginCheck
    })
    if (!check.valid || !check.signedAmount) {
      antdMessage.error(check.message || text('invalid'))
      return
    }
    const meta = BALANCE_ADJUSTMENT_TYPES.find((item) => item.code === values.adjustmentType)
    const backendType: 'DEPOSIT' | 'WITHDRAWAL' =
      meta?.defaultDirection === 'SIGNED' ? (safeBig(check.signedAmount).lt(0) ? 'WITHDRAWAL' : 'DEPOSIT') : meta?.backendType || 'DEPOSIT'

    setTypedCode('')
    setPendingSubmission({
      values,
      signedAmount: check.signedAmount,
      backendType,
      confirmCode: generateConfirmCode(8)
    })
  }

  const executeConfirmedAdjustment = async () => {
    if (!pendingSubmission) return
    if (!verifyConfirmCode(typedCode, pendingSubmission.confirmCode)) {
      antdMessage.error('8 位确认码不匹配（区分大小写）')
      return
    }
    setSaving(true)
    try {
      const remarkText = pendingSubmission.values.remark.trim()
      const result = await rechargeAccount({
        type: pendingSubmission.backendType,
        adjustmentType: pendingSubmission.values.adjustmentType,
        remark: remarkText,
        accountId: id,
        money: pendingSubmission.signedAmount,
        skipMarginCheck: pendingSubmission.values.skipMarginCheck
      })
      if (result?.success) {
        setCustomRemarks(persistCustomRemark(remarkText))
        message.info(intl.formatMessage({ id: 'common.opSuccess' }))
        setPendingSubmission(null)
        form.resetFields(['amount'])
        tableRef.current?.reload?.()
        reload({ id })
      } else {
        antdMessage.error(result?.msg || intl.formatMessage({ id: 'common.opFailed' }))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="py-5">
        {account.currencyUnit === 'USD' ? (
          <StatisticCard initialValues={account} />
        ) : (
          <div>
            <FormattedMessage id="mt.yue" /> {account.money} {account.currencyUnit}
          </div>
        )}
      </div>

      {canEdit && account.status === 'ENABLE' ? (
        <Form<Values>
          form={form}
          layout="vertical"
          onFinish={submit}
          initialValues={{ adjustmentType: 'DEPOSIT', remark: 'Deposit', skipMarginCheck: false }}
          disabled={saving}
        >
          <div className="grid grid-cols-4 gap-4">
            <Form.Item name="adjustmentType" label={<FormattedMessage id="common.op" />} rules={[{ required: true }]}>
              <Select
                options={BALANCE_ADJUSTMENT_TYPES.map((item) => ({
                  label: item.labelZh,
                  value: item.code
                }))}
                onChange={(val: BalanceAdjustmentType) => {
                  const meta = BALANCE_ADJUSTMENT_TYPES.find((item) => item.code === val)
                  if (meta) form.setFieldValue('remark', meta.defaultRemark)
                }}
              />
            </Form.Item>

            <Form.Item
              name="amount"
              label={<FormattedMessage id="mt.jine" />}
              extra={
                <Space size={8} wrap>
                  {preDepositPreview && (
                    <span>
                      预存入：{preDepositPreview} {account.currencyUnit}
                    </span>
                  )}
                  {selectedType === 'WITHDRAWAL' && (
                    <span>
                      最大可取（min(余额, 可用)）：<strong>{maxWithdrawable}</strong>
                    </span>
                  )}
                </Space>
              }
              rules={[
                { required: true, message: text('invalid') },
                {
                  validator: async (_, value: string) => {
                    const check = validateBalanceAdjustment({
                      type: selectedType,
                      amount: value || '',
                      balance: String(account.money ?? '0'),
                      freeMargin: freeMarginStr,
                      credit: String(account.credit ?? '0'),
                      scale,
                      skipMarginCheck
                    })
                    if (!check.valid) throw new Error(check.message || text('invalid'))
                  }
                }
              ]}
            >
              <Input inputMode="decimal" suffix={account.currencyUnit} />
            </Form.Item>

            <Form.Item name="remark" label={<FormattedMessage id="mt.beizhu" />} rules={[{ required: true, whitespace: true }]}>
              <Select
                mode="tags"
                maxCount={1}
                options={remarkOptions}
                onChange={(vals: string[]) => form.setFieldValue('remark', vals[vals.length - 1] || '')}
              />
            </Form.Item>

            <Form.Item label=" ">
              <Button type="primary" htmlType="submit" loading={saving}>
                <FormattedMessage id="mt.biangeng" />
              </Button>
            </Form.Item>
          </div>

          <Form.Item name="skipMarginCheck" valuePropName="checked" className="mb-4">
            <Checkbox>在不检查保证金和账户当前余额的情况下执行余额调整操作</Checkbox>
          </Form.Item>
        </Form>
      ) : (
        <p>{text('readonly')}</p>
      )}

      <Table ref={tableRef} scale={scale} />

      <Modal
        open={Boolean(pendingSubmission)}
        title={text('adjust')}
        onCancel={() => setPendingSubmission(null)}
        onOk={executeConfirmedAdjustment}
        confirmLoading={saving}
        destroyOnClose
      >
        {pendingSubmission && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <Typography.Paragraph style={{ marginBottom: 0 }}>
              账户 <strong>#{id}</strong> · 类型 <Tag color="blue">{pendingSubmission.values.adjustmentType}</Tag> · 金额{' '}
              <strong>
                {pendingSubmission.signedAmount} {account.currencyUnit}
              </strong>{' '}
              · 备注：{pendingSubmission.values.remark}
            </Typography.Paragraph>
            <Alert
              type="warning"
              showIcon
              message={
                <Space>
                  <span>请输入以下 8 位区分大小写确认码：</span>
                  <Tag color="red" style={{ fontSize: 15, letterSpacing: 2, fontFamily: 'monospace' }}>
                    {pendingSubmission.confirmCode}
                  </Tag>
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    onClick={() => setPendingSubmission((prev) => (prev ? { ...prev, confirmCode: generateConfirmCode(8) } : null))}
                  />
                </Space>
              }
              description={
                <Input
                  className="mt-2"
                  placeholder="区分大小写输入 8 位确认码"
                  value={typedCode}
                  onChange={(e) => setTypedCode(e.target.value)}
                />
              }
            />
          </Space>
        )}
      </Modal>
    </>
  )
}
