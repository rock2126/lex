import { ReloadOutlined } from '@ant-design/icons'
import { getLocale } from '@umijs/max'
import { Alert, Button, Card, Col, Empty, Progress, Row, Segmented, Space, Spin, Table } from 'antd'
import Big from 'big.js'
import ReactECharts from 'echarts-for-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import {
  accountCountryLabel,
  bucketAssetDistribution,
  bucketPnlDistribution,
  bucketRoiDistribution,
  calculateRoiPercent,
  safeBig
} from '@/pages/admin/customer/parityUtils'
import { getAccountOverviewFeed } from '@/services/api/tradeCore/account'

type ScopeMode = 'all' | 'online'

export default function AccountDistributionPage() {
  const isEn = getLocale() === 'en-US'
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [accounts, setAccounts] = useState<Account.AccountPageListItem[]>([])
  const [scope, setScope] = useState<ScopeMode>('all')
  const [assetMetric, setAssetMetric] = useState<'equity' | 'deposit'>('equity')

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const feed = await getAccountOverviewFeed({ pageSize: 500 })
      if (!feed.success) setFailed(true)
      setAccounts(feed.accounts.filter((a) => a.status !== 'CLOSED'))
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => (scope === 'online' ? accounts.filter((a) => Boolean(a.online)) : accounts), [accounts, scope])

  const distributions = useMemo(() => {
    const assetValues: string[] = []
    const roiValues: string[] = []
    const pnlValues: string[] = []
    const groupCounts = new Map<string, number>()
    const countryCounts = new Map<string, number>()

    for (const acc of filtered) {
      const bal = safeBig(acc.money)
      const pnl = safeBig(acc.totalProfitLoss)
      const eq = acc.equity !== undefined && acc.equity !== null ? safeBig(acc.equity) : bal.plus(pnl)
      const dep = safeBig(acc.totalDeposit ?? acc.money)
      const wd = safeBig(acc.totalWithdrawal ?? '0')
      const totalPnl = safeBig(acc.totalProfit ?? acc.totalProfitLoss)

      assetValues.push((assetMetric === 'equity' ? eq : dep).toFixed(2))
      roiValues.push(calculateRoiPercent(eq.toFixed(2), dep.toFixed(2), wd.toFixed(2)))
      pnlValues.push(totalPnl.toFixed(2))

      const groupLabel = acc.groupName || acc.groupCode || (isEn ? 'Default' : '默认组')
      groupCounts.set(groupLabel, (groupCounts.get(groupLabel) || 0) + 1)

      const countryLabel = accountCountryLabel(acc, isEn)
      countryCounts.set(countryLabel, (countryCounts.get(countryLabel) || 0) + 1)
    }

    const total = filtered.length
    const groupSeries = Array.from(groupCounts, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
    const countrySeries = Array.from(countryCounts, ([country, count]) => ({
      country,
      count,
      percent: total > 0 ? Number(new Big(count).times(100).div(total).toFixed(2)) : 0
    })).sort((a, b) => b.count - a.count)

    return {
      assetBuckets: bucketAssetDistribution(assetValues),
      roiBuckets: bucketRoiDistribution(roiValues),
      pnlBuckets: bucketPnlDistribution(pnlValues),
      groupSeries,
      countrySeries
    }
  }, [filtered, assetMetric, isEn])

  return (
    <PageContainer pageBgColorMode="gray" pageTitle={isEn ? 'Account Distribution' : '账户分布'}>
      <Spin spinning={loading}>
        {failed && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={isEn ? 'Failed to load account distribution' : '加载账户分布数据失败，请重试'}
          />
        )}

        <Card size="small" className="mb-4">
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Segmented<ScopeMode>
              value={scope}
              onChange={setScope}
              options={[
                { label: isEn ? `All Accounts (${accounts.length})` : `所有账户（${accounts.length}）`, value: 'all' },
                { label: isEn ? 'Online Accounts' : '在线账户', value: 'online' }
              ]}
            />
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              {isEn ? 'Refresh' : '刷新'}
            </Button>
          </Space>
        </Card>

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
                style={{ height: 290 }}
                notMerge
                option={{
                  color: ['#2465db'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 20, right: 20, left: 48, bottom: 40 },
                  xAxis: { type: 'category', data: distributions.assetBuckets.map((b) => b.label) },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Accounts' : '账户数',
                      type: 'bar',
                      barMaxWidth: 36,
                      data: distributions.assetBuckets.map((b) => b.count)
                    }
                  ]
                }}
              />
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card size="small" title={isEn ? 'Account Group Distribution' : '交易组分布'}>
              {distributions.groupSeries.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ReactECharts
                  style={{ height: 290 }}
                  notMerge
                  option={{
                    color: ['#2465db', '#009688', '#faad14', '#722ed1', '#eb2f96', '#13c2c2', '#fa541c'],
                    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
                    legend: { bottom: 0, type: 'scroll' },
                    series: [
                      {
                        type: 'pie',
                        radius: ['42%', '70%'],
                        center: ['50%', '44%'],
                        label: { formatter: '{b}: {d}%' },
                        data: distributions.groupSeries
                      }
                    ]
                  }}
                />
              )}
            </Card>
          </Col>
        </Row>

        <Row gutter={[12, 12]} className="mb-4">
          <Col xs={24} lg={12}>
            <Card size="small" title={isEn ? 'ROI Distribution (8 Tiers)' : '收益率分布（8 档）'}>
              <ReactECharts
                style={{ height: 280 }}
                notMerge
                option={{
                  color: ['#009688'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 20, right: 20, left: 48, bottom: 40 },
                  xAxis: {
                    type: 'category',
                    data: distributions.roiBuckets.map((b) => b.label),
                    axisLabel: { interval: 0, rotate: 20 }
                  },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Accounts' : '账户数',
                      type: 'bar',
                      barMaxWidth: 32,
                      data: distributions.roiBuckets.map((b) => b.count)
                    }
                  ]
                }}
              />
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card size="small" title={isEn ? 'PnL Distribution (8 Tiers, USD)' : '收益分布（8 档 USD）'}>
              <ReactECharts
                style={{ height: 280 }}
                notMerge
                option={{
                  color: ['#d98222'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 20, right: 20, left: 48, bottom: 40 },
                  xAxis: {
                    type: 'category',
                    data: distributions.pnlBuckets.map((b) => b.label),
                    axisLabel: { interval: 0, rotate: 20 }
                  },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Accounts' : '账户数',
                      type: 'bar',
                      barMaxWidth: 32,
                      data: distributions.pnlBuckets.map((b) => b.count)
                    }
                  ]
                }}
              />
            </Card>
          </Col>
        </Row>

        <Row gutter={[12, 12]}>
          <Col xs={24} lg={14}>
            <Card size="small" title={isEn ? 'Account IP Country / Region (Last Sign-in)' : '账户 IP 所在国家 / 地区分布（最近登录）'}>
              {distributions.countrySeries.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ReactECharts
                  style={{ height: 300 }}
                  notMerge
                  option={{
                    color: ['#597ef7'],
                    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
                    grid: { top: 16, right: 32, left: 100, bottom: 28 },
                    xAxis: { type: 'value', minInterval: 1 },
                    yAxis: {
                      type: 'category',
                      inverse: true,
                      data: distributions.countrySeries.slice(0, 12).map((c) => c.country)
                    },
                    series: [
                      {
                        name: isEn ? 'Accounts' : '账户数',
                        type: 'bar',
                        barMaxWidth: 22,
                        data: distributions.countrySeries.slice(0, 12).map((c) => c.count)
                      }
                    ]
                  }}
                />
              )}
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card size="small" title={isEn ? 'Country / Region Share' : '国家 / 地区占比'}>
              <Table
                size="small"
                rowKey="country"
                pagination={{ pageSize: 8 }}
                dataSource={distributions.countrySeries}
                columns={[
                  { title: isEn ? 'Country / Region' : '国家 / 地区', dataIndex: 'country' },
                  { title: isEn ? 'Accounts' : '账户数', dataIndex: 'count', align: 'right', width: 90 },
                  {
                    title: isEn ? 'Share' : '占比',
                    dataIndex: 'percent',
                    width: 140,
                    render: (percent: number) => (
                      <Space size={6}>
                        <Progress size="small" percent={percent} showInfo={false} style={{ width: 70, margin: 0 }} />
                        <span>{percent}%</span>
                      </Space>
                    )
                  }
                ]}
              />
            </Card>
          </Col>
        </Row>
      </Spin>
    </PageContainer>
  )
}
