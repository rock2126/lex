import { Alert, Form, Input, InputNumber, message, Modal, Radio, Select, Switch, Tag } from 'antd'
import { useEffect, useMemo, useState } from 'react'

import { getEnum } from '@/constants/enum'
import {
  ACCOUNT_GROUP_BATCH_DISABLED_FIELDS,
  AccountGroupRootType,
  ExpiryBasis,
  validateAccountGroupExpiry,
  validateMarginCallAndStopOut
} from '@/pages/admin/accountGroup/rules'
import { extractBatchEditDiff } from '@/pages/admin/symbol/rules'
import { batchUpdateAccountGroups } from '@/services/api/tradeCore/accountGroup'

type BatchGroupFields = {
  groupCode?: string
  groupName?: string
  currencyUnit?: string
  enableConnect?: boolean
  enableTrade?: boolean
  orderMode?: API.OrderMode
  addAdvanceCharge?: number
  compelCloseRatio?: number
  enableQphbcfjy?: boolean
  deductCreditOnNegBalance?: boolean
  enableFloatingLeverage?: boolean
  feeMode?: 'SWAP' | 'HOLDING' | 'NONE'
  autoConsiderHoliday?: boolean
  expiryDays?: number
  expiryBasis?: ExpiryBasis
  defaultLeverage?: number
  remark?: string
}

type BatchEditModalProps = {
  open: boolean
  selectedRows: readonly AccountGroup.AccountGroupPageListItem[]
  onClose: () => void
  onSuccess: () => void
}

function buildBaseline(first: AccountGroup.AccountGroupPageListItem | undefined): BatchGroupFields {
  return {
    groupCode: first?.groupCode || '',
    groupName: first?.groupName || '',
    currencyUnit: first?.currencyUnit || 'USD',
    enableConnect: first?.enableConnect ?? true,
    enableTrade: first?.enableTrade ?? true,
    orderMode: first?.orderMode || 'LOCKED_POSITION',
    addAdvanceCharge: Number(first?.addAdvanceCharge ?? 50),
    compelCloseRatio: Number(first?.compelCloseRatio ?? 30),
    enableQphbcfjy: first?.enableQphbcfjy ?? true,
    deductCreditOnNegBalance: first?.deductCreditOnNegBalance ?? false,
    enableFloatingLeverage: first?.enableFloatingLeverage ?? false,
    feeMode: first?.feeMode || 'SWAP',
    autoConsiderHoliday: first?.autoConsiderHoliday ?? true,
    expiryDays: first?.expiryDays ?? 0,
    expiryBasis: first?.expiryBasis || 'LAST_ACCESS',
    defaultLeverage: first?.defaultLeverage ?? 500,
    remark: first?.remark || ''
  }
}

