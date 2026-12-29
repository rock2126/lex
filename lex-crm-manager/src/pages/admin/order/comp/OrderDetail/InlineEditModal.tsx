import { useIntl } from '@umijs/max'
import { Alert, Button, Col, Form, Input, message as antdMessage, Modal, Row, Select, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import Big from 'big.js'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import { updateOrder } from '@/services/api/tradeCore/order'
import { message } from '@/utils/message'

import {
  buildOrderFieldDiffs,
  calculateTotalPnl,
  ORDER_EDIT_TYPE_OPTIONS,
  type OrderEditableValues,
  type OrderEntityKind,
  type OrderFieldDiff
} from '../../model'

export type InlineEditAuditEntry = {
  id: string
  entityId: string
  entityKind: OrderEntityKind
  timestamp: string
  operator: string
  source: string
  ip: string
  remark: string
  diffs: OrderFieldDiff[]
  auditLines: string[]
}

type InlineEditModalProps = {
  open: boolean
  entityId: string
  entityKind: OrderEntityKind
  dealDirection?: 'IN' | 'OUT' | 'IN_OUT'
  canEditLimitPrice?: boolean
  scale: number
  initialValues: OrderEditableValues & { tradingPnl?: string | number }
  onClose: () => void
  onSaved: (auditEntry: InlineEditAuditEntry, nextValues: OrderEditableValues) => void
}

export default function InlineEditModal({
  open,
  entityId,
  entityKind,
  dealDirection,
  canEditLimitPrice,
  scale,
  initialValues,
  onClose,
  onSaved
}: InlineEditModalProps) {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [form] = Form.useForm<OrderEditableValues & { operationRemark?: string }>()
  const [submitting, setSubmitting] = useState(false)
  const watchedValues = Form.useWatch([], form) || {}

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        orderType: initialValues.orderType ?? '',
        requestPrice: initialValues.requestPrice ?? '',
        openPrice: initialValues.openPrice ?? '',
        volume: initialValues.volume ?? '',
        outVolume: initialValues.outVolume ?? '',
        stopLoss: initialValues.stopLoss ?? '',
        takeProfit: initialValues.takeProfit ?? '',
        remark: initialValues.remark ?? '',
        commission: initialValues.commission ?? '',
        swap: initialValues.swap ?? '',
        cancelTime: initialValues.cancelTime ?? '',
        cancelPrice: initialValues.cancelPrice ?? '',
        marginRate: initialValues.marginRate ?? '',
        profitRate: entityKind === 'deal' && dealDirection === 'IN' ? '0' : initialValues.profitRate ?? '',
        operationRemark: ''
      })
    }
  }, [open, initialValues, entityKind, dealDirection, form])

  const diffResult = useMemo(() => {
    return buildOrderFieldDiffs(initialValues, watchedValues, {
      entityId,
      entityKind,
      dealDirection,
      operationRemark: watchedValues.operationRemark
    })
  }, [initialValues, watchedValues, entityId, entityKind, dealDirection])

  const previewTotalPnl = useMemo(() => {
    return calculateTotalPnl(
      initialValues.tradingPnl ?? '0',
      watchedValues.commission ?? initialValues.commission ?? '0',
      watchedValues.swap ?? initialValues.swap ?? '0',
      scale
    )
  }, [scale, initialValues.tradingPnl, initialValues.commission, initialValues.swap, watchedValues.commission, watchedValues.swap])

  const changedFieldSet = useMemo(() => new Set(diffResult.diffs.map((d) => d.field)), [diffResult.diffs])

  const handleRequestClose = () => {
    if (diffResult.changed) {
      Modal.confirm({
        title: t('放弃修改', 'Discard Changes'),
        content: t('修改未确认，是否放弃修改？', 'Changes have not been confirmed. Discard them?'),
        okText: t('确认', 'Confirm'),
        cancelText: t('取消', 'Cancel'),
        onOk: onClose
      })
      return
    }
    onClose()
  }

  const handleConfirmSave = async () => {
    if (diffResult.validationErrors.length > 0) {
      antdMessage.error(diffResult.validationErrors[0])
      return
    }
    if (!diffResult.changed) {
      message.info(t('未检测到字段变更', 'No field changes detected'))
      return
    }

    setSubmitting(true)
    try {
      const payload: Order.UpdateOrder = {
        id: entityId,
        entityType: entityKind,
        dealDirection,
        orderType: watchedValues.orderType ? String(watchedValues.orderType) : undefined,
        requestPrice: canEditLimitPrice && watchedValues.requestPrice !== undefined ? String(watchedValues.requestPrice) : undefined,
        openPrice: watchedValues.openPrice !== undefined ? String(watchedValues.openPrice) : undefined,
        volume: watchedValues.volume !== undefined ? String(watchedValues.volume) : undefined,
        outVolume: watchedValues.outVolume !== undefined ? String(watchedValues.outVolume) : undefined,
        stopLoss: watchedValues.stopLoss !== undefined ? String(watchedValues.stopLoss) : undefined,
        takeProfit: watchedValues.takeProfit !== undefined ? String(watchedValues.takeProfit) : undefined,
        remark: watchedValues.remark !== undefined ? String(watchedValues.remark) : undefined,
        commission: watchedValues.commission !== undefined ? String(watchedValues.commission) : undefined,
        swap: watchedValues.swap !== undefined ? String(watchedValues.swap) : undefined,
        cancelTime: watchedValues.cancelTime !== undefined ? String(watchedValues.cancelTime) : undefined,
        cancelPrice: watchedValues.cancelPrice !== undefined ? String(watchedValues.cancelPrice) : undefined,
        marginRate:
          entityKind === 'deal' ? undefined : watchedValues.marginRate !== undefined ? String(watchedValues.marginRate) : undefined,
        profitRate:
          entityKind === 'deal' && dealDirection === 'IN'
            ? undefined
            : watchedValues.profitRate !== undefined
            ? String(watchedValues.profitRate)
            : undefined,
        operationRemark: watchedValues.operationRemark?.trim() || undefined,
        auditDiffs: diffResult.diffs.map((d) => ({
          field: d.field,
          previousValue: d.previousValue,
          newValue: d.newValue
        }))
      }

      const res = await updateOrder(payload)
      if (!res?.success) {
        antdMessage.error(res?.msg || t('订单修改失败，请检查后端返回并重试', 'Failed to save order edit; changes were not applied'))
        return
      }

      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 23)
      const auditEntry: InlineEditAuditEntry = {
        id: `${entityId}_${Date.now()}`,
        entityId,
        entityKind,
        timestamp: nowStr,
        operator: 'Manager',
        source: 'Manager Client',
        ip: 'LOCAL',
        remark: watchedValues.operationRemark?.trim() || '',
        diffs: diffResult.diffs,
        auditLines: diffResult.auditLines
      }

      message.info(t('修改已保存并记录审计日志', 'Saved and audit log recorded'))
      onSaved(auditEntry, watchedValues)
      onClose()
    } catch (err) {
      antdMessage.error(err instanceof Error ? err.message : t('订单修改请求异常，未保存', 'Order edit request failed'))
    } finally {
      setSubmitting(false)
    }
  }

  const diffColumns: ColumnsType<OrderFieldDiff> = [
    {
      title: t('字段', 'Field'),
      dataIndex: zh ? 'labelZh' : 'labelEn',
      width: 140
    },
    {
      title: t('修改前', 'Before'),
      dataIndex: 'previousValue',
      render: (val: string) => <span className="text-gray-500">{val}</span>
    },
    {
      title: t('修改后', 'After'),
      dataIndex: 'newValue',
      render: (val: string) => <span className="text-red-600 font-semibold">{val}</span>
    }
  ]

  const orderTypeOptions = (ORDER_EDIT_TYPE_OPTIONS[entityKind] || ORDER_EDIT_TYPE_OPTIONS.position).map((val) => ({
    label: val,
    value: val
  }))

  const highlightStyle = (field: OrderFieldDiff['field']): React.CSSProperties | undefined =>
    changedFieldSet.has(field)
      ? { borderColor: 'var(--crm-danger-color)', backgroundColor: 'var(--crm-danger-bg)', color: 'var(--crm-danger-color)' }
      : undefined

  const dealMarginLocked = entityKind === 'deal'
  const dealProfitLocked = entityKind === 'deal' && dealDirection === 'IN'

  return (
    <Modal
      title={
        <div className="flex items-center gap-2">
          <span>{t('在线编辑与差量审计', 'Inline Edit & Field-Diff Audit')}</span>
          <Tag color="blue">
            {entityKind.toUpperCase()} #{entityId}
          </Tag>
        </div>
      }
      open={open}
      width={780}
      destroyOnClose
      onCancel={handleRequestClose}
      footer={
        <div className="flex items-center justify-between">
          <div className="text-xs text-gray-500">
            {t('预计总盈亏（含手续费+隔夜利息）', 'Preview Total PnL (incl. comm + swap)')}:{' '}
            <strong className={new Big(previewTotalPnl).gte(0) ? 'text-green-600' : 'text-red-600'}>
              {new Big(previewTotalPnl).gt(0) ? `+${previewTotalPnl}` : previewTotalPnl}
            </strong>
          </div>
          <div className="flex gap-2">
            <Button onClick={handleRequestClose}>{t('取消', 'Cancel')}</Button>
            <Button type="primary" loading={submitting} disabled={!diffResult.changed} onClick={handleConfirmSave}>
              {t('确认修改', 'Confirm Edit')}
            </Button>
          </div>
        </div>
      }
    >
      <Alert
        type="info"
        showIcon
        className="mb-3"
        message={t(
          '止盈止损修改不受停损级别距离限制；已修改字段将以红字高亮显示，确认后写入字段级审计日志。',
          'SL/TP edits ignore stop-level distance checks. Modified fields are highlighted in red and written to field-level audit logs.'
        )}
      />

      {diffResult.validationErrors.length > 0 && (
        <Alert type="error" showIcon className="mb-3" message={diffResult.validationErrors.join('; ')} />
      )}

      <Form form={form} layout="vertical" size="small">
        <Row gutter={12}>
          <Col span={8}>
            <Form.Item label={t('订单类型', 'Order Type')} name="orderType">
              <Select options={orderTypeOptions} allowClear />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('请求价', 'Request Price')} name="requestPrice">
              <Input readOnly={!canEditLimitPrice} style={highlightStyle('requestPrice')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={entityKind === 'deal' ? t('成交价', 'Deal Price') : t('开仓价', 'Open Price')} name="openPrice">
              <Input style={highlightStyle('openPrice')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('成交手数', 'Volume')} name="volume">
              <Input style={highlightStyle('volume')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('Out 手数', 'Out Volume')} name="outVolume">
              <Input style={highlightStyle('outVolume')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('止损 (SL)', 'Stop Loss')} name="stopLoss">
              <Input style={highlightStyle('stopLoss')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('止盈 (TP)', 'Take Profit')} name="takeProfit">
              <Input style={highlightStyle('takeProfit')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('手续费', 'Commission')} name="commission">
              <Input style={highlightStyle('commission')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('隔夜利息', 'Swap')} name="swap">
              <Input style={highlightStyle('swap')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('取消时间', 'Cancel Time')} name="cancelTime">
              <Input placeholder="YYYY-MM-DD HH:mm:ss.SSS" style={highlightStyle('cancelTime')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label={t('取消价格', 'Cancel Price')} name="cancelPrice">
              <Input style={highlightStyle('cancelPrice')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item
              label={t('保证金汇率', 'Margin FX Rate')}
              name="marginRate"
              extra={dealMarginLocked ? t('Deal 保证金汇率不可编辑', 'Deal margin rate is read-only') : undefined}
            >
              <Input disabled={dealMarginLocked} style={highlightStyle('marginRate')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item
              label={t('盈亏汇率', 'Profit FX Rate')}
              name="profitRate"
              extra={dealProfitLocked ? t('开仓 Deal 盈亏汇率固定为 0', 'Open (IN) deal profit rate is locked to 0') : undefined}
            >
              <Input disabled={dealProfitLocked} style={highlightStyle('profitRate')} />
            </Form.Item>
          </Col>
          <Col span={16}>
            <Form.Item label={t('订单备注', 'Order Remark')} name="remark">
              <Input maxLength={64} style={highlightStyle('remark')} />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item label={t('操作备注（写入审计日志）', 'Operation Remark (Audit Log)')} name="operationRemark">
              <Input.TextArea rows={2} maxLength={256} placeholder={t('请输入本次修改原因/工单号', 'Enter edit reason or ticket ID')} />
            </Form.Item>
          </Col>
        </Row>
      </Form>

      <div className="mt-2">
        <div className="text-xs font-semibold text-primary mb-2">
          {t(`变更字段预览 (${diffResult.diffs.length})`, `Field-Diff Preview (${diffResult.diffs.length})`)}
        </div>
        <Table<OrderFieldDiff>
          rowKey="field"
          size="small"
          pagination={false}
          columns={diffColumns}
          dataSource={diffResult.diffs}
          locale={{ emptyText: t('暂无修改字段', 'No modified fields yet') }}
        />
      </div>
    </Modal>
  )
}
