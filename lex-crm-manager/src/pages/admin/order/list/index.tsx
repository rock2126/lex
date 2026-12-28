import { DeleteOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl, useSearchParams } from '@umijs/max'
import type { MenuProps } from 'antd'
import { Button, message as antdMessage, Modal, Space } from 'antd'
import classNames from 'classnames'
import dayjs from 'dayjs'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { batchCancelPendingOrders, batchRemoveOrderEntities, getOrderPage } from '@/services/api/tradeCore/order'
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
  resolveTradeReasonLabel,
  triggerCsvDownload
} from '../model'
import { getColumns } from './tableConfig'

export default function OrderList() {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [total, setTotal] = useState(0)
  const [rows, setRows] = useState<Order.OrderPageListItem[]>([])
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [groupSelection, setGroupSelection] = useState<AccountGroupSelection>({
    label: t('全部账户组', 'All Account Groups')
  })
  const [contextMenu, setContextMenu] = useState<{ position: ContextMenuPosition; record: Order.OrderPageListItem } | null>(null)

  const instanceRef = useRef<Instance>()
  const [searchParams] = useSearchParams()
  const orderId = searchParams.get('orderId')

  useEffect(() => {
    instanceRef.current?.form?.setFieldValue('orderId', orderId)
  }, [orderId])

  const selectedRecords = useMemo(() => {
    const keySet = new Set(selectedRowKeys.map(String))
    return rows.filter((r) => keySet.has(String(r.id)))
  }, [rows, selectedRowKeys])

  const handleGroupSelect = (selection: AccountGroupSelection) => {
    setGroupSelection(selection)
    if (selection.isSimulate) {
      instanceRef.current?.form?.setFieldValue('isSimulate', selection.isSimulate)
    }
    instanceRef.current?.action?.reload()
  }

  const queryHandler = async (params: Record<string, unknown>) => {
    const queryParams: Order.OrderPageListParams = {
      ...(params as Order.OrderPageListParams)
    }
    if (groupSelection.groupId && !groupSelection.groupId.startsWith('root:')) {
      queryParams.accountGroupId = groupSelection.groupId
    }
    return getOrderPage(queryParams)
  }

  const handleBatchCancel = (targets: readonly Order.OrderPageListItem[]) => {
    const cancelable = targets.filter((r) => getPendingOrderGuards(r.status, r.type).canCancel)
    if (!cancelable.length) {
      antdMessage.error(t('选中的订单不支持撤销（仅限非市价 Placed 挂单）', 'No selected orders are eligible to cancel'))
      return
    }
    Modal.confirm({
      title: t('确认撤销订单', 'Confirm Cancel Orders'),
      content: t(`确认撤销 ${cancelable.length} 笔订单？`, `Cancel ${cancelable.length} eligible order(s)?`),
      onOk: async () => {
        const summary = await batchCancelPendingOrders(cancelable.map((r) => String(r.id)))
        message.info(
          t(
            `撤单完成：成功 ${summary.succeeded.length} 笔，失败 ${summary.failed.length} 笔`,
            `Cancel finished: ${summary.succeeded.length} succeeded, ${summary.failed.length} failed`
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
      content: t(`确认删除选中的 ${targets.length} 笔订单记录？此操作不可撤销。`, `Delete ${targets.length} selected order(s)?`),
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

  const serializeRows = (records: Order.OrderPageListItem[]) => {
    const descriptors: DisplayedColumnDescriptor<Order.OrderPageListItem>[] = [
      { key: 'id', title: 'Order ID', accessor: (r) => r.id },
      { key: 'tradeAccountId', title: t('交易账号', 'Account ID'), accessor: (r) => r.tradeAccountId },
      { key: 'groupCode', title: t('账户组', 'Account Group'), accessor: (r) => r.groupName || r.groupCode || '' },
      { key: 'createTime', title: t('请求时间', 'Request Time'), accessor: (r) => formatMsTimestamp(r.createTime) },
      { key: 'symbol', title: t('交易品种', 'Symbol'), accessor: (r) => r.symbol },
      { key: 'type', title: t('订单类型', 'Type'), accessor: (r) => r.type },
      { key: 'volume', title: t('交易量', 'Volume'), accessor: (r) => formatPendingVolume(r.tradingVolume, r.orderVolume, 2) },
      { key: 'limitPrice', title: t('请求价格', 'Request Price'), accessor: (r) => r.limitPrice || r.requestPrice || '' },
      { key: 'status', title: t('状态', 'Status'), accessor: (r) => normalizePendingStatus(r.status) },
      { key: 'reason', title: t('交易原因', 'Reason'), accessor: (r) => resolveTradeReasonLabel(r.tradeReason || r.createReason, zh) },
      { key: 'remark', title: t('备注', 'Remark'), accessor: (r) => r.remark || '' }
    ]
    return buildDisplayedColumnsCsv(records, descriptors)
  }
  const csvExport = { filename: `orders_${dayjs().format('MMDDHHmmss')}.csv`, serialize: serializeRows }
  const handleExportCsv = () => {
    triggerCsvDownload(csvExport.filename, serializeRows(rows))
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
    const batchTargets = selectedRecords.length > 1 ? selectedRecords : [record]
    const guard = getPendingOrderGuards(record.status, record.type)
    return [
      {
        key: 'detail',
        label: t('订单详情', 'Order Detail'),
        onClick: () => push(`/order/list/view/${record.bagOrderIds || record.id}`)
      },
      {
        key: 'cancel',
        label: t('撤销挂单', 'Cancel Order'),
        disabled: !guard.canCancel,
        onClick: () => handleBatchCancel(batchTargets)
      },
      {
        key: 'delete',
        label: t('删除订单', 'Delete Order'),
        danger: true,
        onClick: () => handleBatchDelete(batchTargets)
      },
      { type: 'divider' },
      {
        key: 'account',
        label: t('账户详情', 'Account Detail'),
        onClick: () => push(`/customer/account/edit/${record.tradeAccountId}`)
      },
      {
        key: 'copyId',
        label: t('复制 Order ID', 'Copy Order ID'),
        onClick: () => copyText(String(record.id ?? ''))
      },
      {
        key: 'export',
        label: t('导出当前页 (CSV)', 'Export Current Page CSV'),
        onClick: handleExportCsv
      },
      {
        key: 'refresh',
        label: t('刷新', 'Refresh'),
        onClick: () => instanceRef.current?.action?.reload()
      }
    ]
  }, [contextMenu, selectedRecords, rows, t])

  return (
    <PageContainer
      subTitle={
        <Space size={16}>
          {!!total && (
            <div>
              <FormattedMessage id="mt.dingdanshuliang" />：{total}
            </div>
          )}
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
            columns={getColumns(zh)}
            opColumnWidth={100}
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
                {selectedRecords.length > 0 && (
                  <>
                    <Button icon={<StopOutlined />} onClick={() => handleBatchCancel(selectedRecords)}>
                      {t(`批量撤单 (${selectedRecords.length})`, `Batch Cancel (${selectedRecords.length})`)}
                    </Button>
                    <Button danger icon={<DeleteOutlined />} onClick={() => handleBatchDelete(selectedRecords)}>
                      {t(`批量删除 (${selectedRecords.length})`, `Batch Delete (${selectedRecords.length})`)}
                    </Button>
                  </>
                )}
              </Space>
            )}
            renderOptionColumn={(record) => (
              <a
                className={classNames(
                  'font-medium text-sm cursor-pointer',
                  !record.bagOrderIds && !record.id ? 'pointer-events-none !text-gray-900 opacity-40' : '!text-primary'
                )}
                onClick={() => push(`/order/list/view/${record.bagOrderIds || record.id}`)}
              >
                <FormattedMessage id="common.chakan" />
              </a>
            )}
            csvExport={csvExport}
            getRequestResult={(result) => {
              setRows(result.data || [])
              setTotal(result.total || 0)
            }}
            action={{ query: queryHandler }}
            getInstance={(instance) => (instanceRef.current = instance)}
          />
        </div>
      </div>

      <OrderContextMenu position={contextMenu?.position || null} items={contextMenuItems} onClose={() => setContextMenu(null)} />
    </PageContainer>
  )
}
