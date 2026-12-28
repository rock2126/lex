import { Alert, Form, Input, InputNumber, message, Modal, Select, Tag } from 'antd'
import { useEffect, useMemo, useState } from 'react'

import { getEnum } from '@/constants/enum'
import {
  extractBatchEditDiff,
  SYMBOL_BATCH_DISABLED_FIELDS,
  validateStopAndFreezeLevel,
  validateVolumeRelation
} from '@/pages/admin/symbol/rules'
import { batchUpdateSymbols } from '@/services/api/tradeCore/symbol'

type BatchEditableSymbolFields = {
  symbol?: string
  alias?: string
  isin?: string
  codeSuffix?: string
  status?: API.Status
  listingStatus?: 'LISTED' | 'DELISTED'
  symbolDecimal?: number
  contractSize?: number
  executionMode?: 'MARKET' | 'INSTANT'
  tradeLicense?: API.TradeLicense
  limitStopLevel?: number
  freezeLevel?: number
  minTrade?: number
  maxTrade?: number
  tradeStep?: number
  quotationDelay?: number
  remark?: string
}

type BatchEditModalProps = {
  open: boolean
  selectedRows: readonly Symbol.SymbolListItem[]
  onClose: () => void
  onSuccess: () => void
}

function buildBaseline(first: Symbol.SymbolListItem | undefined): BatchEditableSymbolFields {
  return {
    symbol: first?.symbol || '',
    alias: first?.alias || '',
    isin: first?.isin || '',
    codeSuffix: first?.codeSuffix || '',
    status: first?.status || 'ENABLE',
    listingStatus: first?.listingStatus || 'LISTED',
    symbolDecimal: first?.symbolDecimal ?? 5,
    contractSize: first?.symbolConf?.contractSize ?? 100000,
    executionMode: first?.executionMode || first?.symbolConf?.executionMode || 'MARKET',
    tradeLicense: first?.symbolConf?.tradeLicense || 'ENABLE',
    limitStopLevel: first?.symbolConf?.limitStopLevel ?? 0,
    freezeLevel: first?.freezeLevel ?? first?.symbolConf?.freezeLevel ?? 0,
    minTrade: first?.symbolConf?.minTrade ?? 0.01,
    maxTrade: first?.symbolConf?.maxTrade ?? 100,
    tradeStep: first?.symbolConf?.tradeStep ?? 0.01,
    quotationDelay: first?.symbolConf?.quotationDelay ?? 0,
    remark: first?.remark || ''
  }
}

