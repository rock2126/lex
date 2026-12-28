import { DeleteOutlined, DownloadOutlined, EditOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl, useSearchParams } from '@umijs/max'
import type { MenuProps } from 'antd'
import { Button, Form, Input, message as antdMessage, Modal, Space, Switch } from 'antd'
import dayjs from 'dayjs'
import { observer } from 'mobx-react'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import {
  batchClosePositions,
  batchRemoveOrderEntities,
  formatOrderResult,
  getBgaOrderPage,
  modifyStopProfitLoss,
  updateBgaOrderQuoteSource
} from '@/services/api/tradeCore/order'
import { message } from '@/utils/message'
import { push } from '@/utils/navigator'

import AccountGroupSidebar, { type AccountGroupSelection } from '../comp/AccountGroupSidebar'
import OrderContextMenu, { type ContextMenuPosition } from '../comp/OrderContextMenu'
import {
  buildDisplayedColumnsCsv,
  calculateTotalPnl,
  type DisplayedColumnDescriptor,
  formatMsTimestamp,
  triggerCsvDownload
} from '../model'
import { getColumns } from './tableConfig'

type ModifySlTpValues = {
  stopLoss?: string
  takeProfit?: string
}

function PositionList() {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [total, setTotal] = useState(0)
  const [rows, setRows] = useState<Order.BgaOrderPageListItem[]>([])
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [groupSelection, setGroupSelection] = useState<AccountGroupSelection>({
    label: t('全部账户组', 'All Account Groups')
  })

  const instanceRef = useRef<Instance>()
  const [searchParams] = useSearchParams()
  const bagOrderId = searchParams.get('bagOrderId')

  const [modifyTargets, setModifyTargets] = useState<Order.BgaOrderPageListItem[]>([])
  const [savingModify, setSavingModify] = useState(false)
  const [modifyForm] = Form.useForm<ModifySlTpValues>()

  const [contextMenu, setContextMenu] = useState<{ position: ContextMenuPosition; record: Order.BgaOrderPageListItem } | null>(null)

  const selectedRecords = useMemo(() => {
    const keySet = new Set(selectedRowKeys.map(String))
    return rows.filter((r) => keySet.has(String(r.id)))
  }, [rows, selectedRowKeys])

  useEffect(() => {
    instanceRef.current?.form?.setFieldValue('bagOrderId', bagOrderId)
  }, [bagOrderId])

  useEffect(() => {
    if (!autoRefresh || !total || selectedRowKeys.length > 0) return
    const interval = setInterval(() => {
      instanceRef.current?.action?.reload()
    }, 3000)
    return () => clearInterval(interval)
  }, [autoRefresh, total, selectedRowKeys.length])

  const handleGroupSelect = (selection: AccountGroupSelection) => {
    setGroupSelection(selection)
    if (selection.isSimulate) {
      instanceRef.current?.form?.setFieldValue('isSimulate', selection.isSimulate)
    }
    instanceRef.current?.action?.reload()
  }

  const queryHandler = async (params: Record<string, unknown>) => {
    const queryParams: Order.BgaOrderPageListParams = {
      ...(params as Order.BgaOrderPageListParams)
    }
    if (groupSelection.groupId && !groupSelection.groupId.startsWith('root:')) {
      queryParams.accountGroupId = groupSelection.groupId
    }
    const res = await getBgaOrderPage(queryParams)
    const data = formatOrderResult(res)
    if (data?.data?.records) {
      data.data.records = await updateBgaOrderQuoteSource(data.data.records)
      setRows(data.data.records)
    } else {
      setRows([])
    }
    return data
  }

  const handleBatchClose = (targets: readonly Order.BgaOrderPageListItem[]) => {
    const openPositions = targets.filter((p) => p.status === 'BAG')
    if (!openPositions.length) {
      antdMessage.error(t('没有可平仓的持仓单', 'No open positions selected'))
      return
    }
    Modal.confirm({
      title: t('确认平仓', 'Confirm Close Position(s)'),
      content: t(`确认对选中的 ${openPositions.length} 笔持仓执行市价平仓？`, `Market-close ${openPositions.length} open position(s)?`),
      onOk: async () => {
        const summary = await batchClosePositions(openPositions)
        message.info(
          t(
            `平仓完成：成功 ${summary.succeeded.length} 笔，失败 ${summary.failed.length} 笔`,
            `Close completed: ${summary.succeeded.length} succeeded, ${summary.failed.length} failed`
          )
        )
        setSelectedRowKeys([])
        instanceRef.current?.action?.reload()
      }
    })
  }

  const openModifyModal = (targets: Order.BgaOrderPageListItem[]) => {
    if (!targets.length) return
    setModifyTargets(targets)
    const first = targets[0]
    modifyForm.setFieldsValue({
      stopLoss: targets.length === 1 && first.stopLoss !== undefined ? String(first.stopLoss) : '',
      takeProfit: targets.length === 1 && first.takeProfit !== undefined ? String(first.takeProfit) : ''
    })
  }

  const handleConfirmModify = async () => {
    const values = await modifyForm.validateFields()
    setSavingModify(true)
    try {
      let succeeded = 0
      let failed = 0
      for (const pos of modifyTargets) {
        const res = await modifyStopProfitLoss({
          bagOrderId: String(pos.id),
          stopLoss: values.stopLoss?.trim() || undefined,
          takeProfit: values.takeProfit?.trim() || undefined
        })
        if (res?.success) succeeded += 1
        else failed += 1
      }
      message.info(t(`修改持仓完成：成功 ${succeeded} 笔，失败 ${failed} 笔`, `Modify completed: ${succeeded} succeeded, ${failed} failed`))
      setModifyTargets([])
      setSelectedRowKeys([])
      instanceRef.current?.action?.reload()
    } finally {
      setSavingModify(false)
    }
  }

  const handleBatchDelete = (targets: readonly Order.BgaOrderPageListItem[]) => {
    if (!targets.length) return
    Modal.confirm({
      title: t('确认删除持仓订单', 'Confirm Delete Position(s)'),
      content: t(`确定删除选中的 ${targets.length} 笔持仓记录？此操作不可撤销。`, `Delete ${targets.length} position record(s)?`),
      okButtonProps: { danger: true },
      onOk: async () => {
        const summary = await batchRemoveOrderEntities(
          targets.map((r) => String(r.id)),
          'position'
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
    const descriptors: DisplayedColumnDescriptor<Order.BgaOrderPageListItem>[] = [
      { key: 'id', title: 'Position ID', accessor: (r) => r.id },
      { key: 'tradeAccountId', title: t('交易账号', 'Account ID'), accessor: (r) => r.tradeAccountId },
      { key: 'groupCode', title: t('账户组', 'Account Group'), accessor: (r) => r.groupName || r.groupCode || '' },
      { key: 'createTime', title: t('开仓时间', 'Open Time'), accessor: (r) => formatMsTimestamp(r.createTime) },
      { key: 'symbol', title: t('交易品种', 'Symbol'), accessor: (r) => r.symbol },
      { key: 'buySell', title: t('方向', 'Side'), accessor: (r) => r.buySell },
      { key: 'orderVolume', title: t('手数', 'Volume'), accessor: (r) => r.orderVolume },
      { key: 'startPrice', title: t('开仓价', 'Open Price'), accessor: (r) => r.startPrice },
      { key: 'stopLoss', title: t('止损', 'SL'), accessor: (r) => r.stopLoss ?? '' },
      { key: 'takeProfit', title: t('止盈', 'TP'), accessor: (r) => r.takeProfit ?? '' },
      { key: 'profit', title: t('交易盈亏', 'Trading PnL'), accessor: (r) => r.profit ?? '0' },
      { key: 'handlingFees', title: t('手续费', 'Commission'), accessor: (r) => r.handlingFees ?? '0' },
      { key: 'interestFees', title: t('隔夜利息', 'Swap'), accessor: (r) => r.interestFees ?? '0' },
      {
        key: 'totalPnl',
        title: t('总盈亏', 'Total PnL'),
        accessor: (r) => calculateTotalPnl(r.profit, r.handlingFees, r.interestFees, 2)
      },
      { key: 'remark', title: t('备注', 'Remark'), accessor: (r) => r.remark || '' }
    ]
    triggerCsvDownload(`positions_${dayjs().format('MMDDHHmmss')}.csv`, buildDisplayedColumnsCsv(rows, descriptors))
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
    return [
      {
        key: 'close',
        label: t('平仓', 'Close Position'),
        disabled: record.status !== 'BAG',
        onClick: () => handleBatchClose(batchTargets)
      },
      {
        key: 'modify',
        label: t('修改持仓 (SL/TP)', 'Modify Position (SL/TP)'),
        onClick: () => openModifyModal(batchTargets)
      },
      {
        key: 'delete',
        label: t('删除订单', 'Delete Order'),
        danger: true,
        onClick: () => handleBatchDelete(batchTargets)
      },
      { type: 'divider' },
      {
        key: 'detail',
        label: t('订单详情', 'Order Detail'),
        onClick: () => push(`/order/position/view/${record.id}`)
      },
      {
        key: 'account',
        label: t('账户详情', 'Account Detail'),
        onClick: () => push(`/customer/account/edit/${record.tradeAccountId}`)
      },
      { type: 'divider' },
      {
        key: 'copyId',
        label: t('复制 Position ID', 'Copy Position ID'),
        onClick: () => copyText(String(record.id))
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
  }, [contextMenu, selectedRecords, t])

  return (
    <PageContainer
      subTitle={
        <Space size={16}>
          {!!total && (
            <div>
              <FormattedMessage id="mt.chicangdanshuliang" />：{total}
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
            opColumnWidth={140}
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
                <span className="text-xs text-gray-500 flex items-center gap-1">
                  {t('自动刷新', 'Auto Refresh')}
                  <Switch size="small" checked={autoRefresh} onChange={setAutoRefresh} />
                </span>
                <Button icon={<ReloadOutlined />} onClick={() => instanceRef.current?.action?.reload()}>
                  {t('刷新', 'Refresh')}
                </Button>
                <Button icon={<DownloadOutlined />} onClick={handleExportCsv} disabled={rows.length === 0}>
                  {t('导出 CSV', 'Export CSV')}
                </Button>
                {selectedRecords.length > 0 && (
                  <>
                    <Button icon={<StopOutlined />} onClick={() => handleBatchClose(selectedRecords)}>
                      {t(`批量平仓 (${selectedRecords.length})`, `Batch Close (${selectedRecords.length})`)}
                    </Button>
                    <Button icon={<EditOutlined />} onClick={() => openModifyModal(selectedRecords)}>
                      {t(`批量修改 (${selectedRecords.length})`, `Batch Modify (${selectedRecords.length})`)}
                    </Button>
                    <Button danger icon={<DeleteOutlined />} onClick={() => handleBatchDelete(selectedRecords)}>
                      {t(`批量删除 (${selectedRecords.length})`, `Batch Delete (${selectedRecords.length})`)}
                    </Button>
                  </>
                )}
              </Space>
            )}
            renderOptionColumn={(record) => (
              <Space size={8}>
                <a className="!text-primary text-sm cursor-pointer" onClick={() => openModifyModal([record])}>
                  {t('修改', 'Edit')}
                </a>
                <a className="!text-primary font-medium text-sm cursor-pointer" onClick={() => push(`/order/position/view/${record.id}`)}>
                  <FormattedMessage id="common.chakan" />
                </a>
              </Space>
            )}
            getRequestResult={(result) => setTotal(result?.total || 0)}
            action={{ query: queryHandler }}
            getInstance={(instance) => (instanceRef.current = instance)}
          />
        </div>
      </div>

      <OrderContextMenu position={contextMenu?.position || null} items={contextMenuItems} onClose={() => setContextMenu(null)} />

      <Modal
        title={t(`修改持仓 SL/TP (${modifyTargets.length} 笔)`, `Modify Position SL/TP (${modifyTargets.length})`)}
        open={modifyTargets.length > 0}
        confirmLoading={savingModify}
        onOk={handleConfirmModify}
        onCancel={() => setModifyTargets([])}
        destroyOnClose
      >
        <Form form={modifyForm} layout="vertical">
          <Form.Item label={t('止损价格 (SL)', 'Stop Loss')} name="stopLoss">
            <Input placeholder={t('留空表示不修改或清空', 'Leave blank to skip/clear')} />
          </Form.Item>
          <Form.Item label={t('止盈价格 (TP)', 'Take Profit')} name="takeProfit">
            <Input placeholder={t('留空表示不修改或清空', 'Leave blank to skip/clear')} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  )
}

export default observer(PositionList)