export default function BatchEditModal({ open, selectedRows, onClose, onSuccess }: BatchEditModalProps) {
  const [form] = Form.useForm<BatchGroupFields>()
  const [submitting, setSubmitting] = useState(false)
  const [currentValues, setCurrentValues] = useState<BatchGroupFields>({})

  const firstItem = selectedRows[0]
  const baseline = useMemo(() => buildBaseline(firstItem), [firstItem])

  useEffect(() => {
    if (open && firstItem) {
      form.setFieldsValue(baseline)
      setCurrentValues(baseline)
    }
  }, [open, firstItem, baseline, form])

  const diffResult = useMemo(
    () =>
      extractBatchEditDiff(
        baseline as Record<string, unknown>,
        currentValues as Record<string, unknown>,
        ACCOUNT_GROUP_BATCH_DISABLED_FIELDS
      ),
    [baseline, currentValues]
  )

  const changedSet = useMemo(() => new Set(diffResult.changedKeys), [diffResult.changedKeys])

  const renderLabel = (field: keyof BatchGroupFields, label: string) => {
    const isChanged = changedSet.has(field)
    return (
      <span className={isChanged ? 'text-red-600 font-semibold' : undefined}>
        {label}
        {isChanged && <span className="ml-1 text-xs text-red-500">（已修改）</span>}
      </span>
    )
  }

  const handleOk = async () => {
    if (diffResult.changedKeys.length === 0) {
      message.info('未检测到任何属性变更，已忽略保存')
      onClose()
      return
    }

    if (changedSet.has('addAdvanceCharge') || changedSet.has('compelCloseRatio')) {
      const marginCheck = validateMarginCallAndStopOut(currentValues.addAdvanceCharge, currentValues.compelCloseRatio)
      if (!marginCheck.valid) {
        message.error(marginCheck.error)
        return
      }
    }

    const rootType: AccountGroupRootType = firstItem?.rootType || (firstItem?.isSimulate ? 'Demo' : 'Real')
    if (changedSet.has('expiryDays') || changedSet.has('expiryBasis')) {
      const expiryCheck = validateAccountGroupExpiry({
        rootType: rootType === 'Contest' ? 'Real' : rootType,
        expiryDays: currentValues.expiryDays,
        expiryBasis: currentValues.expiryBasis
      })
      if (!expiryCheck.valid) {
        message.error(expiryCheck.error)
        return
      }
    }

    setSubmitting(true)
    try {
      const ids = selectedRows.map((row) => String(row.id ?? '')).filter(Boolean)
      const res = await batchUpdateAccountGroups({
        ids,
        patch: diffResult.patch as Partial<AccountGroup.SubmitAccountGroupParams>
      })
      if (res.success) {
        const failedCount = res.data?.failedCount ?? 0
        if (failedCount > 0) {
          message.warning(`批量更新完成：成功 ${res.data?.successCount ?? 0} 个，失败 ${failedCount} 个`)
        } else {
          message.success(`批量更新成功（共更新 ${ids.length} 个账户组的 ${diffResult.changedKeys.length} 项字段）`)
        }
        onSuccess()
        onClose()
      } else {
        message.error(res.msg || '批量更新失败')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={`批量编辑账户组（已选 ${selectedRows.length} 个，默认带入首组 ${firstItem?.groupCode || ''}）`}
      width={760}
      okText="保存变更"
      cancelText="取消"
      confirmLoading={submitting}
      onOk={handleOk}
      onCancel={onClose}
      destroyOnClose
    >
      <Alert
        type="info"
        showIcon
        className="mb-4"
        message="未更改字段不应用，已更改字段以红色字体标识；除组别、组名称、存款货币外均可批量修改。"
      />

      {diffResult.changedKeys.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1">
          <span className="text-xs text-gray-500">待提交变更字段：</span>
          {diffResult.changedKeys.map((k) => (
            <Tag key={k} color="red">
              {k}
            </Tag>
          ))}
        </div>
      )}

      <Form<BatchGroupFields> form={form} layout="vertical" onValuesChange={(_, allValues) => setCurrentValues(allValues)}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
          <Form.Item label="组别（不可批量修改）" name="groupCode">
            <Input disabled />
          </Form.Item>
          <Form.Item label="存款货币（不可批量修改）" name="currencyUnit">
            <Input disabled />
          </Form.Item>

          <Form.Item label={renderLabel('enableConnect', '启用连接')} name="enableConnect" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item label={renderLabel('enableTrade', '启用交易')} name="enableTrade" valuePropName="checked">
            <Switch />
          </Form.Item>

          <Form.Item label={renderLabel('addAdvanceCharge', '追加保证金比例 (%)')} name="addAdvanceCharge">
            <InputNumber className="w-full" min={0} max={10000} />
          </Form.Item>
          <Form.Item label={renderLabel('compelCloseRatio', '强制平仓比例 (%)')} name="compelCloseRatio">
            <InputNumber className="w-full" min={0} max={10000} />
          </Form.Item>

          <Form.Item label={renderLabel('enableQphbcfjy', '负余额保护')} name="enableQphbcfjy" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item
            label={renderLabel('deductCreditOnNegBalance', '负余额保护后扣除全部信用金')}
            name="deductCreditOnNegBalance"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item label={renderLabel('enableFloatingLeverage', '启用浮动杠杆')} name="enableFloatingLeverage" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item label={renderLabel('autoConsiderHoliday', '自动考虑假期')} name="autoConsiderHoliday" valuePropName="checked">
            <Switch />
          </Form.Item>

          <Form.Item label={renderLabel('feeMode', '费用模式（隔夜利息 / 持仓费互斥）')} name="feeMode">
            <Radio.Group
              options={[
                { label: '隔夜利息 (Swap)', value: 'SWAP' },
                { label: '持仓费 (Holding)', value: 'HOLDING' },
                { label: '都不收', value: 'NONE' }
              ]}
            />
          </Form.Item>

          <Form.Item label={renderLabel('orderMode', '账户模式')} name="orderMode">
            <Select options={getEnum().enumToOptions('OrderMode')} />
          </Form.Item>

          <Form.Item label={renderLabel('expiryDays', '账户有效期 (天，0=不限)')} name="expiryDays">
            <InputNumber className="w-full" min={0} precision={0} />
          </Form.Item>
          <Form.Item label={renderLabel('expiryBasis', '有效期判断基准')} name="expiryBasis">
            <Select
              options={[
                { label: '按最近访问时间', value: 'LAST_ACCESS' },
                { label: '按注册时间', value: 'REGISTER' },
                { label: '按最后交易时间', value: 'LAST_TRADE' }
              ]}
            />
          </Form.Item>

          <Form.Item label={renderLabel('defaultLeverage', '默认杠杆 (1:N)')} name="defaultLeverage">
            <InputNumber className="w-full" min={1} max={5000} precision={0} />
          </Form.Item>
          <Form.Item label={renderLabel('remark', '备注')} name="remark">
            <Input maxLength={256} />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  )
}
