import { BarChartOutlined, ClockCircleOutlined, HistoryOutlined, OrderedListOutlined, ReloadOutlined } from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import { Alert, Button, Col, DatePicker, Empty, Progress, Row, Segmented, Space, Spin, Statistic, Table, Tabs, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import Big from 'big.js'
import dayjs, { type Dayjs } from 'dayjs'
import ReactECharts from 'echarts-for-react'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import {
  type AccountRankRecord,
  type DailyTradeTrendRow,
  getOpenPositionsSnapshot,
  getTopLossSymbols,
  getTopProfitSymbols,
  getTradeStatisticsTrend,
  getTradeSymbolStats,
  getTradingAccountRank,
  type PositionOrderRecord,
  type SymbolTradeStatRow
} from '@/services/api/tradeAnalysis'

import {
  aggregatePositionExposure,
  aggregatePositionSummary,
  computeHistoryMetrics,
  computePositionSentiment,
  type CurrencyExposureRow,
  type PositionSummaryRow
} from './model'

const { RangePicker } = DatePicker
const { Text } = Typography

export default function TradeAnalysisPage() {
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(29, 'day'), dayjs()])

  const [positions, setPositions] = useState<PositionOrderRecord[]>([])
  const [symbolStats, setSymbolStats] = useState<SymbolTradeStatRow[]>([])
  const [topProfit, setTopProfit] = useState<SymbolTradeStatRow[]>([])
  const [topLoss, setTopLoss] = useState<SymbolTradeStatRow[]>([])
  const [trends, setTrends] = useState<DailyTradeTrendRow[]>([])
  const [accountRanks, setAccountRanks] = useState<AccountRankRecord[]>([])

  const [pieBasis, setPieBasis] = useState<'VOLUME' | 'COUNT'>('VOLUME')
  const [positionSubTab, setPositionSubTab] = useState<'SUMMARY' | 'EXPOSURE'>('SUMMARY')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = {
        startTime: dateRange[0].format('YYYY-MM-DD 00:00:00'),
        endTime: dateRange[1].format('YYYY-MM-DD 23:59:59')
      }

      const [posRes, symRes, profitRes, lossRes, trendRes, rankRes] = await Promise.all([
        getOpenPositionsSnapshot(params),
        getTradeSymbolStats(params),
        getTopProfitSymbols(params),
        getTopLossSymbols(params),
        getTradeStatisticsTrend(params),
        getTradingAccountRank(params)
      ])

      const failed: string[] = []
      if (posRes.success && posRes.data) setPositions(posRes.data.records)
      else failed.push('coreApi/orders/bgaOrderPage')

      if (symRes.success && Array.isArray(symRes.data)) setSymbolStats(symRes.data)
      else failed.push('operationApi/trading/symbol')

      if (profitRes.success && Array.isArray(profitRes.data)) setTopProfit(profitRes.data)
      if (lossRes.success && Array.isArray(lossRes.data)) setTopLoss(lossRes.data)
      if (trendRes.success && Array.isArray(trendRes.data)) setTrends(trendRes.data)
      if (rankRes.success && rankRes.data) setAccountRanks(rankRes.data.records)

      setNotice(failed.length > 0 ? `部分分析数据源未返回（${failed.join(', ')}），已展示当前可用分析维度。` : null)
    } finally {
      setLoading(false)
    }
  }, [dateRange])

  useEffect(() => {
    loadData()
  }, [loadData])

  const positionSummary = useMemo(() => aggregatePositionSummary(positions), [positions])
  const positionTotals = useMemo(() => {
    let totalVolume = new Big(0)
    let notionalUsd = new Big(0)
    let totalProfit = new Big(0)
    for (const row of positionSummary) {
      totalVolume = totalVolume.plus(new Big(row.totalVolume || '0'))
      notionalUsd = notionalUsd.plus(new Big(row.notionalUsd || '0'))
      totalProfit = totalProfit.plus(new Big(row.totalProfit || '0'))
    }
    return {
      totalVolume: totalVolume.toFixed(2),
      notionalUsd: notionalUsd.toFixed(2),
      totalProfit: totalProfit.toFixed(2)
    }
  }, [positionSummary])
  const positionExposure = useMemo(() => aggregatePositionExposure(positions), [positions])
  const sentiment = useMemo(() => computePositionSentiment(positions), [positions])
  const historyMetrics = useMemo(() => computeHistoryMetrics(trends, accountRanks), [trends, accountRanks])

  const symbolPieOption = useMemo(() => {
    const data = positionSummary.slice(0, 10).map((row) => ({
      name: row.symbol,
      value: pieBasis === 'VOLUME' ? Number(row.totalVolume) : row.buyCount + row.sellCount
    }))
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: { bottom: 0, type: 'scroll' },
      series: [
        {
          name: pieBasis === 'VOLUME' ? '持仓手数占比' : '持仓订单数占比',
          type: 'pie',
          radius: ['42%', '70%'],
          data
        }
      ]
    }
  }, [positionSummary, pieBasis])

  const historyPnlChartOption = useMemo(() => {
    const top12 = symbolStats.slice(0, 12)
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 52, right: 20, top: 24, bottom: 48 },
      xAxis: { type: 'category', data: top12.map((s) => s.symbol), axisLabel: { rotate: 30 } },
      yAxis: { type: 'value' },
      series: [
        {
          name: '品种盈亏 (USD)',
          type: 'bar',
          data: top12.map((s) => ({
            value: Number(s.profit || 0),
            itemStyle: { color: Number(s.profit || 0) >= 0 ? '#52c41a' : '#ff4d4f' }
          }))
        }
      ]
    }
  }, [symbolStats])

  const summaryColumns: ColumnsType<PositionSummaryRow> = [
    { title: '品种', dataIndex: 'symbol', width: 120, render: (v: string) => <Text strong>{v}</Text> },
    { title: '买入笔数 / 手数', key: 'buy', width: 150, render: (_, r) => `${r.buyCount} / ${r.buyVolume}` },
    { title: '买入均价', dataIndex: 'avgBuyPrice', width: 120 },
    { title: '卖出笔数 / 手数', key: 'sell', width: 150, render: (_, r) => `${r.sellCount} / ${r.sellVolume}` },
    { title: '卖出均价', dataIndex: 'avgSellPrice', width: 120 },
    {
      title: '净头寸 (手)',
      dataIndex: 'netVolume',
      width: 120,
      render: (v: string) => <Tag color={Number(v) >= 0 ? 'green' : 'red'}>{v}</Tag>
    },
    { title: '总手数', dataIndex: 'totalVolume', width: 100 },
    { title: '名义价值 (USD)', dataIndex: 'notionalUsd', width: 140 },
    {
      title: '持仓盈亏 (USD)',
      dataIndex: 'totalProfit',
      width: 140,
      render: (v: string) => <Text type={Number(v) >= 0 ? 'success' : 'danger'}>{v}</Text>
    }
  ]

  const exposureColumns: ColumnsType<CurrencyExposureRow> = [
    { title: '资产', dataIndex: 'asset', width: 120, render: (v: string) => <Tag color="blue">{v}</Tag> },
    { title: '净持仓量 (手)', dataIndex: 'netVolume', width: 150 },
    { title: '汇率 (对 USD)', dataIndex: 'usdRate', width: 140 },
    {
      title: '净敞口价值 (USD)',
      dataIndex: 'valueUsd',
      width: 180,
      render: (v: string) => <Text type={Number(v) >= 0 ? 'success' : 'danger'}>{v}</Text>
    },
    { title: '关联持仓数', dataIndex: 'positionCount', width: 120 }
  ]

  const rankColumns: ColumnsType<AccountRankRecord> = [
    { title: '账户 ID', dataIndex: 'accountId', width: 140 },
    { title: '账户组', dataIndex: 'accountGroupCode', width: 160, render: (v?: string) => v || '-' },
    { title: '交易笔数', dataIndex: 'tradeCount', width: 100 },
    { title: '交易手数', dataIndex: 'tradingVolume', width: 120 },
    {
      title: '总盈亏 (USD)',
      dataIndex: 'profit',
      width: 140,
      render: (v: string) => <Text type={Number(v) >= 0 ? 'success' : 'danger'}>{v}</Text>
    },
    { title: '手续费', dataIndex: 'handlingFees', width: 110, render: (v?: string) => v || '0.00' },
    { title: '库存费', dataIndex: 'interestFees', width: 110, render: (v?: string) => v || '0.00' }
  ]

  return (
    <PageContainer pageTitle="交易分析" subTitle="实时持仓汇总/敞口/多空情绪、历史胜率盈亏比及品种账户排行">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {notice && <Alert type="warning" showIcon message={notice} />}

        <ProCard bordered>
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space>
              <Text strong>统计时间范围：</Text>
              <RangePicker
                value={dateRange}
                onChange={(vals) => {
                  if (vals && vals[0] && vals[1]) setDateRange([vals[0], vals[1]])
                }}
              />
            </Space>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={loadData}>
              刷新数据
            </Button>
          </Space>
        </ProCard>

        <Spin spinning={loading}>
          <ProCard bordered>
            <Tabs
              items={[
                {
                  key: 'position',
                  label: (
                    <Space size={6}>
                      <BarChartOutlined />
                      <span>持仓</span>
                    </Space>
                  ),
                  children: (
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                      <Row gutter={16}>
                        <Col xs={12} sm={6}>
                          <Statistic title="持仓订单数" value={positions.length} />
                        </Col>
                        <Col xs={12} sm={6}>
                          <Statistic title="总手数" value={positionTotals.totalVolume} />
                        </Col>
                        <Col xs={12} sm={6}>
                          <Statistic title="持仓名义价值 (USD)" value={positionTotals.notionalUsd} />
                        </Col>
                        <Col xs={12} sm={6}>
                          <Statistic title="持仓浮动盈亏 (USD)" value={positionTotals.totalProfit} />
                        </Col>
                      </Row>

                      <Row gutter={16}>
                        <Col xs={24} lg={12}>
                          <ProCard
                            bordered
                            title="品种持仓占比"
                            extra={
                              <Segmented
                                size="small"
                                value={pieBasis}
                                onChange={(v) => setPieBasis(v as 'VOLUME' | 'COUNT')}
                                options={[
                                  { label: '按手数', value: 'VOLUME' },
                                  { label: '按订单数', value: 'COUNT' }
                                ]}
                              />
                            }
                          >
                            {positionSummary.length > 0 ? (
                              <ReactECharts option={symbolPieOption} style={{ height: 260 }} notMerge />
                            ) : (
                              <Empty description="暂无持仓数据" />
                            )}
                          </ProCard>
                        </Col>

                        <Col xs={24} lg={12}>
                          <ProCard bordered title="持仓多空情绪（买卖比）">
                            <Space direction="vertical" size={16} style={{ width: '100%' }}>
                              <div>
                                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                                  <Text type="success">
                                    买入笔数：{sentiment.buyCount} ({sentiment.buyCountRatioPct}%)
                                  </Text>
                                  <Text type="danger">
                                    卖出笔数：{sentiment.sellCount} ({sentiment.sellCountRatioPct}%)
                                  </Text>
                                </Space>
                                <Progress
                                  percent={Number(sentiment.buyCountRatioPct)}
                                  strokeColor="#52c41a"
                                  trailColor="#ff4d4f"
                                  showInfo={false}
                                />
                              </div>

                              <div>
                                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                                  <Text type="success">
                                    买入手数：{sentiment.buyVolume} ({sentiment.buyVolumeRatioPct}%)
                                  </Text>
                                  <Text type="danger">
                                    卖出手数：{sentiment.sellVolume} ({sentiment.sellVolumeRatioPct}%)
                                  </Text>
                                </Space>
                                <Progress
                                  percent={Number(sentiment.buyVolumeRatioPct)}
                                  strokeColor="#52c41a"
                                  trailColor="#ff4d4f"
                                  showInfo={false}
                                />
                              </div>
                            </Space>
                          </ProCard>
                        </Col>
                      </Row>

                      <ProCard
                        bordered
                        title="持仓明细分析"
                        extra={
                          <Segmented
                            size="small"
                            value={positionSubTab}
                            onChange={(v) => setPositionSubTab(v as 'SUMMARY' | 'EXPOSURE')}
                            options={[
                              { label: '汇总', value: 'SUMMARY' },
                              { label: '敞口', value: 'EXPOSURE' }
                            ]}
                          />
                        }
                      >
                        {positionSubTab === 'SUMMARY' ? (
                          <Table<PositionSummaryRow>
                            rowKey="symbol"
                            columns={summaryColumns}
                            dataSource={positionSummary}
                            scroll={{ x: 1100 }}
                            pagination={{ pageSize: 10 }}
                          />
                        ) : (
                          <Table<CurrencyExposureRow>
                            rowKey="asset"
                            columns={exposureColumns}
                            dataSource={positionExposure}
                            pagination={{ pageSize: 10 }}
                          />
                        )}
                      </ProCard>
                    </Space>
                  )
                },
                {
                  key: 'pending',
                  label: (
                    <Space size={6}>
                      <ClockCircleOutlined />
                      <span>挂单</span>
                      <Tag>暂不做</Tag>
                    </Space>
                  ),
                  children: (
                    <Alert
                      type="info"
                      showIcon
                      message="挂单分析模块：原型明确标记为「暂不做」"
                      description="依据原型文档《交易管理 / 分析》（ID: 93c1ot），挂单分析子标签页当前版本暂不做，后续若产品放开需求再行接入。"
                    />
                  )
                },
                {
                  key: 'history',
                  label: (
                    <Space size={6}>
                      <HistoryOutlined />
                      <span>历史</span>
                    </Space>
                  ),
                  children: (
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                      <Row gutter={16}>
                        <Col xs={12} sm={8} lg={4}>
                          <Statistic title="交易笔数" value={historyMetrics.totalTrades} />
                        </Col>
                        <Col xs={12} sm={8} lg={4}>
                          <Statistic title="总手数" value={historyMetrics.totalVolume} />
                        </Col>
                        <Col xs={12} sm={8} lg={4}>
                          <Statistic title="胜率 (%)" value={historyMetrics.winRatePct} suffix="%" />
                        </Col>
                        <Col xs={12} sm={8} lg={4}>
                          <Statistic title="盈亏比" value={historyMetrics.payoffRatio} />
                        </Col>
                        <Col xs={12} sm={8} lg={4}>
                          <Statistic title="日均频率 (笔/天)" value={historyMetrics.avgTradesPerDay} />
                        </Col>
                        <Col xs={12} sm={8} lg={4}>
                          <Statistic
                            title="净盈亏 (含费息)"
                            value={historyMetrics.netPnl}
                            valueStyle={{ color: Number(historyMetrics.netPnl) >= 0 ? '#3f8600' : '#cf1322' }}
                          />
                        </Col>
                      </Row>

                      <ProCard bordered title="品种盈亏分布">
                        {symbolStats.length > 0 ? (
                          <ReactECharts option={historyPnlChartOption} style={{ height: 280 }} notMerge />
                        ) : (
                          <Empty description="暂无品种历史统计数据" />
                        )}
                      </ProCard>

                      <Row gutter={16}>
                        <Col xs={24} lg={12}>
                          <ProCard bordered title="盈利最多品种榜">
                            <Table<SymbolTradeStatRow>
                              rowKey="symbol"
                              size="small"
                              dataSource={topProfit}
                              pagination={{ pageSize: 5 }}
                              columns={[
                                { title: '品种', dataIndex: 'symbol' },
                                { title: '交易次数', dataIndex: 'tradeCount' },
                                { title: '手数', dataIndex: 'tradingVolume' },
                                {
                                  title: '盈利 (USD)',
                                  dataIndex: 'profit',
                                  render: (v: string) => <Text type="success">{v}</Text>
                                }
                              ]}
                            />
                          </ProCard>
                        </Col>
                        <Col xs={24} lg={12}>
                          <ProCard bordered title="亏损最多品种榜">
                            <Table<SymbolTradeStatRow>
                              rowKey="symbol"
                              size="small"
                              dataSource={topLoss}
                              pagination={{ pageSize: 5 }}
                              columns={[
                                { title: '品种', dataIndex: 'symbol' },
                                { title: '交易次数', dataIndex: 'tradeCount' },
                                { title: '手数', dataIndex: 'tradingVolume' },
                                {
                                  title: '亏损 (USD)',
                                  dataIndex: 'profit',
                                  render: (v: string) => <Text type="danger">{v}</Text>
                                }
                              ]}
                            />
                          </ProCard>
                        </Col>
                      </Row>

                      <ProCard bordered title="账户交易排行">
                        <Table<AccountRankRecord>
                          rowKey="accountId"
                          columns={rankColumns}
                          dataSource={accountRanks}
                          pagination={{ pageSize: 10 }}
                        />
                      </ProCard>
                    </Space>
                  )
                },
                {
                  key: 'orderbook',
                  label: (
                    <Space size={6}>
                      <OrderedListOutlined />
                      <span>OrderBook</span>
                      <Tag color="purple">后续版本</Tag>
                    </Space>
                  ),
                  children: (
                    <Alert
                      type="info"
                      showIcon
                      message="OrderBook 深度分析：原型明确标记为「后续版本」"
                      description="依据原型文档《交易管理 / 分析》（ID: 93c1ot），OrderBook（参考 fxssi.com/tools/order-book）计划于后续版本交付，当前保留占位说明。"
                    />
                  )
                }
              ]}
            />
          </ProCard>
        </Spin>
      </Space>
    </PageContainer>
  )
}