export default function BatchEditModal({ open, selectedRows, onClose, onSuccess }: BatchEditModalProps) {
  const [form] = Form.useForm<BatchEditableSymbolFields>()
  const [submitting, setSubmitting] = useState(false)
  const [currentValues, setCurrentValues] = useState<BatchEditableSymbolFields>({})

  const firstItem = selectedRows[0]
  const baseline = useMemo(() => buildBaseline(firstItem), [firstItem])

  useEffect(() => {
    if (open && firstItem) {
      form.setFieldsValue(baseline)
      setCurrentValues(baseline)
    }
  }, [open, firstItem, baseline, form])

  const diffResult = useMemo(
    () => extractBatchEditDiff(baseline as Record<string, unknown>, currentValues as Record<string, unknown>, SYMBOL_BATCH_DISABLED_FIELDS),
    [baseline, currentValues]
  )

  const changedSet = useMemo(() => new Set(diffResult.changedKeys), [diffResult.changedKeys])

  const renderLabel = (field: keyof BatchEditableSymbolFields, label: string) => {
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

    const levelCheck = validateStopAndFreezeLevel(currentValues.limitStopLevel ?? 0, currentValues.freezeLevel ?? 0)
    if (!levelCheck.valid) {
      message.error(levelCheck.error)
      return
    }

    if (changedSet.has('minTrade') || changedSet.has('maxTrade') || changedSet.has('tradeStep')) {
      const volCheck = validateVolumeRelation(
        String(currentValues.minTrade ?? 0.01),
        String(currentValues.maxTrade ?? 100),
        String(currentValues.tradeStep ?? 0.01)
      )
      if (!volCheck.valid) {
        message.error(volCheck.error)
        return
      }
    }

    setSubmitting(true)
    try {
      const ids = selectedRows.map((row) => String(row.id ?? '')).filter(Boolean)
      const res = await batchUpdateSymbols({
        ids,
        patch: diffResult.patch as Partial<Symbol.SubmitSymbolParams>
      })
      if (res.success) {
        const failedCount = res.data?.failedCount ?? 0
        if (failedCount > 0) {
          message.warning(`操作完成，有 ${failedCount} 个品种修改失败！`)
        } else {
          message.success(`批量更新成功（共更新 ${ids.length} 个品种的 ${diffResult.changedKeys.length} 项属性）`)
        }
        onSuccess()
        onClose()
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={`批量编辑品种（已选 ${selectedRows.length} 个，默认带入首项 ${firstItem?.symbol || ''}）`}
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
        message="保存时，未被更改的属性将被自动忽略（已被更改的属性以红色字体标识；改回原值后将恢复未更改状态）。品种代码、品种名称、ISIN 禁止批量编辑。"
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

      <Form<BatchEditableSymbolFields> form={form} layout="vertical" onValuesChange={(_, allValues) => setCurrentValues(allValues)}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
          <Form.Item label="品种代码（禁用批量编辑）" name="symbol">
            <Input disabled />
          </Form.Item>
          <Form.Item label="品种名称/别名（禁用批量编辑）" name="alias">
            <Input disabled />
          </Form.Item>
          <Form.Item label="ISIN（禁用批量编辑）" name="isin">
            <Input disabled />
          </Form.Item>
          <Form.Item label={renderLabel('codeSuffix', '代码后缀')} name="codeSuffix">
            <Input maxLength={10} placeholder="如 .pro" />
          </Form.Item>
          <Form.Item label={renderLabel('status', '品种状态')} name="status">
            <Select options={getEnum().enumToOptions('Status')} />
          </Form.Item>
          <Form.Item label={renderLabel('listingStatus', '发行状态')} name="listingStatus">
            <Select
              options={[
                { label: '已上市', value: 'LISTED' },
                { label: '已退市', value: 'DELISTED' }
              ]}
            />
          </Form.Item>
          <Form.Item label={renderLabel('symbolDecimal', '价格精度（小数位）')} name="symbolDecimal">
            <Select options={Array.from({ length: 17 }, (_, v) => ({ label: String(v), value: v }))} />
          </Form.Item>
          <Form.Item label={renderLabel('contractSize', '合约大小')} name="contractSize">
            <InputNumber className="w-full" min={0} />
          </Form.Item>
          <Form.Item label={renderLabel('executionMode', '成交模式')} name="executionMode">
            <Select
              options={[
                { label: '市价 (Market)', value: 'MARKET' },
                { label: '现价 (Instant)', value: 'INSTANT' }
              ]}
            />
          </Form.Item>
          <Form.Item label={renderLabel('tradeLicense', '交易权限')} name="tradeLicense">
            <Select options={getEnum().enumToOptions('TradeLicense')} />
          </Form.Item>
          <Form.Item label={renderLabel('limitStopLevel', '停损级别 (points)')} name="limitStopLevel">
            <InputNumber className="w-full" min={0} precision={0} />
          </Form.Item>
          <Form.Item label={renderLabel('freezeLevel', '冻结级别 (points)')} name="freezeLevel">
            <InputNumber className="w-full" min={0} precision={0} />
          </Form.Item>
          <Form.Item label={renderLabel('minTrade', '最小交易量')} name="minTrade">
            <InputNumber className="w-full" min={0.00000001} step={0.01} />
          </Form.Item>
          <Form.Item label={renderLabel('maxTrade', '最大交易量')} name="maxTrade">
            <InputNumber className="w-full" min={0.00000001} step={1} />
          </Form.Item>
          <Form.Item label={renderLabel('tradeStep', '交易量步长')} name="tradeStep">
            <InputNumber className="w-full" min={0.00000001} step={0.01} />
          </Form.Item>
          <Form.Item label={renderLabel('quotationDelay', '最大报价延迟 (秒)')} name="quotationDelay">
            <InputNumber className="w-full" min={0} precision={0} />
          </Form.Item>
          <Form.Item className="col-span-2" label={renderLabel('remark', '说明 / 备注')} name="remark">
            <Input maxLength={256} />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  )
}
