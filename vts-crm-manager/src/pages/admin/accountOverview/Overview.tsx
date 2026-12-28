import { ReloadOutlined } from '@ant-design/icons'
import { getLocale } from '@umijs/max'
import { Alert, Button, Card, Col, Empty, Row, Segmented, Space, Spin, Statistic, Table, Tag, Typography } from 'antd'
import dayjs from 'dayjs'
import ReactECharts from 'echarts-for-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { computeAccountOverviewMetrics, type GroupBreakdownRow, safeBig } from '@/pages/admin/customer/parityUtils'
import { getAccountOverviewFeed } from '@/services/api/tradeCore/account'

type TrendPeriod = '7d' | '14d' | '30d'

export default function AccountOverviewPage() {
  const isEn = getLocale() === 'en-US'
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [refreshedAt, setRefreshedAt] = useState<string>('')
  const [accounts, setAccounts] = useState<Account.AccountPageListItem[]>([])
  const [marginCallIds, setMarginCallIds] = useState<string[]>([])
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>('14d')

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const feed = await getAccountOverviewFeed({ pageSize: 500 })
      if (!feed.success) {
        setFailed(true)
      }
      setAccounts(feed.accounts)
      setMarginCallIds(feed.marginCallList.map((item) => String(item.accountId ?? '')))
      setRefreshedAt(dayjs().format('YYYY-MM-DD HH:mm:ss'))
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 60 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [load])

  const metrics = useMemo(
    () => computeAccountOverviewMetrics(accounts, marginCallIds, dayjs().format('YYYY-MM-DD')),
    [accounts, marginCallIds]
  )

  const dailyGrowth = useMemo(() => {
    const daysCount = trendPeriod === '7d' ? 7 : trendPeriod === '30d' ? 30 : 14
    const buckets: Array<{ day: string; realNew: number; demoNew: number; cumulativeBalance: number }> = []
    for (let i = daysCount - 1; i >= 0; i--) {
      const day = dayjs().subtract(i, 'day').format('YYYY-MM-DD')
      let realNew = 0
      let demoNew = 0
      let dayBalance = safeBig('0')
      for (const acc of accounts) {
        if (acc.status === 'CLOSED') continue
        const created = (acc.createTime || '').slice(0, 10)
        if (created === day) {
          if (acc.isSimulate) demoNew += 1
          else realNew += 1
        }
        if (!created || created <= day) {
          dayBalance = dayBalance.plus(safeBig(acc.money))
        }
      }
      buckets.push({ day, realNew, demoNew, cumulativeBalance: Number(dayBalance.toFixed(2)) })
    }
    return buckets
  }, [accounts, trendPeriod])

  const groupColumns = [
    { title: isEn ? 'Account Group' : '账户组', dataIndex: 'groupName', fixed: 'left' as const, width: 180 },
    {
      title: isEn ? 'Type' : '类型',
      dataIndex: 'accountType',
      width: 95,
      render: (val: string) => <Tag color={val === 'DEMO' ? 'blue' : val === 'REAL' ? 'green' : 'purple'}>{val}</Tag>
    },
    { title: isEn ? 'Currency' : '币种', dataIndex: 'currencyUnit', width: 85 },
    { title: isEn ? 'Total' : '账户总数', dataIndex: 'total', align: 'right' as const, width: 95 },
    { title: isEn ? 'Online' : '在线', dataIndex: 'online', align: 'right' as const, width: 80 },
    { title: isEn ? 'Open Pos' : '有持仓', dataIndex: 'withPosition', align: 'right' as const, width: 85 },
    { title: isEn ? 'Stop Out' : '强平', dataIndex: 'stoppedOut', align: 'right' as const, width: 80 },
    { title: isEn ? 'Margin Call' : '追保', dataIndex: 'marginCall', align: 'right' as const, width: 80 },
    { title: isEn ? 'With Asset' : '有资产', dataIndex: 'withAsset', align: 'right' as const, width: 85 },
    { title: isEn ? 'Zero Asset' : '无资产', dataIndex: 'zeroAsset', align: 'right' as const, width: 85 },
    { title: isEn ? 'Expired' : '已到期', dataIndex: 'expired', align: 'right' as const, width: 80 },
    { title: isEn ? 'Disabled' : '已禁用', dataIndex: 'disabled', align: 'right' as const, width: 80 },
    { title: isEn ? 'Total Equity' : '总净资产', dataIndex: 'totalEquity', align: 'right' as const, width: 140 }
  ]

  return (
    <PageContainer
      pageBgColorMode="gray"
      pageTitle={isEn ? 'Account Overview' : '账户概览'}
      subTitle={refreshedAt ? `${isEn ? 'Hourly stats · Updated' : '每小时刷新 · 最近更新'}：${refreshedAt}` : undefined}
    >
      <Spin spinning={loading}>
        {failed && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={isEn ? 'Failed to load account overview metrics' : '加载账户概览数据失败，请重试'}
          />
        )}

        <Row gutter={[12, 12]} className="mb-4">
          <Col xs={24} md={8}>
            <Card
              size="small"
              title={isEn ? 'Total Accounts (excl. Closed)' : '总账户数（不含已注销）'}
              extra={
                <Tag color="processing">
                  +{metrics.todayNewAccounts} {isEn ? 'Today' : '今日'}
                </Tag>
              }
            >
              <Statistic value={metrics.totalActiveAccounts} />
              <Typography.Text type="secondary">
                {isEn ? 'Total Equity:' : '账户总净资产：'} {metrics.totalEquityAll} USD
              </Typography.Text>
            </Card>
          </Col>
          <Col xs={24} md={8}>
            <Card size="small" title={isEn ? 'Real Accounts' : '实盘账户（Real / Contest / Prop）'} extra={<Tag color="green">REAL</Tag>}>
              <Row gutter={[8, 8]}>
                <Col span={12}>
                  <Statistic title={isEn ? 'Count' : '账户数'} value={metrics.realCount} />
                </Col>
                <Col span={12}>
                  <Statistic title={isEn ? 'Total Balance' : '总余额'} value={metrics.realTotalBalance} />
                </Col>
                <Col span={12}>
                  <Statistic title={isEn ? 'Total Equity' : '总净资产'} value={metrics.realTotalEquity} />
                </Col>
                <Col span={12}>
                  <Statistic title={isEn ? 'Total Deposit' : '总存款'} value={metrics.realTotalDeposit} />
                </Col>
              </Row>
            </Card>
          </Col>
          <Col xs={24} md={8}>
            <Card size="small" title={isEn ? 'Demo Accounts' : '模拟账户（Demo）'} extra={<Tag color="blue">DEMO</Tag>}>
              <Row gutter={[8, 8]}>
                <Col span={12}>
                  <Statistic title={isEn ? 'Count' : '账户数'} value={metrics.demoCount} />
                </Col>
                <Col span={12}>
                  <Statistic title={isEn ? 'Total Balance' : '总余额'} value={metrics.demoTotalBalance} />
                </Col>
                <Col span={12}>
                  <Statistic title={isEn ? 'Total Equity' : '总净资产'} value={metrics.demoTotalEquity} />
                </Col>
                <Col span={12}>
                  <Statistic title={isEn ? 'Total Deposit' : '总存款'} value={metrics.demoTotalDeposit} />
                </Col>
              </Row>
            </Card>
          </Col>
        </Row>

        <Card
          size="small"
          className="mb-4"
          title={isEn ? 'Hourly Account Statistics' : '账户统计（每小时刷新）'}
          extra={
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              {isEn ? 'Refresh' : '刷新'}
            </Button>
          }
        >
          <Row gutter={[12, 12]} className="mb-4">
            {[
              { key: 'total', title: isEn ? 'Accounts' : '账户总数', value: metrics.totalActiveAccounts },
              { key: 'online', title: isEn ? 'Online' : '在线账户', value: metrics.onlineCount },
              { key: 'profit', title: isEn ? 'Profitable' : '盈利账户', value: metrics.profitCount },
              { key: 'loss', title: isEn ? 'Loss' : '亏损账户', value: metrics.lossCount },
              { key: 'pos', title: isEn ? 'Open Positions' : '有持仓', value: metrics.withPositionCount },
              { key: 'so', title: isEn ? 'Stop Out' : '强平账户', value: metrics.stoppedOutCount },
              { key: 'mc', title: isEn ? 'Margin Call' : '追保账户', value: metrics.marginCallCount },
              { key: 'eq', title: isEn ? 'Total Equity' : '总净资产 (USD)', value: metrics.totalEquityAll }
            ].map((item) => (
              <Col xs={12} sm={8} md={6} lg={3} key={item.key}>
                <Card size="small">
                  <Statistic title={item.title} value={item.value} />
                </Card>
              </Col>
            ))}
          </Row>

          <Table<GroupBreakdownRow>
            size="small"
            rowKey="groupId"
            scroll={{ x: 'max-content' }}
            dataSource={metrics.groupBreakdown}
            columns={groupColumns}
            pagination={{ pageSize: 10 }}
          />
        </Card>

        <Row gutter={[12, 12]}>
          <Col xs={24} lg={14}>
            <Card
              size="small"
              title={isEn ? 'Account & Capital Trend' : '账户变化与资金趋势'}
              extra={
                <Segmented<TrendPeriod>
                  size="small"
                  value={trendPeriod}
                  onChange={setTrendPeriod}
                  options={[
                    { label: isEn ? '7D' : '近7天', value: '7d' },
                    { label: isEn ? '14D' : '近14天', value: '14d' },
                    { label: isEn ? '30D' : '近30天', value: '30d' }
                  ]}
                />
              }
            >
              {dailyGrowth.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ReactECharts
                  style={{ height: 300 }}
                  notMerge
                  option={{
                    color: ['#2465db', '#009688', '#faad14'],
                    tooltip: { trigger: 'axis' },
                    legend: { bottom: 0 },
                    grid: { top: 24, right: 56, left: 48, bottom: 48 },
                    xAxis: { type: 'category', data: dailyGrowth.map((d) => d.day) },
                    yAxis: [
                      { type: 'value', name: isEn ? 'New' : '新增账户', minInterval: 1 },
                      { type: 'value', name: isEn ? 'Balance' : '累计余额' }
                    ],
                    series: [
                      { name: isEn ? 'New Real' : '新增实盘', type: 'bar', stack: 'new', data: dailyGrowth.map((d) => d.realNew) },
                      { name: isEn ? 'New Demo' : '新增模拟', type: 'bar', stack: 'new', data: dailyGrowth.map((d) => d.demoNew) },
                      {
                        name: isEn ? 'Total Balance' : '总余额',
                        type: 'line',
                        yAxisIndex: 1,
                        smooth: true,
                        data: dailyGrowth.map((d) => d.cumulativeBalance)
                      }
                    ]
                  }}
                />
              )}
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card size="small" title={isEn ? 'Account Ratio Breakdown' : '账户占比（实时）'}>
              <ReactECharts
                style={{ height: 300 }}
                notMerge
                option={{
                  color: ['#2465db', '#52c41a', '#faad14', '#cf1322', '#722ed1'],
                  tooltip: { trigger: 'axis' },
                  grid: { top: 24, right: 24, left: 48, bottom: 32 },
                  xAxis: {
                    type: 'category',
                    data: [
                      isEn ? 'Online' : '在线',
                      isEn ? 'Positions' : '有持仓',
                      isEn ? 'Profit' : '盈利',
                      isEn ? 'Stop Out' : '强平',
                      isEn ? 'Margin Call' : '追保'
                    ]
                  },
                  yAxis: { type: 'value', minInterval: 1 },
                  series: [
                    {
                      name: isEn ? 'Accounts' : '账户数',
                      type: 'bar',
                      barMaxWidth: 36,
                      data: [
                        metrics.onlineCount,
                        metrics.withPositionCount,
                        metrics.profitCount,
                        metrics.stoppedOutCount,
                        metrics.marginCallCount
                      ]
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
