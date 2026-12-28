import { FolderOutlined, ReloadOutlined, TeamOutlined } from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import { Alert, Button, Col, DatePicker, Radio, Row, Segmented, Space, Spin, Statistic, Tag, Tree, Typography } from 'antd'
import type { DataNode } from 'antd/es/tree'
import Big from 'big.js'
import dayjs, { type Dayjs } from 'dayjs'
import ReactECharts from 'echarts-for-react'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import {
  type DailyTradeTrendRow,
  getHistoryDealsCount,
  getOpenPositionsSnapshot,
  getPendingOrdersCount,
  getPlatformProfitOverview,
  getTradeStatisticsTrend,
  type PlatformProfitSummary,
  type TradeGranularity
} from '@/services/api/tradeAnalysis'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'

import { bucketTrendsByGranularity } from './model'

const { RangePicker } = DatePicker
const { Text } = Typography

type QuickRangeKey = 'TODAY' | '7D' | '30D' | '90D' | 'ALL'

function formatDecimal(val?: string | number, decimals = 2): string {
  if (val === undefined || val === null || val === '') return (0).toFixed(decimals)
  try {
    return new Big(String(val)).toFixed(decimals)
  } catch {
    return (0).toFixed(decimals)
  }
}

export default function TradeOverviewPage() {
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const [groupTree, setGroupTree] = useState<DataNode[]>([])
  const [selectedGroupId, setSelectedGroupId] = useState<string>('ALL')
  const [selectedGroupLabel, setSelectedGroupLabel] = useState<string>('全部账户组')

  const [quickRange, setQuickRange] = useState<QuickRangeKey>('30D')
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>([dayjs().subtract(29, 'day'), dayjs()])
  const [granularity, setGranularity] = useState<TradeGranularity>('DAY')
  const [tradeMetric, setTradeMetric] = useState<'tradeCount' | 'tradingVolume' | 'profit'>('profit')

  const [summary, setSummary] = useState<PlatformProfitSummary>({})
  const [livePositionsCount, setLivePositionsCount] = useState<number>(0)
  const [liveFloatingPnl, setLiveFloatingPnl] = useState<string>('0.00')
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [historyCount, setHistoryCount] = useState<number>(0)
  const [trends, setTrends] = useState<DailyTradeTrendRow[]>([])

  const loadGroupTree = useCallback(async () => {
    const res = await getAccountGroupPageList({ current: 1, size: 300 }).catch(() => ({ success: false, data: undefined }))
    const records = res?.data?.records || []
    const realChildren: DataNode[] = []
    const demoChildren: DataNode[] = []

    for (const grp of records) {
      const id = String(grp.id ?? '')
      const label = String(grp.groupCode || grp.groupName || id)
      const node: DataNode = {
        key: id,
        title: `${label} (${grp.isSimulate ? 'Demo' : 'Real'})`,
        isLeaf: true
      }
      if (grp.isSimulate) {
        demoChildren.push(node)
      } else {
        realChildren.push(node)
      }
    }

    setGroupTree([
      {
        key: 'ALL',
        title: '全部账户组',
        icon: <TeamOutlined />,
        children: [
          { key: 'FOLDER_REAL', title: `Real (${realChildren.length})`, icon: <FolderOutlined />, children: realChildren },
          { key: 'FOLDER_DEMO', title: `Demo (${demoChildren.length})`, icon: <FolderOutlined />, children: demoChildren }
        ]
      }
    ])
  }, [])

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const queryParams = {
        startTime: dateRange?.[0]?.format('YYYY-MM-DD 00:00:00'),
        endTime: dateRange?.[1]?.format('YYYY-MM-DD 23:59:59'),
        accountGroupId: selectedGroupId !== 'ALL' && !selectedGroupId.startsWith('FOLDER_') ? selectedGroupId : undefined
      }

      const [profitRes, trendRes, posRes, pendingRes, histRes] = await Promise.all([
        getPlatformProfitOverview(queryParams),
        getTradeStatisticsTrend(queryParams),
        getOpenPositionsSnapshot(queryParams),
        getPendingOrdersCount(queryParams),
        getHistoryDealsCount(queryParams)
      ])

      const warnings: string[] = []
      if (profitRes.success && profitRes.data) {
        setSummary(profitRes.data)
      } else {
        warnings.push('operationApi/profit/count/platformProfit')
      }

      if (trendRes.success && Array.isArray(trendRes.data)) {
        setTrends(trendRes.data)
      } else {
        setTrends([])
        warnings.push('operationApi/trading/statisticsDay')
      }

      if (posRes.success && posRes.data) {
        setLivePositionsCount(posRes.data.total)
        let floatPnl = new Big(0)
        for (const p of posRes.data.records) {
          try {
            floatPnl = floatPnl.plus(new Big(p.profit || '0'))
          } catch {
            // skip invalid
          }
        }
        setLiveFloatingPnl(floatPnl.toFixed(2))
      } else {
        warnings.push('coreApi/orders/bgaOrderPage')
      }

      setPendingCount(pendingRes.total || 0)
      setHistoryCount(histRes.total || 0)

      setNotice(warnings.length > 0 ? `部分实时或统计接口未返回数据（${warnings.join(', ')}），页面已降级展示可用指标。` : null)
    } finally {
      setLoading(false)
    }
  }, [dateRange, selectedGroupId])

  useEffect(() => {
    loadGroupTree()
  }, [loadGroupTree])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const handleQuickRangeChange = (key: QuickRangeKey) => {
    setQuickRange(key)
    const now = dayjs()
    if (key === 'TODAY') setDateRange([now, now])
    else if (key === '7D') setDateRange([now.subtract(6, 'day'), now])
    else if (key === '30D') setDateRange([now.subtract(29, 'day'), now])
    else if (key === '90D') setDateRange([now.subtract(89, 'day'), now])
    else setDateRange(null)
  }

  const bucketedTrends = useMemo(() => bucketTrendsByGranularity(trends, granularity), [trends, granularity])

  const historyTotals = useMemo(() => {
    let tradeCount = 0
    let profit = new Big(0)
    let fees = new Big(0)
    let swap = new Big(0)
    for (const row of trends) {
      tradeCount += row.tradeCount
      try {
        profit = profit.plus(new Big(row.profit || '0'))
        fees = fees.plus(new Big(row.handlingFees || '0'))
        swap = swap.plus(new Big(row.interestFees || '0'))
      } catch {
        // ignore invalid number
      }
    }
    return {
      tradeCount,
      profit: profit.toFixed(2),
      fees: fees.toFixed(2),
      swap: swap.toFixed(2)
    }
  }, [trends])

  const tradeTrendOption = useMemo(() => {
    const xData = bucketedTrends.map((r) => r.date)
    const seriesLabel = tradeMetric === 'tradeCount' ? '交易笔数' : tradeMetric === 'tradingVolume' ? '交易量（手）' : '交易盈亏 (USD)'
    const yData = bucketedTrends.map((r) => {
      if (tradeMetric === 'tradeCount') return r.tradeCount
      if (tradeMetric === 'tradingVolume') return Number(r.tradingVolume || 0)
      return Number(r.profit || 0)
    })

    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 24, top: 32, bottom: 32 },
      xAxis: { type: 'category', data: xData },
      yAxis: { type: 'value' },
      series: [
        {
          name: seriesLabel,
          type: tradeMetric === 'profit' ? 'bar' : 'line',
          smooth: true,
          data: yData,
          itemStyle: { color: '#1677ff' }
        }
      ]
    }
  }, [bucketedTrends, tradeMetric])

  const performanceTrendOption = useMemo(() => {
    const xData = bucketedTrends.map((r) => r.date)
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['净入金', '净资产', '总盈亏'] },
      grid: { left: 54, right: 24, top: 36, bottom: 32 },
      xAxis: { type: 'category', data: xData },
      yAxis: { type: 'value' },
      series: [
        {
          name: '净入金',
          type: 'line',
          smooth: true,
          data: bucketedTrends.map((r) => Number(r.netDeposit || 0))
        },
        {
          name: '净资产',
          type: 'line',
          smooth: true,
          data: bucketedTrends.map((r) => Number(r.netEquity || 0))
        },
        {
          name: '总盈亏',
          type: 'line',
          smooth: true,
          data: bucketedTrends.map((r) => Number(r.totalPnl || 0))
        }
      ]
    }
  }, [bucketedTrends])

  return (
    <PageContainer pageTitle="交易概览" subTitle="按账户组维度监控实时持仓、挂单、历史统计与净资产表现趋势">
      <Row gutter={16}>
        <Col xs={24} lg={5}>
          <ProCard bordered title="账户组筛选" style={{ height: '100%' }}>
            <Tree
              showIcon
              defaultExpandAll
              selectedKeys={[selectedGroupId]}
              treeData={groupTree}
              onSelect={(keys, info) => {
                const nextKey = String(keys[0] || 'ALL')
                setSelectedGroupId(nextKey)
                setSelectedGroupLabel(String(info.node.title || '全部账户组'))
              }}
            />
          </ProCard>
        </Col>

        <Col xs={24} lg={19}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            {notice && <Alert type="warning" showIcon message={notice} />}

            <ProCard bordered>
              <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                <Space wrap>
                  <Tag color="blue">当前范围：{selectedGroupLabel}</Tag>
                  <Segmented
                    value={quickRange}
                    onChange={(val) => handleQuickRangeChange(val as QuickRangeKey)}
                    options={[
                      { label: '今天', value: 'TODAY' },
                      { label: '近 7 天', value: '7D' },
                      { label: '近 30 天', value: '30D' },
                      { label: '近 90 天', value: '90D' },
                      { label: '所有', value: 'ALL' }
                    ]}
                  />
                  <RangePicker
                    value={dateRange}
                    onChange={(vals) => {
                      if (vals && vals[0] && vals[1]) {
                        setDateRange([vals[0], vals[1]])
                      } else {
                        setDateRange(null)
                      }
                    }}
                  />
                </Space>
                <Space>
                  <Radio.Group size="small" value={granularity} onChange={(e) => setGranularity(e.target.value as TradeGranularity)}>
                    <Radio.Button value="DAY">按日</Radio.Button>
                    <Radio.Button value="WEEK">按周</Radio.Button>
                    <Radio.Button value="MONTH">按月</Radio.Button>
                    <Radio.Button value="QUARTER">按季</Radio.Button>
                  </Radio.Group>
                  <Button icon={<ReloadOutlined />} loading={loading} onClick={loadDashboard}>
                    刷新
                  </Button>
                </Space>
              </Space>
            </ProCard>

            <Spin spinning={loading}>
              <Space direction="vertical" size={16} style={{ width: '100%' }}>
                {/* 总览 */}
                <ProCard bordered title="总览">
                  <Row gutter={16}>
                    <Col xs={12} sm={6}>
                      <Statistic title="账户数" value={Number(summary.accountCount || 0)} />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic title="净入金 (USD)" value={formatDecimal(summary.netDeposit)} />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic title="净资产 (USD)" value={formatDecimal(summary.netEquity)} />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic
                        title="总盈亏 (USD)"
                        value={formatDecimal(summary.totalProfit ?? historyTotals.profit)}
                        valueStyle={{
                          color: Number(summary.totalProfit ?? historyTotals.profit) >= 0 ? '#3f8600' : '#cf1322'
                        }}
                      />
                    </Col>
                  </Row>
                </ProCard>

                {/* 实时订单 */}
                <ProCard bordered title="实时订单">
                  <Row gutter={16}>
                    <Col xs={12} sm={6}>
                      <Statistic title="持仓笔数" value={livePositionsCount || Number(summary.positionCount || 0)} />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic
                        title="浮动盈亏 (USD)"
                        value={formatDecimal(summary.floatingProfit ?? liveFloatingPnl)}
                        valueStyle={{
                          color: Number(summary.floatingProfit ?? liveFloatingPnl) >= 0 ? '#3f8600' : '#cf1322'
                        }}
                      />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic title="挂单笔数" value={pendingCount || Number(summary.pendingCount || 0)} />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic title="历史笔数" value={historyCount || Number(summary.historyCount || 0)} />
                    </Col>
                  </Row>
                </ProCard>

                {/* 历史统计 */}
                <ProCard bordered title="历史统计">
                  <Row gutter={16}>
                    <Col xs={12} sm={6}>
                      <Statistic title="交易笔数" value={historyTotals.tradeCount || Number(summary.tradeCount || 0)} />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic
                        title="交易盈亏 (USD)"
                        value={historyTotals.profit}
                        valueStyle={{ color: Number(historyTotals.profit) >= 0 ? '#3f8600' : '#cf1322' }}
                      />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic title="手续费 (USD)" value={formatDecimal(summary.handlingFees ?? historyTotals.fees)} />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Statistic title="库存费 (USD)" value={formatDecimal(summary.interestFees ?? historyTotals.swap)} />
                    </Col>
                  </Row>
                </ProCard>

                {/* 交易趋势 */}
                <ProCard
                  bordered
                  title="交易笔数 / 交易量 / 交易盈亏趋势"
                  extra={
                    <Segmented
                      size="small"
                      value={tradeMetric}
                      onChange={(val) => setTradeMetric(val as 'tradeCount' | 'tradingVolume' | 'profit')}
                      options={[
                        { label: '交易笔数', value: 'tradeCount' },
                        { label: '交易量', value: 'tradingVolume' },
                        { label: '交易盈亏', value: 'profit' }
                      ]}
                    />
                  }
                >
                  <ReactECharts option={tradeTrendOption} style={{ height: 280 }} notMerge />
                </ProCard>

                {/* 历史表现 */}
                <ProCard
                  bordered
                  title="历史表现（净入金 / 净资产 / 总盈亏）"
                  extra={<Text type="secondary">统计周期：日 / 周（周日-周六）/ 月 / 季</Text>}
                >
                  <ReactECharts option={performanceTrendOption} style={{ height: 300 }} notMerge />
                </ProCard>
              </Space>
            </Spin>
          </Space>
        </Col>
      </Row>
    </PageContainer>
  )
}
