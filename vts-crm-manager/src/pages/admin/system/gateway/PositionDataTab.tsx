import { ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, DatePicker, Input, Radio, Select, Space, Table, Tabs, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import type { GatewayPositionOrderRecord, GatewayRecord, PositionDisplayDimension } from '@/services/api/tradeEngine'
import { getGatewayPositions, getHedgeReportPage, isPendingBackendResponse } from '@/services/api/tradeEngine'

import {
  aggregateFilledPositions,
  aggregateUnfilledPositions,
  type FilledPositionSummaryRow,
  mapLpReportToPositionOrders,
  supportsTradeOrders,
  type UnfilledPositionSummaryRow
} from './model'

const { RangePicker } = DatePicker
const { Text } = Typography

export interface PositionDataTabProps {
  gateways: readonly GatewayRecord[]
}

function formatUsdCell(value: string): string {
  if (value.startsWith('-')) {
    return `- $${value.slice(1)}`
  }
  return `$${value}`
}

export const PositionDataTab: React.FC<PositionDataTabProps> = ({ gateways }) => {
  const [subTab, setSubTab] = useState<'FILLED' | 'UNFILLED'>('FILLED')
  const [selectedGatewayCodes, setSelectedGatewayCodes] = useState<string[]>([])
  const [symbolFilter, setSymbolFilter] = useState<string>('')
  const [dimension, setDimension] = useState<PositionDisplayDimension>('LOTS')
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().startOf('month'), dayjs().endOf('day')])
  const [loading, setLoading] = useState(false)
  const [orders, setOrders] = useState<GatewayPositionOrderRecord[]>([])
  const [dataSourceNotice, setDataSourceNotice] = useState<string>('')

  const tradeGateways = useMemo(() => gateways.filter((g) => supportsTradeOrders(g.gatewayType)), [gateways])

  const loadPositions = useCallback(async () => {
    setLoading(true)
    setDataSourceNotice('')
    try {
      const startTime = dateRange[0].format('YYYY-MM-DD HH:mm:ss')
      const endTime = dateRange[1].format('YYYY-MM-DD HH:mm:ss')
      const [posRes, reportRes] = await Promise.all([
        getGatewayPositions({
          gatewayCodes: selectedGatewayCodes.length ? selectedGatewayCodes.join(',') : undefined,
          symbol: symbolFilter.trim() || undefined,
          status: subTab,
          startTime,
          endTime
        }),
        getHedgeReportPage({
          current: 1,
          size: 500,
          symbol: symbolFilter.trim() || undefined,
          lpName: selectedGatewayCodes.length === 1 ? selectedGatewayCodes[0] : undefined,
          startDate: startTime,
          endDate: endTime
        })
      ])

      const posPending = isPendingBackendResponse(posRes)
      const combined: GatewayPositionOrderRecord[] = []

      if (posRes?.success && Array.isArray(posRes.data)) {
        combined.push(...posRes.data)
      }

      if (reportRes?.success && Array.isArray(reportRes.data?.records)) {
        const mappedReports = mapLpReportToPositionOrders(reportRes.data.records)
        const existingIds = new Set(combined.map((item) => item.id))
        for (const r of mappedReports) {
          if (existingIds.has(r.id)) continue
          if (selectedGatewayCodes.length > 0 && !selectedGatewayCodes.includes(r.gatewayCode)) continue
          combined.push(r)
        }
      }

      if (posPending.pendingBackend) {
        setDataSourceNotice('Wave-3 实时 LP 持仓接口尚未部署，当前已自动回退消费真实 A-Book 对冲报表数据。')
      }

      setOrders(combined)
    } finally {
      setLoading(false)
    }
  }, [dateRange, selectedGatewayCodes, symbolFilter, subTab])

  useEffect(() => {
    loadPositions()
  }, [loadPositions])

  const filteredOrders = useMemo(() => {
    const kw = symbolFilter.trim().toLowerCase()
    return orders.filter((item) => {
      if (selectedGatewayCodes.length > 0 && !selectedGatewayCodes.includes(item.gatewayCode)) return false
      if (kw && !item.symbol.toLowerCase().includes(kw)) return false
      return true
    })
  }, [orders, selectedGatewayCodes, symbolFilter])

  const filledAgg = useMemo(() => aggregateFilledPositions(filteredOrders), [filteredOrders])
  const unfilledAgg = useMemo(() => aggregateUnfilledPositions(filteredOrders), [filteredOrders])

  const handleReset = () => {
    setSelectedGatewayCodes([])
    setSymbolFilter('')
    setDimension('LOTS')
    setDateRange([dayjs().startOf('month'), dayjs().endOf('day')])
  }

  const filledLotsColumns: ColumnsType<FilledPositionSummaryRow> = [
    { title: '品种', dataIndex: 'symbol', width: 130, fixed: 'left' },
    { title: '买入（手）', dataIndex: 'buyLots', align: 'right', width: 120 },
    { title: '买入均价', dataIndex: 'buyAvgPrice', align: 'right', width: 120 },
    { title: '卖出（手）', dataIndex: 'sellLots', align: 'right', width: 120 },
    { title: '卖出均价', dataIndex: 'sellAvgPrice', align: 'right', width: 120 },
    { title: '总头寸（手）', dataIndex: 'totalLots', align: 'right', width: 130 },
    { title: '净头寸（手）', dataIndex: 'netLots', align: 'right', width: 130 },
    { title: '净头寸均价', dataIndex: 'netAvgPrice', align: 'right', width: 120 }
  ]

  const filledCountColumns: ColumnsType<FilledPositionSummaryRow> = [
    { title: '品种', dataIndex: 'symbol', width: 150, fixed: 'left' },
    { title: '买入（笔）', dataIndex: 'buyCount', align: 'right', width: 140 },
    { title: '卖出（笔）', dataIndex: 'sellCount', align: 'right', width: 140 },
    { title: '总笔数', dataIndex: 'totalCount', align: 'right', width: 140 }
  ]

  const filledUsdColumns: ColumnsType<FilledPositionSummaryRow> = [
    { title: '品种', dataIndex: 'symbol', width: 150, fixed: 'left' },
    { title: '买入（USD）', dataIndex: 'buyUsd', align: 'right', width: 150, render: formatUsdCell },
    { title: '卖出（USD）', dataIndex: 'sellUsd', align: 'right', width: 150, render: formatUsdCell },
    { title: '净头寸（USD）', dataIndex: 'netUsd', align: 'right', width: 150, render: formatUsdCell },
    { title: '总价值（USD）', dataIndex: 'totalUsd', align: 'right', width: 150, render: formatUsdCell }
  ]

  const unfilledLotsColumns: ColumnsType<UnfilledPositionSummaryRow> = [
    { title: '品种', dataIndex: 'symbol', width: 130, fixed: 'left' },
    { title: 'buy（手）', dataIndex: 'buyLots', align: 'right' },
    { title: 'sell（手）', dataIndex: 'sellLots', align: 'right' },
    { title: 'buylimit（手）', dataIndex: 'buylimitLots', align: 'right' },
    { title: 'selllimit（手）', dataIndex: 'selllimitLots', align: 'right' },
    { title: 'buystop（手）', dataIndex: 'buystopLots', align: 'right' },
    { title: 'sellstop（手）', dataIndex: 'sellstopLots', align: 'right' }
  ]

  const unfilledCountColumns: ColumnsType<UnfilledPositionSummaryRow> = [
    { title: '品种', dataIndex: 'symbol', width: 130, fixed: 'left' },
    { title: 'buy（笔）', dataIndex: 'buyCount', align: 'right' },
    { title: 'sell（笔）', dataIndex: 'sellCount', align: 'right' },
    { title: 'buylimit（笔）', dataIndex: 'buylimitCount', align: 'right' },
    { title: 'selllimit（笔）', dataIndex: 'selllimitCount', align: 'right' },
    { title: 'buystop（笔）', dataIndex: 'buystopCount', align: 'right' },
    { title: 'sellstop（笔）', dataIndex: 'sellstopCount', align: 'right' }
  ]

  const unfilledUsdColumns: ColumnsType<UnfilledPositionSummaryRow> = [
    { title: '品种', dataIndex: 'symbol', width: 130, fixed: 'left' },
    { title: 'buy（USD）', dataIndex: 'buyUsd', align: 'right', render: formatUsdCell },
    { title: 'sell（USD）', dataIndex: 'sellUsd', align: 'right', render: formatUsdCell },
    { title: 'buylimit（USD）', dataIndex: 'buylimitUsd', align: 'right', render: formatUsdCell },
    { title: 'selllimit（USD）', dataIndex: 'selllimitUsd', align: 'right', render: formatUsdCell },
    { title: 'buystop（USD）', dataIndex: 'buystopUsd', align: 'right', render: formatUsdCell },
    { title: 'sellstop（USD）', dataIndex: 'sellstopUsd', align: 'right', render: formatUsdCell }
  ]

  return (
    <div>
      {dataSourceNotice && <Alert type="info" showIcon style={{ marginBottom: 12 }} message={dataSourceNotice} />}

      <Tabs
        activeKey={subTab}
        onChange={(k) => setSubTab(k as 'FILLED' | 'UNFILLED')}
        items={[
          { key: 'FILLED', label: '已成交（按成交时间）' },
          { key: 'UNFILLED', label: '未成交（按请求时间）' }
        ]}
      />

      <Space wrap style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <Space wrap>
          <Select
            mode="multiple"
            allowClear
            placeholder="选择网关（仅 Trade / Trade+Quote）"
            style={{ minWidth: 260 }}
            value={selectedGatewayCodes}
            onChange={setSelectedGatewayCodes}
            options={tradeGateways.map((g) => ({ label: `${g.name} (${g.code})`, value: g.code }))}
          />
          <RangePicker
            showTime
            value={dateRange}
            onChange={(val) => {
              if (val && val[0] && val[1]) {
                setDateRange([val[0], val[1]])
              }
            }}
          />
          <Input
            placeholder="品种代码筛选"
            allowClear
            style={{ width: 160 }}
            value={symbolFilter}
            onChange={(e) => setSymbolFilter(e.target.value)}
          />
          <Button onClick={handleReset}>重置</Button>
          <Button type="primary" icon={<ReloadOutlined />} loading={loading} onClick={loadPositions}>
            刷新
          </Button>
        </Space>

        <Radio.Group
          value={dimension}
          onChange={(e) => setDimension(e.target.value as PositionDisplayDimension)}
          optionType="button"
          buttonStyle="solid"
          options={[
            { label: '按手数', value: 'LOTS' },
            { label: '按笔数', value: 'COUNT' },
            { label: '按价值（USD）', value: 'USD' }
          ]}
        />
      </Space>

      {subTab === 'FILLED' ? (
        <Table<FilledPositionSummaryRow>
          rowKey="symbol"
          size="small"
          bordered
          loading={loading}
          dataSource={filledAgg.rows}
          columns={dimension === 'LOTS' ? filledLotsColumns : dimension === 'COUNT' ? filledCountColumns : filledUsdColumns}
          pagination={false}
          scroll={{ x: 'max-content' }}
          summary={() => (
            <Table.Summary fixed>
              <Table.Summary.Row>
                <Table.Summary.Cell index={0}>
                  <Text strong>合计</Text>
                </Table.Summary.Cell>
                {dimension === 'LOTS' ? (
                  <>
                    <Table.Summary.Cell index={1} align="right">
                      <Text strong>{filledAgg.totals.buyLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">
                      -
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      <Text strong>{filledAgg.totals.sellLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">
                      -
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={5} align="right">
                      <Text strong>{filledAgg.totals.totalLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={6} align="right">
                      <Text strong>{filledAgg.totals.netLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={7} align="right">
                      -
                    </Table.Summary.Cell>
                  </>
                ) : dimension === 'COUNT' ? (
                  <>
                    <Table.Summary.Cell index={1} align="right">
                      <Text strong>{filledAgg.totals.buyCount}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">
                      <Text strong>{filledAgg.totals.sellCount}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      <Text strong>{filledAgg.totals.totalCount}</Text>
                    </Table.Summary.Cell>
                  </>
                ) : (
                  <>
                    <Table.Summary.Cell index={1} align="right">
                      <Text strong>{formatUsdCell(filledAgg.totals.buyUsd)}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">
                      <Text strong>{formatUsdCell(filledAgg.totals.sellUsd)}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      <Text strong>{formatUsdCell(filledAgg.totals.netUsd)}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">
                      <Text strong>{formatUsdCell(filledAgg.totals.totalUsd)}</Text>
                    </Table.Summary.Cell>
                  </>
                )}
              </Table.Summary.Row>
            </Table.Summary>
          )}
        />
      ) : (
        <Table<UnfilledPositionSummaryRow>
          rowKey="symbol"
          size="small"
          bordered
          loading={loading}
          dataSource={unfilledAgg.rows}
          columns={dimension === 'LOTS' ? unfilledLotsColumns : dimension === 'COUNT' ? unfilledCountColumns : unfilledUsdColumns}
          pagination={false}
          scroll={{ x: 'max-content' }}
          summary={() => (
            <Table.Summary fixed>
              <Table.Summary.Row>
                <Table.Summary.Cell index={0}>
                  <Text strong>合计</Text>
                </Table.Summary.Cell>
                {dimension === 'LOTS' ? (
                  <>
                    <Table.Summary.Cell index={1} align="right">
                      <Text strong>{unfilledAgg.totals.buyLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">
                      <Text strong>{unfilledAgg.totals.sellLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      <Text strong>{unfilledAgg.totals.buylimitLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">
                      <Text strong>{unfilledAgg.totals.selllimitLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={5} align="right">
                      <Text strong>{unfilledAgg.totals.buystopLots}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={6} align="right">
                      <Text strong>{unfilledAgg.totals.sellstopLots}</Text>
                    </Table.Summary.Cell>
                  </>
                ) : dimension === 'COUNT' ? (
                  <>
                    <Table.Summary.Cell index={1} align="right">
                      <Text strong>{unfilledAgg.totals.buyCount}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">
                      <Text strong>{unfilledAgg.totals.sellCount}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      <Text strong>{unfilledAgg.totals.buylimitCount}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">
                      <Text strong>{unfilledAgg.totals.selllimitCount}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={5} align="right">
                      <Text strong>{unfilledAgg.totals.buystopCount}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={6} align="right">
                      <Text strong>{unfilledAgg.totals.sellstopCount}</Text>
                    </Table.Summary.Cell>
                  </>
                ) : (
                  <>
                    <Table.Summary.Cell index={1} align="right">
                      <Text strong>{formatUsdCell(unfilledAgg.totals.buyUsd)}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">
                      <Text strong>{formatUsdCell(unfilledAgg.totals.sellUsd)}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      <Text strong>{formatUsdCell(unfilledAgg.totals.buylimitUsd)}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">
                      <Text strong>{formatUsdCell(unfilledAgg.totals.selllimitUsd)}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={5} align="right">
                      <Text strong>{formatUsdCell(unfilledAgg.totals.buystopUsd)}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={6} align="right">
                      <Text strong>{formatUsdCell(unfilledAgg.totals.sellstopUsd)}</Text>
                    </Table.Summary.Cell>
                  </>
                )}
              </Table.Summary.Row>
            </Table.Summary>
          )}
        />
      )}

      <div style={{ marginTop: 12 }}>
        <Tag color="default">
          汇总公式（big.js 精确计算）：外汇 = Lots × ContractSize × Rate；CFD = Lots × ContractSize × Price × Rate；期货 = Lots × Price ×
          TickPrice / TickSize × Rate（USD 保留 2 位小数，买正卖负）
        </Tag>
      </div>
    </div>
  )
}

export default PositionDataTab
