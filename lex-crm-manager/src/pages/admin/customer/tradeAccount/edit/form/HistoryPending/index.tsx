import { FormattedMessage, useAccess, useIntl, useParams } from '@umijs/max'
import { Dropdown, Form, Input, type MenuProps, message as antdMessage, Modal, Popconfirm, Space } from 'antd'
import { forwardRef, useEffect, useRef, useState } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { parseOptionalPrice } from '@/pages/admin/customer/parityUtils'
import { cancelOrder, getOrderPage, modifyPendingOrder } from '@/services/api/tradeCore/order'
import { cn } from '@/utils/cn'
import { message } from '@/utils/message'
import { push } from '@/utils/navigator'

import { useAccountLabels } from '../../../labels'
import { getColumns } from './tableConfig'

type IProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: unknown, allFields: unknown) => void
  onValuesChange?: (values: unknown) => void
  initialValues?: Account.AccountPageListItem
  active?: boolean
}

type ModifyPendingValues = {
  limitPrice?: string
  stopLoss?: string
  takeProfit?: string
  remark?: string
}

export default forwardRef(({ active }: IProps, _ref) => {
  const query = useParams()
  const intl = useIntl()
  const text = useAccountLabels()
  const canEdit = useAccess().canAction('customer:account:edit')
  const tableRef = useRef<Instance>(null)
  const [editingOrder, setEditingOrder] = useState<Order.OrderPageListItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; record: Order.OrderPageListItem } | null>(null)
  const [form] = Form.useForm<ModifyPendingValues>()

  useEffect(() => {
    if (active) {
      tableRef?.current?.action?.reload()
    }
  }, [active])

  const openModifyModal = (record: Order.OrderPageListItem) => {
    setEditingOrder(record)
    form.setFieldsValue({
      limitPrice: record.limitPrice !== undefined && record.limitPrice !== null ? String(record.limitPrice) : '',
      stopLoss: record.stopLoss !== undefined && record.stopLoss !== null ? String(record.stopLoss) : '',
      takeProfit: record.takeProfit !== undefined && record.takeProfit !== null ? String(record.takeProfit) : '',
      remark: ''
    })
  }

  const submitModify = async () => {
    if (!editingOrder) return
    const values = await form.validateFields()
    const limit = parseOptionalPrice(values.limitPrice)
    if (!limit.valid) {
      antdMessage.error(limit.message || '挂单价格无效')
      return
    }
    const sl = parseOptionalPrice(values.stopLoss)
    if (!sl.valid) {
      antdMessage.error(sl.message || '止损价格无效')
      return
    }
    const tp = parseOptionalPrice(values.takeProfit)
    if (!tp.valid) {
      antdMessage.error(tp.message || '止盈价格无效')
      return
    }
    setSaving(true)
    try {
      const res = await modifyPendingOrder({
        orderId: String(editingOrder.id),
        limitPrice: limit.value,
        stopLoss: sl.value,
        takeProfit: tp.value,
        remark: values.remark?.trim() || undefined
      })
      if (res?.success) {
        message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
        setEditingOrder(null)
        tableRef?.current?.action?.reload()
      } else {
        antdMessage.error(res?.msg || intl.formatMessage({ id: 'common.opFailed' }))
      }
    } finally {
      setSaving(false)
    }
  }

  const handleCancelOrder = async (record: Order.OrderPageListItem) => {
    const res = await cancelOrder({ id: String(record.id) })
    if (res?.success) {
      message.info(intl.formatMessage({ id: 'common.opSuccess' }))
      tableRef?.current?.action?.reload()
    } else {
      antdMessage.error(res?.msg || intl.formatMessage({ id: 'common.opFailed' }))
    }
  }

  const contextMenuItems = (record: Order.OrderPageListItem): MenuProps['items'] => {
    const isPending = record.status === 'ENTRUST'
    return [
      {
        key: 'view',
        label: intl.formatMessage({ id: 'common.chakan' }),
        disabled: record.tradingVolume === '0',
        onClick: () => push(`/order/list/view/${record.bagOrderIds}`)
      },
      {
        key: 'modify',
        label: text('modifyOrder'),
        disabled: !canEdit || !isPending,
        onClick: () => openModifyModal(record)
      },
      {
        key: 'cancel',
        label: '撤单',
        danger: true,
        disabled: !canEdit || !isPending,
        onClick: () => {
          Modal.confirm({
            title: `确认撤销挂单 #${record.id}？`,
            onOk: () => handleCancelOrder(record)
          })
        }
      }
    ]
  }

  return (
    <div onClick={() => setContextMenu(null)}>
      <StandardTable
        columns={getColumns()}
        ghost
        searchFormBgColor="#fff"
        onRow={(record) => ({
          onContextMenu: (event) => {
            event.preventDefault()
            setContextMenu({ x: event.clientX, y: event.clientY, record: record as Order.OrderPageListItem })
          }
        })}
        action={{
          query: (params) => getOrderPage({ ...params, accountId: query.id })
        }}
        opColumnWidth={190}
        showOptionColumn
        renderOptionColumn={(record: Order.OrderPageListItem) => {
          const isPending = record.status === 'ENTRUST'
          return (
            <Space>
              <a
                className={cn(
                  'font-medium text-sm cursor-pointer',
                  record.tradingVolume === '0' ? 'pointer-events-none !text-gray-900 opacity-40' : '!text-primary'
                )}
                onClick={() => {
                  push(`/order/list/view/${record.bagOrderIds}`)
                }}
              >
                <FormattedMessage id="common.chakan" />
              </a>
              {canEdit && isPending && <a onClick={() => openModifyModal(record)}>{text('modifyOrder')}</a>}
              {canEdit && isPending && (
                <Popconfirm title={`确认撤销挂单 #${record.id}？`} onConfirm={() => handleCancelOrder(record)}>
                  <a style={{ color: '#cf1322' }}>撤单</a>
                </Popconfirm>
              )}
            </Space>
          )
        }}
        ref={tableRef}
      />

      {contextMenu && (
        <Dropdown
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) setContextMenu(null)
          }}
          menu={{ items: contextMenuItems(contextMenu.record), onClick: () => setContextMenu(null) }}
        >
          <div style={{ position: 'fixed', left: contextMenu.x, top: contextMenu.y, width: 1, height: 1, zIndex: 1050 }} />
        </Dropdown>
      )}

      <Modal
        open={Boolean(editingOrder)}
        onCancel={() => setEditingOrder(null)}
        onOk={submitModify}
        confirmLoading={saving}
        title={`${text('modifyOrder')} #${editingOrder?.id || ''}`}
        destroyOnClose
      >
        <Form<ModifyPendingValues> form={form} layout="vertical">
          <Form.Item name="limitPrice" label="挂单价格" rules={[{ pattern: /^$|^\d+(?:\.\d{1,16})?$/, message: '请输入有效的挂单价格' }]}>
            <Input placeholder="留空表示不修改" />
          </Form.Item>
          <Form.Item name="stopLoss" label="止损 (SL)" rules={[{ pattern: /^$|^\d+(?:\.\d{1,16})?$/, message: '请输入有效的价格' }]}>
            <Input placeholder="留空表示不修改" />
          </Form.Item>
          <Form.Item name="takeProfit" label="止盈 (TP)" rules={[{ pattern: /^$|^\d+(?:\.\d{1,16})?$/, message: '请输入有效的价格' }]}>
            <Input placeholder="留空表示不修改" />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input maxLength={64} placeholder="可选备注（≤64 字符）" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
})
