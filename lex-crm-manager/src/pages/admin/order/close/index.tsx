import { DeleteOutlined, ReloadOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl, useSearchParams } from '@umijs/max'
import type { MenuProps } from 'antd'
import { Button, Modal, Space } from 'antd'
import dayjs from 'dayjs'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { batchRemoveOrderEntities, getTradeRecordsPage } from '@/services/api/tradeCore/order'
import { message } from '@/utils/message'
import { push } from '@/utils/navigator'

import AccountGroupSidebar from '../comp/AccountGroupSidebar'
import OrderContextMenu, { type ContextMenuPosition } from '../comp/OrderContextMenu'
import { buildDisplayedColumnsCsv, dealDetailPath, type DisplayedColumnDescriptor, formatMsTimestamp, triggerCsvDownload } from '../model'
import { dealPrice, dealProfit, priceValue, totalPnl } from '../tradeDisplay'
import { useOrderGroupFilter } from '../useOrderGroupFilter'
import { getColumns } from './tableConfig'

export default function CloseOrderList() {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [total, setTotal] = useState(0)
  const [rows, setRows] = useState<Order.TradeRecordsPageListItem[]>([])
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [contextMenu, setContextMenu] = useState<{ position: ContextMenuPosition; record: Order.TradeRecordsPageListItem } | null>(null)

  const instanceRef = useRef<Instance>()
  const { groupSelection, handleGroupSelect, groupFilterProps } = useOrderGroupFilter(instanceRef, t('全部账户组', 'All Account Groups'))
  const [searchParams] = useSearchParams()
  const tradeRecordsId = searchParams.get('tradeRecordsId')

  useEffect(() => {
    instanceRef.current?.form?.setFieldValue('tradeRecordsId', tradeRecordsId)
  }, [tradeRecordsId])

  const selectedRecords = useMemo(() => {
    const keySet = new Set(selectedRowKeys.map(String))
    return rows.filter((r) => keySet.has(String(r.id)))
  }, [rows, selectedRowKeys])

  const handleBatchDelete = (targets: readonly Order.TradeRecordsPageListItem[]) => {
    if (!targets.length) return
    Modal.confirm({
      title: t('删除历史成交记录', 'Delete History Records'),
      content: t(`确认删除选中的 ${targets.length} 笔历史记录？此操作不可撤销。`, `Delete ${targets.length} history record(s)?`),
      okButtonProps: { danger: true },
      onOk: async () => {
        const summary = await batchRemoveOrderEntities(
          targets.map((r) => String(r.id)),
          'deal'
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

  const serializeRows = (records: Order.TradeRecordsPageListItem[]) => {
    const descriptors: DisplayedColumnDescriptor<Order.TradeRecordsPageListItem>[] = [
      { key: 'id', title: 'Deal ID', accessor: (r) => r.id },
      { key: 'orderId', title: 'Order ID', accessor: (r) => r.orderId },
      { key: 'bagOrderId', title: 'Position ID', accessor: (r) => r.bagOrderId },
      { key: 'tradeAccountId', title: t('交易账号', 'Account ID'), accessor: (r) => r.tradeAccountId },
      { key: 'groupCode', title: t('账户组', 'Account Group'), accessor: (r) => r.groupName || r.groupCode || '' },
      { key: 'symbol', title: t('交易品种', 'Symbol'), accessor: (r) => r.symbol },
      { key: 'inOut', title: t('成交方向', 'Direction'), accessor: (r) => r.inOut },
      { key: 'tradingVolume', title: t('交易量', 'Volume'), accessor: (r) => r.tradingVolume },
      { key: 'startPrice', title: t('开仓价', 'Open Price'), accessor: (r) => priceValue(r.startPrice) },
      { key: 'tradePrice', title: t('成交价', 'Deal Price'), accessor: dealPrice },
      { key: 'createTime', title: t('成交时间', 'Deal Time'), accessor: (r) => formatMsTimestamp(r.closeTime || r.createTime) },
      { key: 'handlingFees', title: t('手续费', 'Commission'), accessor: (r) => r.handlingFees ?? '0' },
      { key: 'interestFees', title: t('隔夜利息', 'Swap'), accessor: (r) => r.interestFees ?? '0' },
      { key: 'profit', title: t('交易盈亏', 'Trading PnL'), accessor: (r) => dealProfit(r) ?? '' },
      {
        key: 'totalPnl',
        title: t('总盈亏', 'Total PnL'),
        accessor: (r) => totalPnl(r, dealProfit(r))
      },
      { key: 'remark', title: t('备注', 'Remark'), accessor: (r) => r.remark || '' }
    ]
    return buildDisplayedColumnsCsv(records, descriptors)
  }
  const csvExport = { filename: `history_deals_${dayjs().format('MMDDHHmmss')}.csv`, serialize: serializeRows }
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
    const detailPath = dealDetailPath(record)
    const batchTargets = selectedRecords.length > 1 ? selectedRecords : [record]
    return [
      {
        key: 'edit',
        label: t('查看/编辑订单详情', 'View / Edit Detail'),
        disabled: !detailPath,
        onClick: () => {
          if (detailPath) push(detailPath)
        }
      },
      {
        key: 'delete',
        label: t('删除订单', 'Delete Record'),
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
        key: 'copyDeal',
        label: t('复制 Deal ID', 'Copy Deal ID'),
        onClick: () => copyText(String(record.id ?? ''))
      },
      {
        key: 'copyAccount',
        label: t('复制账户 ID', 'Copy Account ID'),
        onClick: () => copyText(String(record.tradeAccountId ?? ''))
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
              <FormattedMessage id="mt.chengjiaoshuliang" />：{total}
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
                  <Button danger icon={<DeleteOutlined />} onClick={() => handleBatchDelete(selectedRecords)}>
                    {t(`批量删除 (${selectedRecords.length})`, `Batch Delete (${selectedRecords.length})`)}
                  </Button>
                )}
              </Space>
            )}
            renderOptionColumn={(record) => {
              const detailPath = dealDetailPath(record)
              if (!detailPath) return '--'
              return (
                <a className="!text-primary font-medium text-sm cursor-pointer" onClick={() => push(detailPath)}>
                  <FormattedMessage id="common.chakan" />
                </a>
              )
            }}
            {...groupFilterProps}
            csvExport={csvExport}
            getRequestResult={(result) => {
              setRows(result.data || [])
              setTotal(result.total || 0)
            }}
            action={{ query: getTradeRecordsPage }}
            getInstance={(instance) => (instanceRef.current = instance)}
          />
        </div>
      </div>

      <OrderContextMenu position={contextMenu?.position || null} items={contextMenuItems} onClose={() => setContextMenu(null)} />
    </PageContainer>
  )
}
