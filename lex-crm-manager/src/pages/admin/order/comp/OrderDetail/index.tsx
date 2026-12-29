import { EditOutlined } from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import { FormattedMessage, useIntl, useParams, useSearchParams } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Button, Descriptions, Empty, Space, Spin, Table, Tabs, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import Big from 'big.js'
import { observer } from 'mobx-react'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable from '@/components/Admin/StandardTable'
import { getEnum } from '@/constants/enum'
import { useStores } from '@/context/mobxProvider'
import { getOrderAllDetail } from '@/services/api/tradeCore/order'
import { removeEmptyChildren } from '@/utils/tree'

import {
  calculateSlippagePoints,
  calculateTotalPnl,
  formatMsTimestamp,
  normalizePendingStatus,
  type OrderEditableValues,
  type OrderEntityKind,
  resolveSourceLabel,
  resolveTradeReasonLabel,
  selectDeal,
  symbolDigits
} from '../../model'
import {
  currencyScale,
  dealPrice,
  dealProfit,
  dealRequestPrice,
  displayPrice,
  formatTradeAmount,
  positionProfit,
  priceValue,
  renderRequestPrice,
  requestPrice
} from '../../tradeDisplay'
import OrderDrawer, { type OrderInfo } from '../OrderDrawer'
import InlineEditModal, { type InlineEditAuditEntry } from './InlineEditModal'
import { getColumns, type OrderDetailTreeRow } from './tableConfig'

type IProps = {
  /**订单类型：订单管理、持仓单、成交单 */
  type: 'order' | 'position' | 'close'
}

export const transferTableData = (info: Order.OrderDetailListItem | undefined): OrderDetailTreeRow => {
  const positionId = String(info?.id ?? '')
  return {
    ...info,
    row_key: `pos_${positionId}_${info?.tradeAccountId ?? ''}`,
    tradePrice: info?.closePrice,
    tradingVolume: info?.orderVolume,
    row_type: 'position',
    direction: getEnum().Enum.TradeBuySell[info?.buySell as string]?.text,
    price: displayPrice(info?.startPrice),
    accountDetail: {
      ...(info?.accountDetail || ({} as Order.OrderAccountDetail))
    },
    children: (info?.ordersInfo || []).map((item) => {
      return {
        ...item,
        accountDetail: info?.accountDetail,
        row_key: `ord_${item.id ?? ''}`,
        row_type: 'order',
        direction: getEnum().Enum.TradeBuySell[item.buySell as string]?.text,
        price: renderRequestPrice(item),
        tradingVolume: item.orderVolume,
        layers: 2,
        children: (item.tradeRecordsInfo || []).map((v) => {
          return {
            ...v,
            accountDetail: info?.accountDetail,
            requestPrice: dealRequestPrice(v, item)?.toString(),
            direction: getEnum().Enum.OrderInOut[v.inOut as string]?.text,
            price: displayPrice(dealPrice(v)),
            row_type: 'close',
            row_key: `deal_${v.id ?? ''}`,
            layers: 3
          }
        })
      }
    })
  }
}

type FlatDealRow = Order.TradeRecordsPageListItem & {
  parentOrder?: Order.OrderPageListItem
}

