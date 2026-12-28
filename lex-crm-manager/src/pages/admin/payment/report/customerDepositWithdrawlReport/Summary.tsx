import { useRequest } from 'ahooks'
import { Alert, Button, Card, Col, Empty, Row, Select, Space, Spin, Statistic, Table, Typography } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useState } from 'react'

import { type FundingQuery, fundingSummary } from '@/services/api/payment/report/funding'

import { bands, breakdown, creditSummary, net, series } from './analysis'
import { useLabels } from './labels'

export default function Summary({ query }: { query: FundingQuery }) {
  const t = useLabels()
  const [selected, setSelected] = useState<string>()
  const { data, loading, refresh } = useRequest(() => fundingSummary(query), { refreshDeps: [query] })
  if (loading) return <Spin className="block py-12" />
  if (!data?.success || !data.data)
    return <Alert type="error" message={t('failed')} action={<Button onClick={refresh}>{t('retry')}</Button>} />
  const report = data.data
  const currencies = Array.from(new Set(report.totals.map((row) => row.currency)))
  const currency = selected && currencies.includes(selected) ? selected : currencies[0]
  if (!currency) return <Empty />
  const deposit = report.totals.find((row) => row.currency === currency && row.direction === 'deposit')
  const withdrawal = report.totals.find((row) => row.currency === currency && row.direction === 'withdrawal')
  const credit = creditSummary(report, currency)
  const points = series(report, currency, query)
  const inflow = breakdown(report, currency, 'deposit')
  const outflow = breakdown(report, currency, 'withdrawal')
  const kpiCards = [
    { key: 'totalNet', title: t('totalNet'), value: net(deposit?.lifetime, withdrawal?.lifetime) },
    { key: 'totalDeposit', title: t('totalDeposit'), value: deposit?.lifetime ?? '0' },
    { key: 'totalWithdrawal', title: t('totalWithdrawal'), value: withdrawal?.lifetime ?? '0' },
    {
      key: 'totalCredit',
      title: t('totalCredit'),
      value: credit.creditNetTotal,
      sub: `${t('creditIn')} ${credit.creditInTotal} / ${t('creditOut')} ${credit.creditOutTotal}`
    },
    { key: 'todayDeposit', title: t('todayDeposit'), value: deposit?.today ?? '0' },
    { key: 'todayWithdrawal', title: t('todayWithdrawal'), value: withdrawal?.today ?? '0' },
    {
      key: 'todayCredit',
      title: t('todayCredit'),
      value: credit.creditNetToday,
      sub: `${t('creditIn')} ${credit.creditInToday} / ${t('creditOut')} ${credit.creditOutToday}`
    }
  ]
  const tooltip = { trigger: 'axis', renderMode: 'richText' }
  const plot = {
    tooltip,
    color: ['#168885', '#ed8a41', '#5470c6', '#9b76d3'],
    grid: { left: 8, right: 20, top: 60, bottom: 50, containLabel: true },
    legend: { type: 'scroll' },
    xAxis: { type: 'category', data: points.dates },
    yAxis: { type: 'value' },
    dataZoom: [{ type: 'slider', startValue: Math.max(0, points.dates.length - 10), endValue: points.dates.length - 1, height: 15 }]
  }
  const charts = [
    {
      title: t('amount'),
      option: {
        ...plot,
        series: [
          { type: 'bar', name: t('deposit'), data: points.deposit.map((row) => row.amount) },
          { type: 'bar', name: t('withdrawal'), data: points.withdrawal.map((row) => row.amount) },
          { type: 'line', name: t('net'), data: points.net }
        ]
      }
    },
    {
      title: t('numbers'),
      option: {
        ...plot,
        series: (['orders', 'customers'] as const).flatMap((metric) =>
          (['deposit', 'withdrawal'] as const).map((direction) => ({
            type: 'bar',
            name: t(direction) + ' · ' + t(metric),
            data: points[direction].map((row) => row[metric])
          }))
        )
      }
    },
    {
      title: t('average'),
      option: {
        ...plot,
        series: (['deposit', 'withdrawal'] as const).map((direction) => ({
          type: 'line',
          name: t(direction),
          data: points[direction].map((row) => row.average)
        }))
      }
    },
    {
      title: t('distribution') + ' (%)',
      option: {
        ...plot,
        dataZoom: [],
        xAxis: { type: 'category', data: bands, axisLabel: { rotate: 35, interval: 0 } },
        yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
        series: [inflow, outflow].map((item, i) => ({
          type: 'bar',
          name: t(i ? 'withdrawal' : 'deposit'),
          data: item.distribution,
          label: { show: true, position: 'top', formatter: ({ data }: { data: { count: number } }) => data.count || '' }
        }))
      }
    },
    ...[inflow, outflow].map((item, i) => ({
      title: t(i ? 'withdrawal' : 'deposit') + ' · ' + t('share'),
      option: item.shares.length
        ? {
            tooltip: { renderMode: 'richText', formatter: '{b}  {c}  ({d}%)' },
            legend: { type: 'scroll', bottom: 0 },
            series: [{ type: 'pie', radius: ['40%', '65%'], label: { formatter: '{b}  {d}%' }, data: item.shares }]
          }
        : null
    }))
  ]

  return (
    <Space direction="vertical" className="w-full" size="middle">
      <Card
        size="small"
        title={
          <Space>
            {t('currency')}
            <Select value={currency} onChange={setSelected} options={currencies.map((value) => ({ value }))} />
          </Space>
        }
      >
        <Row gutter={[12, 12]} className="mb-4">
          {kpiCards.map((item) => (
            <Col xs={12} sm={8} lg={6} xl={4} key={item.key}>
              <Card size="small" bodyStyle={{ padding: '10px 12px' }}>
                <Statistic title={item.title} value={item.value} suffix={currency} valueStyle={{ fontSize: 16 }} />
                {item.sub && (
                  <Typography.Text type="secondary" className="text-xs block mt-1">
                    {item.sub}
                  </Typography.Text>
                )}
              </Card>
            </Col>
          ))}
        </Row>
        <Table
          size="small"
          pagination={false}
          rowKey="label"
          scroll={{ x: 650 }}
          columns={['label', 'deposit', 'withdrawal', 'net'].map((key, i) => ({
            dataIndex: key,
            title: [currency, t('deposit'), t('withdrawal'), t('net')][i],
            align: i ? 'right' : 'left'
          }))}
          dataSource={(['lifetime', 'today', 'amount'] as const).map((field) => ({
            label: t(field === 'amount' ? 'selected' : field),
            deposit: deposit?.[field] ?? '0',
            withdrawal: withdrawal?.[field] ?? '0',
            net: net(deposit?.[field], withdrawal?.[field])
          }))}
        />
        <Space wrap size="large" className="mt-3">
          {[deposit, withdrawal].map((row, i) => (
            <Typography.Text key={i}>
              {t(i ? 'withdrawal' : 'deposit')} · {t('orders')} {row?.orders || 0} · {t('customers')} {row?.customers || 0}
            </Typography.Text>
          ))}
        </Space>
      </Card>
      <Row gutter={[16, 16]}>
        {charts.map(({ title, option }) => (
          <Col xs={24} xl={12} key={title}>
            <Card size="small" title={title}>
              {option ? <ReactECharts notMerge option={option} style={{ height: 300 }} /> : <Empty />}
            </Card>
          </Col>
        ))}
      </Row>
    </Space>
  )
}
