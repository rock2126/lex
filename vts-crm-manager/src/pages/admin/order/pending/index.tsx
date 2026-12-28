import { DownloadOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl } from '@umijs/max'
import type { MenuProps } from 'antd'
import { Button, DatePicker, Form, Input, message as antdMessage, Modal, Space, Tooltip } from 'antd'
import dayjs from 'dayjs'
import React, { useCallback, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import {
  batchCancelPendingOrders,
  batchRemoveOrderEntities,
  cancelOrder,
  getOrderPage,
  modifyPendingOrder
} from '@/services/api/tradeCore/order'
import { message } from '@/utils/message'
import { push } from '@/utils/navigator'

import AccountGroupSidebar, { type AccountGroupSelection } from '../comp/AccountGroupSidebar'
import OrderContextMenu, { type ContextMenuPosition } from '../comp/OrderContextMenu'
import {
  buildDisplayedColumnsCsv,
  type DisplayedColumnDescriptor,
  formatMsTimestamp,
  formatPendingVolume,
  getPendingOrderGuards,
  normalizePendingStatus,
  triggerCsvDownload
} from '../model'
import { getPendingColumns } from './tableConfig'

type ModifyPendingFormValues = {
  limitPrice?: string
  stopLoss?: string
  takeProfit?: string
  expirationTime?: dayjs.Dayjs | null
  remark?: string
}

export default function TradingPendingOrderList() {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const instanceRef = useRef<Instance>()
  const [total, setTotal] = useState(0)
  const [rows, setRows] = useState<Order.OrderPageListItem[]>([])
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [groupSelection, setGroupSelection] = useState<AccountGroupSelection>({
    label: t('全部账户组', 'All Account Groups')
  })

  // Modify modal state
  const [editingOrder, setEditingOrder] = useState<Order.OrderPageListItem | null>(null)
  const [savingModify, setSavingModify] = useState(false)
  const [modifyForm] = Form.useForm<ModifyPendingFormValues>()

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{ position: ContextMenuPosition; record: Order.OrderPageListItem } | null>(null)

  const selectedRecords = useMemo(() => {
    const keySet = new Set(selectedRowKeys.map(String))
    return rows.filter((r) => keySet.has(String(r.id)))
  }, [rows, selectedRowKeys])

  const handleGroupSelect = (selection: AccountGroupSelection) => {
    setGroupSelection(selection)
    if (selection.isSimulate) {
      instanceRef.current?.form?.setFieldValue('isSimulate', selection.isSimulate)
    }
    // Preserve active table search filters when switching group
    instanceRef.current?.action?.reload()
  }

  const queryHandler = async (params: Record<string, unknown>) => {
    const queryParams: Order.OrderPageListParams = {
      ...(params as Order.OrderPageListParams),
      status: (params.status as string) || 'ENTRUST'
    }
    if (groupSelection.groupId && !groupSelection.groupId.startsWith('root:')) {
      queryParams.accountGroupId = groupSelection.groupId
    }
    const res = await getOrderPage(queryParams)
    const records: Order.OrderPageListItem[] = res?.data?.records || []
    setRows(records)
    return res
  }

  const openModifyModal = (record: Order.OrderPageListItem) => {
    const guard = getPendingOrderGuards(record.status, record.type)
    if (!guard.canModify) {
      antdMessage.error(zh ? guard.reasonZh || '不可修改' : guard.reasonEn || 'Cannot modify')
      return
    }
    setEditingOrder(record)
    modifyForm.setFieldsValue({
      limitPrice: record.limitPrice || '',
      stopLoss: record.stopLoss !== undefined && record.stopLoss !== null ? String(record.stopLoss) : '',
      takeProfit: record.takeProfit !== undefined && record.takeProfit !== null ? String(record.takeProfit) : '',
      expirationTime: record.expirationTime ? dayjs(record.expirationTime) : null,
      remark: record.remark || ''
    })
  }

  const handleModifyConfirm = async () => {
    if (!editingOrder?.id) return
    const values = await modifyForm.validateFields()
    setSavingModify(true)
    try {
      const res = await modifyPendingOrder({
        orderId: String(editingOrder.id),
        limitPrice: values.limitPrice?.trim() || undefined,
        stopLoss: values.stopLoss?.trim() || undefined,
        takeProfit: values.takeProfit?.trim() || undefined,
        expirationTime: values.expirationTime ? values.expirationTime.format('YYYY-MM-DD HH:mm:ss') : undefined,
        remark: values.remark?.trim() || undefined
      })
      if (res?.success) {
        message.info(t('挂单已修改', 'Pending order updated'))
        setEditingOrder(null)
        instanceRef.current?.action?.reload()
      }
    } finally {
      setSavingModify(false)
    }
  }

  const handleCancelSingle = (record: Order.OrderPageListItem) => {
    const guard = getPendingOrderGuards(record.status, record.type)
    if (!guard.canCancel) {
      antdMessage.error(zh ? guard.reasonZh || '不可撤销' : guard.reasonEn || 'Cannot cancel')
      return
    }
    Modal.confirm({
      title: t('确认撤销挂单', 'Confirm Cancel Pending Order'),
      content: t(`确定撤销挂单 #${record.id} (${record.symbol})？`, `Cancel pending order #${record.id} (${record.symbol})?`),
      onOk: async () => {
        const res = await cancelOrder({ id: String(record.id) })
        if (res?.success) {
          message.info(t('挂单已撤销', 'Pending order canceled'))
          instanceRef.current?.action?.reload()
        }
      }
    })
  }

  const handleBatchCancel = () => {
    const cancelable = selectedRecords.filter((r) => getPendingOrderGuards(r.status, r.type).canCancel)
    const blockedCount = selectedRecords.length - cancelable.length
    if (cancelable.length === 0) {
      antdMessage.error(t('选中的挂单均为不可撤销状态（Started / Partial / 市价单）', 'No selected pending orders can be canceled'))
      return
    }
    Modal.confirm({
      title: t('批量撤销挂单', 'Batch Cancel Pending Orders'),
      content: t(
        `确认撤销 ${cancelable.length} 笔挂单？${blockedCount > 0 ? `（已自动跳过 ${blockedCount} 笔受保护挂单）` : ''}`,
        `Cancel ${cancelable.length} pending orders?${blockedCount > 0 ? ` (${blockedCount} guarded orders skipped)` : ''}`
      ),
      onOk: async () => {
        const summary = await batchCancelPendingOrders(cancelable.map((r) => String(r.id)))
        message.info(
          t(
            `批量撤销完成：成功 ${summary.succeeded.length} 笔，失败 ${summary.failed.length} 笔`,
            `Batch cancel finished: ${summary.succeeded.length} succeeded, ${summary.failed.length} failed`
          )
        )
        setSelectedRowKeys([])
        instanceRef.current?.action?.reload()
      }
    })
  }

  const handleBatchDelete = (targets: readonly Order.OrderPageListItem[]) => {
    if (!targets.length) return
    Modal.confirm({
      title: t('删除订单', 'Delete Orders'),
      content: t(`确定删除选中的 ${targets.length} 笔挂单记录？此操作不可撤销。`, `Delete ${targets.length} selected pending order(s)?`),
      okButtonProps: { danger: true },
      onOk: async () => {
        const summary = await batchRemoveOrderEntities(
          targets.map((r) => String(r.id)),
          'order'
        )
        message.info(
          t(
            `删除完成：成功 ${summary.succeeded.length} 笔，失败 ${summary.failed.length} 笔`,
            `Delete finished: ${summary.succeeded.length} succeeded, ${summary.failed.length} failed`
          )
        )
        setSelectedRowKeys([])
        instanceRef.current?.action?.reload()
      }
    })
  }

  const handleExportCsv = () => {
    const descriptors: DisplayedColumnDescriptor<Order.OrderPageListItem>[] = [
      { key: 'createTime', title: t('时间', 'Time'), accessor: (r) => formatMsTimestamp(r.createTime) },
      { key: 'id', title: 'Order ID', accessor: (r) => r.id },
      { key: 'bagOrderIds', title: 'Position ID', accessor: (r) => r.bagOrderIds || r.executeOrderId || '' },
      { key: 'tradeAccountId', title: t('账户ID', 'Account ID'), accessor: (r) => r.tradeAccountId },
      { key: 'groupCode', title: t('账户组', 'Account Group'), accessor: (r) => r.groupName || r.groupCode || '' },
      { key: 'symbol', title: t('交易品种', 'Symbol'), accessor: (r) => r.symbol },
      { key: 'type', title: t('订单类型', 'Type'), accessor: (r) => r.type },
      { key: 'volume', title: t('交易量', 'Volume'), accessor: (r) => formatPendingVolume(r.tradingVolume, r.orderVolume, 2) },
      { key: 'limitPrice', title: t('挂单价格', 'Pending Price'), accessor: (r) => r.limitPrice || r.requestPrice || '' },
      { key: 'stopLoss', title: t('止损', 'SL'), accessor: (r) => r.stopLoss ?? '' },
      { key: 'takeProfit', title: t('止盈', 'TP'), accessor: (r) => r.takeProfit ?? '' },
      {
        key: 'expirationTime',
        title: t('过期时间', 'Expiration'),
        accessor: (r) => (r.expirationTime ? formatMsTimestamp(r.expirationTime) : '')
      },
      { key: 'status', title: t('状态', 'Status'), accessor: (r) => normalizePendingStatus(r.status) },
      { key: 'remark', title: t('备注', 'Remark'), accessor: (r) => r.remark || '' }
    ]
    const csv = buildDisplayedColumnsCsv(rows, descriptors)
    triggerCsvDownload(`pending_orders_${dayjs().format('MMDDHHmmss')}.csv`, csv)
  }

  const copyText = (text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text)
      message.info(t('已复制到剪贴板', 'Copied to clipboard'))
    }
  }

  const contextMenuItems: MenuProps['items'] = useMemo(() => {
    if (!contextMenu) return []
    const record = contextMenu.record
    const guard = getPendingOrderGuards(record.status, record.type)
    return [
      {
        key: 'modify',
        label: t('修改挂单', 'Modify Order'),
        disabled: !guard.canModify,
        onClick: () => openModifyModal(record)
      },
      {
        key: 'cancel',
        label: t('撤销挂单', 'Cancel Order'),
        disabled: !guard.canCancel,
        onClick: () => handleCancelSingle(record)
      },
      {
        key: 'delete',
        label: t('删除订单', 'Delete Order'),
        danger: true,
        onClick: () => handleBatchDelete([record])
      },
      { type: 'divider' },
      {
        key: 'detail',
        label: t('订单详情', 'Order Detail'),
        onClick: () => push(`/order/list/view/${record.bagOrderIds || record.id}`)
      },
      {
        key: 'account',
        label: t('账户详情', 'Account Detail'),
        onClick: () => push(`/customer/account/edit/${record.tradeAccountId}`)
      },
      { type: 'divider' },
      {
        key: 'copyId',
        label: t('复制 Order ID', 'Copy Order ID'),
        onClick: () => copyText(String(record.id ?? ''))
      },
      {
        key: 'copyAccount',
        label: t('复制账户 ID', 'Copy Account ID'),
        onClick: () => copyText(String(record.tradeAccountId ?? ''))
      },
      {
        key: 'export',
        label: t('导出当前显示列 (CSV)', 'Export Displayed CSV'),
        onClick: handleExportCsv
      },
      {
        key: 'refresh',
        label: t('刷新', 'Refresh'),
        onClick: () => instanceRef.current?.action?.reload()
      }
    ]
  }, [contextMenu, t])

  return (
    <PageContainer
      subTitle={
        <Space size={16}>
          <span>
            {t('挂单数量', 'Pending Orders')}：{total}
          </span>
          <span className="text-xs text-gray-500">
            {t('当前分组', 'Group')}: {groupSelection.label}
          </span>
        </Space>
      }
      pageBgColorMode="gray"
    >
      <div className="flex gap-3 items-start">
        <AccountGroupSidebar selectedGroupId={groupSelection.groupId} onSelectGroup={handleGroupSelect} totalCount={total} />
        <div className="flex-1 min-w-0">
          <StandardTable
            rowKey="id"
            columns={getPendingColumns(zh)}
            opColumnWidth={200}
            showOptionColumn
            rowSelection={{
              selectedRowKeys,
              onChange: setSelectedRowKeys
            }}
            onRow={(record) => ({
              onContextMenu: (event) => {
                event.preventDefault()
                setContextMenu({
                  position: { x: event.clientX, y: event.clientY },
                  record
                })
              }
            })}
            tableExtraRender={() => (
              <Space wrap>
                <Button icon={<ReloadOutlined />} onClick={() => instanceRef.current?.action?.reload()}>
                  {t('刷新', 'Refresh')}
                </Button>
                <Button icon={<DownloadOutlined />} onClick={handleExportCsv} disabled={rows.length === 0}>
                  {t('导出 CSV', 'Export CSV')}
                </Button>
                {selectedRecords.length > 0 && (
                  <>
                    <Button icon={<StopOutlined />} onClick={handleBatchCancel}>
                      {t(`批量撤单 (${selectedRecords.length})`, `Batch Cancel (${selectedRecords.length})`)}
                    </Button>
                    <Button danger onClick={() => handleBatchDelete(selectedRecords)}>
                      {t(`批量删除 (${selectedRecords.length})`, `Batch Delete (${selectedRecords.length})`)}
                    </Button>
                  </>
                )}
              </Space>
            )}
            renderOptionColumn={(record) => {
              const guard = getPendingOrderGuards(record.status, record.type)
              const reason = zh ? guard.reasonZh : guard.reasonEn
              return (
                <Space size={8}>
                  <Tooltip title={!guard.canModify ? reason : undefined}>
                    <a
                      className={guard.canModify ? '!text-primary text-sm cursor-pointer' : 'text-gray-400 text-sm cursor-not-allowed'}
                      onClick={() => guard.canModify && openModifyModal(record)}
                    >
                      {t('修改', 'Modify')}
                    </a>
                  </Tooltip>
                  <Tooltip title={!guard.canCancel ? reason : undefined}>
                    <a
                      className={guard.canCancel ? 'text-red-500 text-sm cursor-pointer' : 'text-gray-400 text-sm cursor-not-allowed'}
                      onClick={() => guard.canCancel && handleCancelSingle(record)}
                    >
                      {t('撤单', 'Cancel')}
                    </a>
                  </Tooltip>
                  <a
                    className="!text-primary font-medium text-sm cursor-pointer"
                    onClick={() => push(`/order/list/view/${record.bagOrderIds || record.id}`)}
                  >
                    <FormattedMessage id="common.chakan" />
                  </a>
                </Space>
              )
            }}
            getRequestResult={(result) => setTotal(result?.total || 0)}
            action={{ query: queryHandler }}
            getInstance={(instance) => (instanceRef.current = instance)}
          />
        </div>
      </div>

      <OrderContextMenu position={contextMenu?.position || null} items={contextMenuItems} onClose={() => setContextMenu(null)} />

      <Modal
        title={t(`修改挂单 #${editingOrder?.id ?? ''}`, `Modify Pending Order #${editingOrder?.id ?? ''}`)}
        open={Boolean(editingOrder)}
        confirmLoading={savingModify}
        onOk={handleModifyConfirm}
        onCancel={() => setEditingOrder(null)}
        destroyOnClose
      >
        <Form form={modifyForm} layout="vertical">
          <Form.Item label={t('挂单价格', 'Pending Price')} name="limitPrice">
            <Input />
          </Form.Item>
          <Form.Item label={t('止损 (SL)', 'Stop Loss')} name="stopLoss">
            <Input />
          </Form.Item>
          <Form.Item label={t('止盈 (TP)', 'Take Profit')} name="takeProfit">
            <Input />
          </Form.Item>
          <Form.Item label={t('过期时间', 'Expiration Time')} name="expirationTime">
            <DatePicker showTime className="w-full" format="YYYY-MM-DD HH:mm:ss" />
          </Form.Item>
          <Form.Item label={t('订单备注', 'Remark')} name="remark">
            <Input maxLength={64} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  )
}
