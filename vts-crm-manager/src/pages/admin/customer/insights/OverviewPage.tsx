import { ReloadOutlined } from '@ant-design/icons'
import { getLocale } from '@umijs/max'
import { Alert, Button, Card, Col, DatePicker, Empty, InputNumber, Row, Segmented, Select, Space, Spin, Statistic, Typography } from 'antd'
import Big from 'big.js'
import dayjs, { type Dayjs } from 'dayjs'
import ReactECharts from 'echarts-for-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { type CustomerInsights, getCustomerInsights, getCustomerSampleList } from '@/services/api/crm/insights'

import {
  bucketAssetDistribution,
  bucketPnlDistribution,
  bucketRoiDistribution,
  bucketTenureDistribution,
  calculateRoiPercent,
  DEFAULT_HNW_THRESHOLD_USD,
  isHighNetWorth,
  safeBig
} from '../parityUtils'
import { completeTrend } from './model'

type PeriodPreset = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'custom'

export default function CustomerOverviewPage() {
  const isEn = getLocale() === 'en-US'
  const [period, setPeriod] = useState<PeriodPreset>('day')
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().subtract(9, 'day'), dayjs()])
  const [brokerFilter, setBrokerFilter] = useState<string[]>([])
  const [assetMetric, setAssetMetric] = useState<'equity' | 'deposit'>('equity')
  const [hnwThreshold, setHnwThreshold] = useState<string>(DEFAULT_HNW_THRESHOLD_USD)
  const [insights, setInsights] = useState<CustomerInsights>()
  const [clients, setClients] = useState<Customer.ListItem[]>([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const start = range[0].format('YYYY-MM-DD')
      const end = range[1].format('YYYY-MM-DD')
      const brokerParam = brokerFilter.length === 1 ? brokerFilter[0] : undefined
      const [insightsRes, sampleRes] = await Promise.all([
        getCustomerInsights(start, end, { broker: brokerParam }),
        getCustomerSampleList({ current: 1, size: 300, broker: brokerParam })
      ])
      if (insightsRes?.success && insightsRes.data) {
        setInsights(insightsRes.data)
      } else {
        setFailed(true)
      }
      if (sampleRes?.success && Array.isArray(sampleRes.data?.records)) {
        setClients(sampleRes.data.records)
      } else {
        setClients([])
      }
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [range, brokerFilter])

  useEffect(() => {
    load()
  }, [load])

  const brokerOptions = useMemo(() => {
    const names = new Set<string>()
    for (const c of clients) {
      const b = c.profile?.brokerName || c.groupName
      if (b) names.add(b)
    }
    return Array.from(names).map((v) => ({ label: v, value: v }))
  }, [clients])

  const filteredClients = useMemo(() => {
    if (brokerFilter.length === 0) return clients
    const set = new Set(brokerFilter)
    return clients.filter((c) => set.has(c.profile?.brokerName || c.groupName || ''))
  }, [clients, brokerFilter])

  const derivedMetrics = useMemo(() => {
    let depositClients = 0
    let hnwClients = 0
    let positiveEquityClients = 0
    let zeroEquityClients = 0
    const assetValues: string[] = []
    const roiValues: string[] = []
    const pnlValues: string[] = []
    const createTimes: string[] = []

    for (const client of filteredClients) {
      const count = client.accountCount
      const equity = safeBig(count?.availableBalance ?? 0)
      const deposit = safeBig(count?.totalDeposit ?? 0)
      const withdrawal = safeBig(count?.totalWithdrawal ?? 0)
      const pnl = safeBig(count?.totalProfitLoss ?? 0)

      if (deposit.gt(0)) depositClients += 1
      if (isHighNetWorth(equity.toFixed(2), hnwThreshold)) hnwClients += 1
      if (equity.gt(0)) positiveEquityClients += 1
      else zeroEquityClients += 1

      assetValues.push((assetMetric === 'equity' ? equity : deposit).toFixed(2))
      roiValues.push(calculateRoiPercent(equity.toFixed(2), deposit.toFixed(2), withdrawal.toFixed(2)))
      pnlValues.push(pnl.toFixed(2))
      const created = client.userInfo?.createTime || client.createTime
      if (created) createTimes.push(created)
    }

    return {
      depositClients,
      hnwClients,
      positiveEquityClients,
      zeroEquityClients,
      assetBuckets: bucketAssetDistribution(assetValues),
      roiBuckets: bucketRoiDistribution(roiValues),
      pnlBuckets: bucketPnlDistribution(pnlValues),
      tenureBuckets: bucketTenureDistribution(createTimes)
    }
  }, [filteredClients, hnwThreshold, assetMetric])

  const trend = useMemo(() => (insights ? completeTrend(range[0], range[1], insights.trend) : []), [insights, range])

  const newRegistrationsInPeriod = useMemo(() => trend.reduce((sum, item) => sum + item.registrations, 0), [trend])
  const newOpeningsInPeriod = useMemo(() => trend.reduce((sum, item) => sum + item.openingCustomers, 0), [trend])

  const handlePeriodChange = (next: PeriodPreset) => {
    setPeriod(next)
    const today = dayjs()
    if (next === 'day') setRange([today.subtract(9, 'day'), today])
    else if (next === 'week') setRange([today.subtract(69, 'day'), today])
    else if (next === 'month') setRange([today.subtract(180, 'day'), today])
    else if (next === 'quarter') setRange([today.subtract(270, 'day'), today])
    else if (next === 'year') setRange([today.subtract(364, 'day'), today])
  }

  return (
    <PageContainer
      pageBgColorMode="gray"
      pageTitle={isEn ? 'Customer Overview' : '客户概览'}
      subTitle={insights?.asOf ? `${isEn ? 'As of' : '统计时间'}：${insights.asOf}` : undefined}
    >
      <Spin spinning={loading}>
        {failed && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={isEn ? 'Failed to load customer overview metrics' : '加载客户概览数据失败，请重试'}
          />
        )}

        <Card size="small" className="mb-4">
          <Space wrap align="center" style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space wrap>
              <Segmented<PeriodPreset>
                value={period}
                onChange={(val) => handlePeriodChange(val)}
                options={[
                  { label: isEn ? 'Daily' : '按日', value: 'day' },
                  { label: isEn ? 'Weekly' : '按周', value: 'week' },
                  { label: isEn ? 'Monthly' : '按月', value: 'month' },
                  { label: isEn ? 'Quarterly' : '按季', value: 'quarter' },
                  { label: isEn ? 'Yearly' : '按年', value: 'year' },
                  { label: isEn ? 'Custom' : '自定义', value: 'custom' }
                ]}
              />
              <DatePicker.RangePicker
                allowClear={false}
                value={range}
                disabledDate={(d, info) =>
                  d.isAfter(dayjs(), 'day') || !!(info.from && Math.abs(d.startOf('day').diff(info.from.startOf('day'), 'day')) > 365)
                }
                onChange={(v) => {
                  if (v?.[0] && v[1]) {
                    setPeriod('custom')
                    setRange([v[0], v[1]])
                  }
                }}
              />
              <Select
                mode="multiple"
                allowClear
                style={{ minWidth: 200 }}
                placeholder={isEn ? 'Filter brokers' : '按关联券商/客户组筛选'}
                options={brokerOptions}
                value={brokerFilter}
                onChange={setBrokerFilter}
              />
            </Space>
            <Space>
              <Typography.Text type="secondary">{isEn ? 'HNW Threshold (USD):' : '高净值阈值 (USD)：'}</Typography.Text>
              <InputNumber<string>
                stringMode
                min="0"
                step="1000"
                value={hnwThreshold}
                onChange={(v) => {
                  if (v !== null && v !== undefined && /^\d+(?:\.\d{0,2})?$/.test(String(v))) {
                    setHnwThreshold(new Big(v).toFixed(0))
                  }
                }}
                style={{ width: 120 }}
              />
              <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
                {isEn ? 'Refresh' : '刷新'}
              </Button>
            </Space>
          </Space>
        </Card>

        <Row gutter={[12, 12]} className="mb-4">
          {[
            { key: 'total', title: isEn ? 'Total Customers' : '总客户数', value: insights?.overview.total ?? 0 },
            { key: 'newReg', title: isEn ? 'New Customers' : '新增客户数', value: newRegistrationsInPeriod },
            { key: 'deposit', title: isEn ? 'Deposit Customers' : '存款客户数', value: derivedMetrics.depositClients },
            { key: 'active', title: isEn ? 'Active (180d)' : '活跃客户数（近180天）', value: insights?.overview.loginHalfYear ?? 0 },
            { key: 'openings', title: isEn ? 'New Openings' : '新增开户客户数', value: newOpeningsInPeriod },
            {
              key: 'hnw',
              title: isEn ? `HNW (> ${hnwThreshold} USD)` : `高净值客户（>${hnwThreshold} USD）`,
              value: derivedMetrics.hnwClients
            },
            { key: 'posEq', title: isEn ? 'Equity > 0' : '净值 > 0 客户', value: derivedMetrics.positiveEquityClients },
            { key: 'zeroEq', title: isEn ? 'Equity = 0' : '净值为 0 客户', value: derivedMetrics.zeroEquityClients },
            { key: 'dau', title: 'DAU（日活）', value: insights?.overview.loginToday ?? 0 },
            { key: 'wau', title: 'WAU（周活）', value: insights?.overview.loginWeek ?? 0 },
            { key: 'mau', title: 'MAU（月活）', value: insights?.overview.loginMonth ?? 0 },
            { key: 'kyc', title: isEn ? 'KYC Verified' : '已通过 KYC', value: insights?.overview.verified ?? 0 }
          ].map((kpi) => (
            <Col xs={12} sm={8} md={6} lg={4} key={kpi.key}>
              <Card size="small">
                <Statistic title={kpi.title} value={kpi.value} />
              </Card>
            </Col>
          ))}
        </Row>

        <Row gutter={[12, 12]} className="mb-4">
          <Col xs={24} lg={16}>
            <Card size="small" title={isEn ? 'Customer Daily Trend' : '客户变化趋势'}>
              {trend.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ReactECharts
                  style={{ height: 300 }}
                  notMerge
                  option={{
                    color: ['#2465db', '#009688', '#d98222'],
                    tooltip: { trigger: 'axis' },
                    legend: { bottom: 0 },
                    grid: { top: 24, right: 20, left: 48, bottom: 48 },
                    xAxis: { type: 'category', data: trend.map((v) => v.day) },
                    yAxis: { type: 'value', minInterval: 1 },
                    series: [
                      {
                        name: isEn ? 'New Customers' : '新增客户',
                        type: 'line',
                        smooth: true,
                        data: trend.map((v) => v.registrations)
                      },
                      {
                        name: isEn ? 'Opened Account' : '新开账户客户',
                        type: 'line',
                        smooth: true,
                        data: trend.map((v) => v.openingCustomers)
                      },
                      {
                        name: isEn ? 'Trading Customers' : '成交客户',
                        type: 'line',
                        smooth: true,
                        data: trend.map((v) => v.tradingCustomers)
                      }
                    ]
                  }}
                />
              )}
            </Card>
          </Col>
          <Col xs={24} lg={8}>
            <Card size="small" title={isEn ? 'Activity (DAU / WAU / MAU)' : '活跃度（DAU / WAU / MAU）'}>
              <ReactECharts
                style={{ height: 300 }}
                notMerge
                option={{
                  color: ['#2465db', '#13c2c2', '#722ed1'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 24, right: 20, left: 48, bottom: 32 },
                  xAxis: { type: 'category', data: ['DAU', 'WAU', 'MAU', '180D'] },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Distinct Customers' : '去重客户数',
                      type: 'bar',
                      barMaxWidth: 42,
                      data: [
                        insights?.overview.loginToday ?? 0,
                        insights?.overview.loginWeek ?? 0,
                        insights?.overview.loginMonth ?? 0,
                        insights?.overview.loginHalfYear ?? 0
                      ]
                    }
                  ]
                }}
              />
            </Card>
          </Col>
        </Row>

        <Row gutter={[12, 12]} className="mb-4">
          <Col xs={24} lg={12}>
            <Card
              size="small"
              title={isEn ? 'Asset Distribution (7 Tiers, USD)' : '资产分布（7 档 USD）'}
              extra={
                <Segmented<'equity' | 'deposit'>
                  size="small"
                  value={assetMetric}
                  onChange={setAssetMetric}
                  options={[
                    { label: isEn ? 'Net Equity' : '按净资产', value: 'equity' },
                    { label: isEn ? 'Total Deposit' : '按存款总额', value: 'deposit' }
                  ]}
                />
              }
            >
              <ReactECharts
                style={{ height: 280 }}
                notMerge
                option={{
                  color: ['#2465db'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 20, right: 20, left: 48, bottom: 40 },
                  xAxis: { type: 'category', data: derivedMetrics.assetBuckets.map((b) => b.label) },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Customers' : '客户数',
                      type: 'bar',
                      barMaxWidth: 36,
                      data: derivedMetrics.assetBuckets.map((b) => b.count)
                    }
                  ]
                }}
              />
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card size="small" title={isEn ? 'ROI Distribution (8 Tiers)' : '收益率分布（8 档）'}>
              <ReactECharts
                style={{ height: 280 }}
                notMerge
                option={{
                  color: ['#009688'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 20, right: 20, left: 48, bottom: 40 },
                  xAxis: { type: 'category', data: derivedMetrics.roiBuckets.map((b) => b.label), axisLabel: { interval: 0, rotate: 20 } },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Customers' : '客户数',
                      type: 'bar',
                      barMaxWidth: 32,
                      data: derivedMetrics.roiBuckets.map((b) => b.count)
                    }
                  ]
                }}
              />
            </Card>
          </Col>
        </Row>

        <Row gutter={[12, 12]}>
          <Col xs={24} lg={12}>
            <Card size="small" title={isEn ? 'PnL Distribution (8 Tiers, USD)' : '收益分布（8 档 USD）'}>
              <ReactECharts
                style={{ height: 280 }}
                notMerge
                option={{
                  color: ['#d98222'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 20, right: 20, left: 48, bottom: 40 },
                  xAxis: { type: 'category', data: derivedMetrics.pnlBuckets.map((b) => b.label), axisLabel: { interval: 0, rotate: 20 } },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Customers' : '客户数',
                      type: 'bar',
                      barMaxWidth: 32,
                      data: derivedMetrics.pnlBuckets.map((b) => b.count)
                    }
                  ]
                }}
              />
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card size="small" title={isEn ? 'Active Customer Registration Tenure' : '活跃客户注册时间分布'}>
              <ReactECharts
                style={{ height: 280 }}
                notMerge
                option={{
                  color: ['#597ef7'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 20, right: 20, left: 48, bottom: 40 },
                  xAxis: {
                    type: 'category',
                    data: derivedMetrics.tenureBuckets.map((b) => b.label),
                    axisLabel: { interval: 0, rotate: 20 }
                  },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Customers' : '客户数',
                      type: 'bar',
                      barMaxWidth: 32,
                      data: derivedMetrics.tenureBuckets.map((b) => b.count)
                    }
                  ]
                }}
              />
            </Card>
          </Col>
        </Row>
      </Spin>
    </PageContainer>
  )
}