function Detail({ type }: IProps) {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const params = useParams()
  const id = params.id
  const { run, loading, data } = useRequest(getOrderAllDetail, { manual: true })
  const [pageLoading, setPageLoading] = useState(false)
  const [expandedRowKeys, setExpandedRowKeys] = useState<React.Key[]>([])
  const { ws } = useStores()
  const [orderQuoteSource, setOrderQuoteSource] = useState<OrderDetailTreeRow[]>([])
  const [orderRawDetails, setOrderRawDetails] = useState<Order.OrderDetailListItem[]>([])
  const [activeTab, setActiveTab] = useState<'execution' | 'request' | 'audit'>('execution')

  const [searchParams, setSearchParams] = useSearchParams()
  const requestedDealId = searchParams.get('dealId')
  const [auditEntries, setAuditEntries] = useState<InlineEditAuditEntry[]>([])
  const [editTarget, setEditTarget] = useState<{
    entityId: string
    entityKind: OrderEntityKind
    dealDirection?: 'IN' | 'OUT' | 'IN_OUT'
    canEditLimitPrice?: boolean
    initialValues: OrderEditableValues & { tradingPnl?: string | number }
  } | null>(null)
  const [localOverrides, setLocalOverrides] = useState<Record<string, OrderEditableValues>>({})

  const isOrderDetail = type === 'order'
  const allDetail = data?.data
  const info: Order.OrderDetailListItem | undefined = isOrderDetail ? orderRawDetails[0] : allDetail

  const scale = currencyScale(info?.accountDetail ?? info)
  const dataSource: OrderDetailTreeRow[] = useMemo(() => {
    if (isOrderDetail) return orderQuoteSource
    return info ? [transferTableData(info)] : []
  }, [isOrderDetail, orderQuoteSource, info])

  // Flatten deals sorted ascending by timestamp (newest at bottom per `订单详情（新）`)
  const deals: FlatDealRow[] = useMemo(() => {
    const orders = info?.ordersInfo || []
    const list: FlatDealRow[] = []
    for (const ord of orders) {
      for (const tr of ord.tradeRecordsInfo || []) {
        list.push({ ...tr, parentOrder: ord })
      }
    }
    return list.sort((a, b) => String(a.createTime || '').localeCompare(String(b.createTime || '')))
  }, [info])

  const getOrderDetailForQuoteSource = useCallback(async () => {
    const result: OrderDetailTreeRow[] = []
    const rawList: Order.OrderDetailListItem[] = []
    const bagIds = (id || '').split(',').filter(Boolean)
    for (const bagId of bagIds) {
      const res = await getOrderAllDetail({ id: bagId })
      if (res?.data) {
        rawList.push(res.data)
        result.push(transferTableData(res.data))
      }
    }
    setOrderRawDetails(rawList)
    setOrderQuoteSource(result)
    setPageLoading(false)
  }, [id])

  useEffect(() => {
    if (id) {
      if (isOrderDetail) {
        setPageLoading(true)
        getOrderDetailForQuoteSource()
      } else {
        run({ id })
      }
    }
  }, [id, isOrderDetail, getOrderDetailForQuoteSource, run])

  useEffect(() => {
    if (dataSource.length) {
      setExpandedRowKeys([dataSource[0].row_key])
    }
  }, [dataSource])

  const selectedDeal = selectDeal(deals, requestedDealId)
  const selectedOrder = selectedDeal?.parentOrder ?? (requestedDealId === null ? info?.ordersInfo?.[0] : undefined)
  const submittedPrice = selectedDeal && dealRequestPrice(selectedDeal, selectedOrder)

  const positionStatus = useMemo(() => {
    const raw = String(info?.status || '').toUpperCase()
    if (raw === 'FINISH' || raw === 'CLOSED') return 'CLOSED'
    if (raw === 'CANCEL' || raw === 'CANCELLED') return 'CANCELLED'
    return 'TRADING'
  }, [info?.status])

  const isPositionFullyClosed = positionStatus === 'CLOSED'

  // Weighted average open/close price & realized PnL summary across deals
  const positionMetrics = useMemo(() => {
    let openVolSum = new Big(0)
    let openWeightedSum = new Big(0)
    let closeVolSum = new Big(0)
    let closeWeightedSum = new Big(0)
    let pricedCloseVol = new Big(0)
    let realizedPnlSum = new Big(0)
    let totalComm = new Big(0)
    let totalSwap = new Big(0)

    for (const d of deals) {
      const vol = new Big(String(d.tradingVolume ?? 0))
      const price = dealPrice(d)
      if (d.inOut === 'IN') {
        if (price !== undefined) {
          openVolSum = openVolSum.plus(vol)
          openWeightedSum = openWeightedSum.plus(vol.times(price))
        }
      } else {
        closeVolSum = closeVolSum.plus(vol)
        if (price !== undefined) {
          pricedCloseVol = pricedCloseVol.plus(vol)
          closeWeightedSum = closeWeightedSum.plus(vol.times(price))
        }
        realizedPnlSum = realizedPnlSum.plus(dealProfit(d) ?? 0)
      }
      totalComm = totalComm.plus(new Big(String(d.handlingFees ?? 0)))
      totalSwap = totalSwap.plus(new Big(String(d.interestFees ?? 0)))
    }

    const digits = symbolDigits(info?.symbolDecimal)
    const openAvg = openVolSum.gt(0) ? openWeightedSum.div(openVolSum).toFixed(digits) : displayPrice(info?.startPrice)
    const closeAvg = pricedCloseVol.gt(0) ? closeWeightedSum.div(pricedCloseVol).toFixed(digits) : displayPrice(info?.closePrice)
    const floating = isPositionFullyClosed ? 0 : info && positionProfit(info)
    const floatingPnl = formatTradeAmount(floating, scale)
    const realizedPnl = realizedPnlSum.toFixed(scale)
    const commVal = deals.length > 0 ? totalComm.toFixed(scale) : formatTradeAmount(info?.handlingFees ?? 0, scale)
    const swapVal = deals.length > 0 ? totalSwap.toFixed(scale) : formatTradeAmount(info?.interestFees ?? 0, scale)
    const totalPnl =
      floating === undefined || floating === null
        ? undefined
        : calculateTotalPnl(realizedPnlSum.plus(floating).toString(), commVal, swapVal, scale)

    return {
      openAvg,
      closeAvg,
      floatingPnl,
      realizedPnl,
      commVal,
      swapVal,
      totalPnl,
      closedVol: closeVolSum.toFixed(2),
      totalVol: String(info?.orderVolume ?? '0.00')
    }
  }, [deals, info, isPositionFullyClosed, scale])

  const openInlineEdit = (entityKind: OrderEntityKind, row?: OrderDetailTreeRow | FlatDealRow | Order.OrderPageListItem) => {
    if (entityKind === 'position' && info) {
      const entityId = String(info.id)
      const override = localOverrides[`position:${entityId}`] || {}
      setEditTarget({
        entityId,
        entityKind: 'position',
        initialValues: {
          orderType: String(override.orderType ?? (info.buySell || 'BUY')).toLowerCase(),
          openPrice: String(override.openPrice ?? priceValue(info.startPrice) ?? ''),
          volume: String(override.volume ?? info.orderVolume ?? ''),
          stopLoss: String(override.stopLoss ?? priceValue(info.stopLoss) ?? ''),
          takeProfit: String(override.takeProfit ?? priceValue(info.takeProfit) ?? ''),
          remark: String(override.remark ?? info.remark ?? ''),
          commission: String(override.commission ?? info.handlingFees ?? '0'),
          swap: String(override.swap ?? info.interestFees ?? '0'),
          marginRate: String(override.marginRate ?? info.marginExchangeRate ?? '1.00000000'),
          profitRate: String(override.profitRate ?? info.profitExchangeRate ?? '1.00000000'),
          tradingPnl: positionProfit(info) ?? 0
        }
      })
      return
    }

    if (entityKind === 'deal') {
      const target = (row as FlatDealRow) || selectedDeal
      if (!target) return
      const entityId = String(target.id ?? '')
      const override = localOverrides[`deal:${entityId}`] || {}
      const direction = target.inOut
      setEditTarget({
        entityId,
        entityKind: 'deal',
        dealDirection: direction,
        initialValues: {
          orderType: String(override.orderType ?? target.buySell ?? info?.buySell ?? 'buy').toLowerCase(),
          requestPrice: String(override.requestPrice ?? dealRequestPrice(target, target.parentOrder) ?? ''),
          openPrice: String(override.openPrice ?? dealPrice(target) ?? ''),
          volume: String(override.volume ?? target.tradingVolume ?? ''),
          outVolume: String(override.outVolume ?? target.outVolume ?? (direction === 'OUT' ? target.tradingVolume ?? '' : '0')),
          stopLoss: String(override.stopLoss ?? priceValue(target.stopLoss) ?? ''),
          takeProfit: String(override.takeProfit ?? priceValue(target.takeProfit) ?? ''),
          remark: String(override.remark ?? target.remark ?? ''),
          commission: String(override.commission ?? target.handlingFees ?? '0'),
          swap: String(override.swap ?? target.interestFees ?? '0'),
          cancelTime: String(override.cancelTime ?? target.cancelTime ?? ''),
          cancelPrice: String(override.cancelPrice ?? priceValue(target.cancelPrice) ?? ''),
          marginRate: String(target.marginExchangeRate ?? '1.00000000'),
          profitRate: direction === 'IN' ? '0.00000000' : String(override.profitRate ?? target.profitExchangeRate ?? '1.00000000'),
          tradingPnl: dealProfit(target) ?? 0
        }
      })
      return
    }

    if (entityKind === 'order') {
      const target = (row as Order.OrderPageListItem) || selectedOrder
      if (!target) return
      const entityId = String(target.id ?? '')
      const override = localOverrides[`order:${entityId}`] || {}
      setEditTarget({
        entityId,
        entityKind: 'order',
        canEditLimitPrice: target.status === 'ENTRUST' && priceValue(target.limitPrice) !== undefined,
        initialValues: {
          orderType: String(override.orderType ?? target.buySell ?? 'buy').toLowerCase(),
          requestPrice: String(override.requestPrice ?? requestPrice(target) ?? ''),
          volume: String(override.volume ?? target.orderVolume ?? ''),
          stopLoss: String(override.stopLoss ?? priceValue(target.stopLoss) ?? ''),
          takeProfit: String(override.takeProfit ?? priceValue(target.takeProfit) ?? ''),
          remark: String(override.remark ?? target.remark ?? ''),
          marginRate: String(override.marginRate ?? target.marginExchangeRate ?? '1.00000000'),
          profitRate: String(override.profitRate ?? target.profitExchangeRate ?? '1.00000000')
        }
      })
    }
  }

  const handleSavedEdit = (auditEntry: InlineEditAuditEntry, nextValues: OrderEditableValues) => {
    setAuditEntries((prev) => [auditEntry, ...prev])
    setLocalOverrides((prev) => ({
      ...prev,
      [`${auditEntry.entityKind}:${auditEntry.entityId}`]: nextValues
    }))
    setActiveTab('audit')
  }

  const slippagePoints = useMemo(() => {
    if (!selectedDeal) return null
    return calculateSlippagePoints(
      selectedDeal.buySell || selectedOrder?.buySell,
      submittedPrice,
      dealPrice(selectedDeal),
      symbolDigits(info?.symbolDecimal) ?? selectedDeal.symbolDecimal
    )
  }, [selectedDeal, selectedOrder, submittedPrice, info])

  const dealColumns: ColumnsType<FlatDealRow> = [
    {
      title: t('成交时间', 'Deal Time'),
      dataIndex: 'createTime',
      width: 200,
      render: (val: string) => formatMsTimestamp(val)
    },
    {
      title: 'Deal ID',
      dataIndex: 'id',
      width: 150,
      render: (val: number) => `#${val}`
    },
    {
      title: t('指令', 'Entry'),
      dataIndex: 'inOut',
      width: 90,
      render: (val: string) => <Tag color={val === 'IN' ? 'blue' : 'green'}>{val || '--'}</Tag>
    },
    {
      title: t('方向', 'Side'),
      dataIndex: 'buySell',
      width: 90,
      render: (val: string, row) => val || row.parentOrder?.buySell || '--'
    },
    {
      title: t('成交手数', 'Volume'),
      dataIndex: 'tradingVolume',
      width: 110
    },
    {
      title: t('成交价', 'Deal Price'),
      dataIndex: 'tradePrice',
      width: 120,
      render: (_value, row) => displayPrice(dealPrice(row))
    },
    {
      title: t('手续费', 'Comm'),
      dataIndex: 'handlingFees',
      width: 100,
      render: (value) => formatTradeAmount(value, scale)
    },
    {
      title: t('隔夜利息', 'Swap'),
      dataIndex: 'interestFees',
      width: 100,
      render: (value) => formatTradeAmount(value, scale)
    },
    {
      title: t('交易盈亏', 'PnL'),
      dataIndex: 'profit',
      width: 110,
      render: (_value, row) => formatTradeAmount(dealProfit(row), scale)
    },
    {
      title: t('备注', 'Remark'),
      dataIndex: 'remark',
      ellipsis: true,
      render: (val: string) => val || '--'
    }
  ]

  return (
    <PageContainer
      showBack
      pageTitle={
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xl text-primary font-semibold">
            #{info?.id || id}, {info?.buySell || '--'} {info?.symbol || '--'}
          </span>
          <Tag color={positionStatus === 'TRADING' ? 'processing' : positionStatus === 'CLOSED' ? 'success' : 'default'}>
            {positionStatus}
          </Tag>
          <span className="text-sm text-gray-500">
            {info?.accountDetail?.name ? `${info.accountDetail.name} ` : ''}(#{info?.tradeAccountId || '--'}),{' '}
            {info?.accountDetail?.groupCode || '--'}
          </span>
        </div>
      }
      extra={
        <Space>
          {info && (
            <Button icon={<EditOutlined />} onClick={() => openInlineEdit('position')}>
              {t('修改持仓', 'Edit Position')}
            </Button>
          )}
          {selectedDeal && (
            <Button icon={<EditOutlined />} onClick={() => openInlineEdit('deal', selectedDeal)}>
              {t('修改当前 Deal', 'Edit Deal')}
            </Button>
          )}
          {selectedOrder && (
            <Button icon={<EditOutlined />} onClick={() => openInlineEdit('order', selectedOrder)}>
              {t('修改原始 Order', 'Edit Order')}
            </Button>
          )}
        </Space>
      }
      pageBgColorMode="gray"
    >
      <Spin spinning={loading || pageLoading}>
        {/* Position Overview Banner (订单详情（新）) */}
        <ProCard className="mb-4" bordered>
          <Descriptions size="small" column={4} bordered>
            <Descriptions.Item label={t('手数 (已平/总)', 'Volume (Closed / Total)')}>
              {positionMetrics.closedVol} / {positionMetrics.totalVol}
            </Descriptions.Item>
            <Descriptions.Item label={t('开仓均价', 'Open Avg Price')}>{positionMetrics.openAvg}</Descriptions.Item>
            <Descriptions.Item label={t('平仓均价', 'Close Avg Price')}>{positionMetrics.closeAvg}</Descriptions.Item>
            <Descriptions.Item label={t('订单总盈亏', 'Total PnL')}>
              {positionMetrics.totalPnl !== undefined ? (
                <strong className={new Big(positionMetrics.totalPnl).gte(0) ? 'text-green-600' : 'text-red-600'}>
                  {new Big(positionMetrics.totalPnl).gt(0) ? `+${positionMetrics.totalPnl}` : positionMetrics.totalPnl}
                </strong>
              ) : (
                '--'
              )}
            </Descriptions.Item>
            <Descriptions.Item label={t('持仓浮动盈亏', 'Floating PnL')}>{positionMetrics.floatingPnl}</Descriptions.Item>
            <Descriptions.Item label={t('已平仓盈亏', 'Realized PnL')}>{positionMetrics.realizedPnl}</Descriptions.Item>
            <Descriptions.Item label={t('手续费 / 隔夜利息', 'Comm / Swap')}>
              {positionMetrics.commVal} / {positionMetrics.swapVal}
            </Descriptions.Item>
            <Descriptions.Item label={t('保证金汇率 / 盈亏汇率', 'Margin / Profit FX Rate')}>
              {isPositionFullyClosed
                ? '-- / --'
                : `${info?.marginExchangeRate || '1.00000000'} / ${info?.profitExchangeRate || '1.00000000'}`}
            </Descriptions.Item>
          </Descriptions>
        </ProCard>

        {/* Unified Position -> Order -> Deals Hierarchy Tree */}
        <ProCard title={t('Position → Order → Deals 链路视图', 'Unified Position → Order → Deals Tree')} className="mb-4" bordered>
          <StandardTable
            rowKey="row_key"
            columns={getColumns(zh)}
            hideSearch
            showExpandRowStyle
            showOptionColumn
            opColumnWidth={140}
            loading={loading}
            cardProps={{ ghost: true }}
            expandable={{
              expandedRowKeys,
              onExpandedRowsChange: (expandedKeys) => setExpandedRowKeys([...expandedKeys])
            }}
            renderOptionColumn={(record) => (
              <Space size={8}>
                <a
                  className="!text-primary text-sm cursor-pointer z-[18] relative"
                  onClick={() =>
                    openInlineEdit(record.row_type === 'close' ? 'deal' : record.row_type === 'order' ? 'order' : 'position', record)
                  }
                >
                  {t('编辑', 'Edit')}
                </a>
                <OrderDrawer
                  trigger={
                    <a
                      className="!text-primary font-medium text-sm cursor-pointer z-[18] relative"
                      onClick={() => {
                        if (info?.symbol) {
                          ws.batchSubscribeSymbol({
                            list: [{ quoteSourceCode: info?.quoteSourceCode, symbol: info?.symbol }]
                          })
                        }
                      }}
                    >
                      <FormattedMessage id="common.chakan" />
                    </a>
                  }
                  type={type}
                  info={record as unknown as OrderInfo}
                  symbol={info?.symbol || record?.symbol}
                />
              </Space>
            )}
            dataSource={removeEmptyChildren(dataSource)}
          />
        </ProCard>

        {/* Associated Deals list (ascending, newest at bottom) */}
        <ProCard title={t(`关联 Deal 列表 (${deals.length})`, `Associated Deals (${deals.length})`)} className="mb-4" bordered>
          <Table<FlatDealRow>
            rowKey={(r, idx) => String(r.id ?? idx)}
            size="small"
            pagination={false}
            columns={dealColumns}
            dataSource={deals}
            rowClassName={(row) => (row === selectedDeal ? 'ant-table-row-selected cursor-pointer' : 'cursor-pointer')}
            onRow={(row) => ({
              onClick: () => {
                if (!row.id || row === selectedDeal) return
                const next = new URLSearchParams(searchParams)
                next.set('dealId', String(row.id))
                setSearchParams(next, { replace: true })
              }
            })}
          />
        </ProCard>

        {/* Tabs: Execution Result / Original Request / Audit Log */}
        <ProCard bordered>
          <Tabs
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key as 'execution' | 'request' | 'audit')}
            items={[
              {
                key: 'execution',
                label: t('执行结果 (Deal)', 'Execution Result (Deal)'),
                children: selectedDeal ? (
                  <Descriptions bordered size="small" column={3}>
                    <Descriptions.Item label="Deal ID">#{selectedDeal.id}</Descriptions.Item>
                    <Descriptions.Item label={t('外部 Deal ID', 'External Deal ID')}>
                      {selectedDeal.externalDealId || '--'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Order ID">#{selectedDeal.orderId || '--'}</Descriptions.Item>
                    <Descriptions.Item label={t('请求价', 'Request Price')}>
                      {submittedPrice ?? (selectedOrder ? renderRequestPrice(selectedOrder) : '--')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('成交价', 'Deal Price')}>{displayPrice(dealPrice(selectedDeal))}</Descriptions.Item>
                    <Descriptions.Item label={t('滑点 (Points)', 'Slippage (Points)')}>
                      {slippagePoints !== null ? `${slippagePoints} points` : '--'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('原始买价（网关）', 'Raw Ask (Gateway)')}>
                      {selectedDeal.rawAsk || info?.rawAsk || '--'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('原始卖价（网关）', 'Raw Bid (Gateway)')}>
                      {selectedDeal.rawBid || info?.rawBid || '--'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Magic Number">{selectedDeal.magicNumber || '0'}</Descriptions.Item>
                    <Descriptions.Item label={t('成交手数 / Out 手数', 'Deal / Out Volume')}>
                      {selectedDeal.tradingVolume ?? '--'} /{' '}
                      {selectedDeal.outVolume ?? (selectedDeal.inOut === 'OUT' ? selectedDeal.tradingVolume : '0')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('手续费 (IN / OUT)', 'Commission (IN / OUT)')}>
                      {selectedDeal.handlingFees ?? '0'} (IN: {selectedDeal.inHandlingFees ?? '0'}, OUT:{' '}
                      {selectedDeal.outHandlingFees ?? '0'})
                    </Descriptions.Item>
                    <Descriptions.Item label={t('隔夜利息', 'Swap')}>{selectedDeal.interestFees ?? '0'}</Descriptions.Item>
                    <Descriptions.Item label={t('交易盈亏 / 总盈亏', 'Trading / Total PnL')}>
                      {formatTradeAmount(dealProfit(selectedDeal), scale)} /{' '}
                      <strong>
                        {calculateTotalPnl(dealProfit(selectedDeal), selectedDeal.handlingFees, selectedDeal.interestFees, scale)}
                      </strong>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('保证金汇率', 'Margin FX Rate')}>
                      {selectedDeal.marginExchangeRate || info?.marginExchangeRate || '1.00000000'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('盈亏汇率', 'Profit FX Rate')}>
                      {selectedDeal.inOut === 'IN'
                        ? '0.00000000'
                        : selectedDeal.profitExchangeRate || info?.profitExchangeRate || '1.00000000'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('取消时间 / 取消价格', 'Cancel Time / Price')}>
                      {selectedDeal.cancelTime
                        ? `${formatMsTimestamp(selectedDeal.cancelTime)} / ${displayPrice(selectedDeal.cancelPrice)}`
                        : '--'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Router / Dealer">
                      {selectedDeal.router || '--'} / {selectedDeal.dealer || '--'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('执行完成时间', 'Finish Time')}>
                      {formatMsTimestamp(selectedDeal.finishTime || selectedDeal.createTime)}
                    </Descriptions.Item>
                  </Descriptions>
                ) : (
                  <Empty
                    description={
                      requestedDealId !== null
                        ? t('当前持仓中未找到该笔成交', 'Deal not found in this position')
                        : t('当前无关联 Deal 记录（挂单仅展示原始请求）', 'No associated deals (pending orders show original request only)')
                    }
                  />
                )
              },
              {
                key: 'request',
                label: t('原始请求 (Order)', 'Original Request (Order)'),
                children: selectedOrder ? (
                  <Descriptions bordered size="small" column={3}>
                    <Descriptions.Item label="Order ID">#{selectedOrder.id}</Descriptions.Item>
                    <Descriptions.Item label={t('外部 Order ID', 'External Order ID')}>
                      {selectedOrder.externalOrderId || '--'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('状态', 'Status')}>
                      <Tag>{normalizePendingStatus(selectedOrder.status)}</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('订单类型', 'Order Type')}>
                      {getEnum().Enum.OrderType[selectedOrder.type as string]?.text || selectedOrder.type || '--'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('请求价', 'Request Price')}>{renderRequestPrice(selectedOrder)}</Descriptions.Item>
                    <Descriptions.Item label={t('请求/已成交手数', 'Req / Filled Vol')}>
                      {selectedOrder.orderVolume ?? '--'} / {selectedOrder.tradingVolume ?? '0'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('止损 / 止盈', 'SL / TP')}>
                      {displayPrice(selectedOrder.stopLoss)} / {displayPrice(selectedOrder.takeProfit)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('交易原因 (17类)', 'Trade Reason (17)')}>
                      <Tag color="cyan">{resolveTradeReasonLabel(selectedOrder.tradeReason || selectedOrder.createReason, zh)}</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('来源 (11类)', 'Source (11)')}>
                      {resolveSourceLabel(selectedOrder.source, zh)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('发起时间', 'Initiate Time')}>
                      {formatMsTimestamp(selectedOrder.createTime)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('门户接收时间', 'Accept Time')}>
                      {formatMsTimestamp(selectedOrder.acceptTime || selectedOrder.createTime)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('执行完成时间', 'Finish Time')}>
                      {formatMsTimestamp(selectedOrder.finishTime || selectedOrder.updateTime)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('交易员', 'Trader')}>
                      {selectedOrder.operatorName || selectedOrder.operatorId || 'SYSTEM'}
                    </Descriptions.Item>
                    <Descriptions.Item label="IP">
                      {selectedOrder.clientIp
                        ? `${selectedOrder.clientIp}${selectedOrder.clientIpCity ? ` (${selectedOrder.clientIpCity})` : ''}`
                        : 'SYSTEM'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('订单备注', 'Remark')}>{selectedOrder.remark || '--'}</Descriptions.Item>
                  </Descriptions>
                ) : (
                  <Empty description={t('暂无原始请求信息', 'No original request data')} />
                )
              },
              {
                key: 'audit',
                label: t(`修改审计日志 (${auditEntries.length})`, `Audit Log (${auditEntries.length})`),
                children:
                  auditEntries.length > 0 ? (
                    <div className="flex flex-col gap-3">
                      {auditEntries.map((entry) => (
                        <div key={entry.id} className="rounded-lg border border-gray-200 p-3 bg-subtle">
                          <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                            <Space>
                              <Tag color="blue">
                                {entry.entityKind.toUpperCase()} #{entry.entityId}
                              </Tag>
                              <span>{entry.timestamp}</span>
                              <span>{entry.source}</span>
                              <span>IP: {entry.ip}</span>
                            </Space>
                            {entry.remark && (
                              <span>
                                {t('备注', 'Remark')}: {entry.remark}
                              </span>
                            )}
                          </div>
                          <ul className="m-0 pl-4 text-xs font-mono text-gray-700 space-y-1">
                            {entry.auditLines.map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty description={t('暂无在线编辑审计记录', 'No inline edit audit entries yet')} />
                  )
              }
            ]}
          />
        </ProCard>
      </Spin>

      {editTarget && (
        <InlineEditModal
          open={Boolean(editTarget)}
          entityId={editTarget.entityId}
          entityKind={editTarget.entityKind}
          dealDirection={editTarget.dealDirection}
          canEditLimitPrice={editTarget.canEditLimitPrice}
          initialValues={editTarget.initialValues}
          scale={scale}
          onClose={() => setEditTarget(null)}
          onSaved={handleSavedEdit}
        />
      )}
    </PageContainer>
  )
}

export default observer(Detail)
