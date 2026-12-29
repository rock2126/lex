import { FormattedMessage, useAccess, useIntl, useParams } from '@umijs/max'
import { Dropdown, Form, Input, type MenuProps, message as antdMessage, Modal, Space } from 'antd'
import { forwardRef, useEffect, useRef, useState } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { parseOptionalPrice } from '@/pages/admin/customer/parityUtils'
import { currencyScale, priceValue } from '@/pages/admin/order/tradeDisplay'
import { getBgaOrderPage, modifyStopProfitLoss } from '@/services/api/tradeCore/order'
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

type ModifyPosValues = {
  stopLoss?: string
  takeProfit?: string
  remark?: string
}

export default forwardRef(({ active, initialValues }: IProps, _ref) => {
  const query = useParams()
  const intl = useIntl()
  const text = useAccountLabels()
  const canEdit = useAccess().canAction('customer:account:edit')
  const tableRef = useRef<Instance>(null)
  const [editingRow, setEditingRow] = useState<Order.BgaOrderPageListItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; record: Order.BgaOrderPageListItem } | null>(null)
  const [form] = Form.useForm<ModifyPosValues>()

  useEffect(() => {
    if (active) {
      tableRef?.current?.action?.reload()
    }
  }, [active])

  const openModifyModal = (record: Order.BgaOrderPageListItem) => {
    setEditingRow(record)
    form.setFieldsValue({
      stopLoss: String(priceValue(record.stopLoss) ?? ''),
      takeProfit: String(priceValue(record.takeProfit) ?? ''),
      remark: ''
    })
  }

  const submitModify = async () => {
    if (!editingRow) return
    const values = await form.validateFields()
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
      const res = await modifyStopProfitLoss({
        bagOrderId: String(editingRow.id),
        stopLoss: sl.value,
        takeProfit: tp.value
      })
      if (res?.success) {
        message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
        setEditingRow(null)
        tableRef?.current?.action?.reload()
      } else {
        antdMessage.error(res?.msg || intl.formatMessage({ id: 'common.opFailed' }))
      }
    } finally {
      setSaving(false)
    }
  }

  const contextMenuItems = (record: Order.BgaOrderPageListItem): MenuProps['items'] => [
    { key: 'view', label: intl.formatMessage({ id: 'common.chakan' }), onClick: () => push(`/order/position/view/${record.id}`) },
    {
      key: 'modify',
      label: text('modifyPosition'),
      disabled: !canEdit || record.status === 'FINISH',
      onClick: () => openModifyModal(record)
    }
  ]

  return (
    <div onClick={() => setContextMenu(null)}>
      <StandardTable
        columns={getColumns(currencyScale(initialValues))}
        ghost
        searchFormBgColor="#fff"
        onRow={(record) => ({
          onContextMenu: (event) => {
            event.preventDefault()
            setContextMenu({ x: event.clientX, y: event.clientY, record: record as Order.BgaOrderPageListItem })
          }
        })}
        action={{
          query: (params) =>
            getBgaOrderPage({ ...params, status: 'FINISH', orderByField: 'finishTime', orderBy: 'DESC', accountId: query.id })
        }}
        opColumnWidth={150}
        showOptionColumn
        renderOptionColumn={(record: Order.BgaOrderPageListItem) => (
          <Space>
            <a
              className="!text-primary font-medium text-sm cursor-pointer"
              onClick={() => {
                push(`/order/position/view/${record.id}`)
              }}
            >
              <FormattedMessage id="common.chakan" />
            </a>
            {canEdit && record.status !== 'FINISH' && <a onClick={() => openModifyModal(record)}>{text('modifyPosition')}</a>}
          </Space>
        )}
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
        open={Boolean(editingRow)}
        onCancel={() => setEditingRow(null)}
        onOk={submitModify}
        confirmLoading={saving}
        title={`${text('modifyPosition')} #${editingRow?.id || ''}`}
        destroyOnClose
      >
        <Form<ModifyPosValues> form={form} layout="vertical">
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
