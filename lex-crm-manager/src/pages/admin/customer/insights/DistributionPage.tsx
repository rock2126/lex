import { ReloadOutlined } from '@ant-design/icons'
import { getLocale } from '@umijs/max'
import { Alert, Button, Card, Col, Empty, Progress, Row, Segmented, Space, Spin, Table, Typography } from 'antd'
import dayjs from 'dayjs'
import ReactECharts from 'echarts-for-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { type CustomerInsights, getCustomerInsights, getCustomerSampleList } from '@/services/api/crm/insights'

import { distribution, languageDistribution } from './model'

type ScopeMode = 'all' | 'online'

const ONLINE_WINDOW_MINUTES = 30

function inferLoginDevice(source?: string): 'PC' | 'Web' | 'App-Android' | 'App-iOS' {
  const s = (source || '').toLowerCase()
  if (s.includes('ios') || s.includes('iphone') || s.includes('apple')) return 'App-iOS'
  if (s.includes('android')) return 'App-Android'
  if (s.includes('pc') || s.includes('desktop') || s.includes('manager')) return 'PC'
  return 'Web'
}

export default function CustomerDistributionPage() {
  const locale = getLocale()
  const isEn = locale === 'en-US'
  const [scope, setScope] = useState<ScopeMode>('all')
  const [insights, setInsights] = useState<CustomerInsights>()
  const [clients, setClients] = useState<Customer.ListItem[]>([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const start = dayjs().subtract(30, 'day').format('YYYY-MM-DD')
      const end = dayjs().format('YYYY-MM-DD')
      const [insightsRes, sampleRes] = await Promise.all([
        getCustomerInsights(start, end),
        getCustomerSampleList({ current: 1, size: 300 })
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
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const activeClients = useMemo(() => {
    if (scope === 'all') return clients
    const cutoff = dayjs().subtract(ONLINE_WINDOW_MINUTES, 'minute')
    return clients.filter((c) => {
      const last = c.userInfo?.lastLoginTime
      return Boolean(last && dayjs(last).isAfter(cutoff))
    })
  }, [clients, scope])

  const countryRows = useMemo(() => {
    const otherLabel = isEn ? 'Other' : '其他'
    const unknownLabel = isEn ? 'Unknown' : '未填写'
    if (scope === 'all' && insights && insights.overview.total > 0) {
      return distribution(insights.countries, insights.overview.total, otherLabel, unknownLabel)
    }
    const counts = new Map<string, number>()
    for (const c of activeClients) {
      const key = c.country || c.userInfo?.lastLoginAddress || unknownLabel
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    const raw = Array.from(counts, ([label, customers]) => ({ label, customers })).sort((a, b) => b.customers - a.customers)
    return distribution(raw, activeClients.length, otherLabel, unknownLabel)
  }, [scope, insights, activeClients, isEn])

  const languages = useMemo(() => {
    if (scope === 'all' && insights) {
      return languageDistribution(insights.languages, insights.overview.total, locale)
    }
    const counts = new Map<string, number>()
    for (const c of activeClients) {
      const key = c.userInfo?.language?.trim()
      if (key) counts.set(key, (counts.get(key) || 0) + 1)
    }
    const raw = Array.from(counts, ([label, customers]) => ({ label, customers })).sort((a, b) => b.customers - a.customers)
    return languageDistribution(raw, activeClients.length, locale)
  }, [scope, insights, activeClients, locale])

  const deviceData = useMemo(() => {
    const buckets: Record<'PC' | 'Web' | 'App-Android' | 'App-iOS', number> = {
      PC: 0,
      Web: 0,
      'App-Android': 0,
      'App-iOS': 0
    }
    for (const c of activeClients) {
      buckets[inferLoginDevice(c.registrationSource)] += 1
    }
    return Object.entries(buckets).map(([name, value]) => ({ name, value }))
  }, [activeClients])

  return (
    <PageContainer
      pageBgColorMode="gray"
      pageTitle={isEn ? 'Customer Distribution' : '客户分布'}
      subTitle={insights?.asOf ? `${isEn ? 'As of' : '统计时间'}：${insights.asOf}` : undefined}
    >
      <Spin spinning={loading}>
        {failed && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={isEn ? 'Failed to load customer distribution' : '加载客户分布数据失败，请重试'}
          />
        )}

        <Card size="small" className="mb-4">
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space>
              <Segmented<ScopeMode>
                value={scope}
                onChange={setScope}
                options={[
                  { label: isEn ? 'All Customers' : '所有客户', value: 'all' },
                  { label: isEn ? 'Online Customers' : '在线客户', value: 'online' }
                ]}
              />
              <Typography.Text type="secondary">
                {isEn
                  ? 'Geographic breakdown derived from registered country and last login IP.'
                  : '按客户注册国家与最近登录 IP 汇总分布，支持切换所有客户 / 在线客户。'}
              </Typography.Text>
            </Space>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              {isEn ? 'Refresh' : '刷新'}
            </Button>
          </Space>
        </Card>

        <Row gutter={[12, 12]} className="mb-4">
          <Col xs={24} lg={14}>
            <Card size="small" title={isEn ? 'Customer Country / Region Breakdown' : '客户 IP 所在国家 / 地区分布'}>
              {countryRows.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ReactECharts
                  style={{ height: 340 }}
                  notMerge
                  option={{
                    color: ['#2465db'],
                    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
                    grid: { top: 16, right: 32, left: 100, bottom: 28 },
                    xAxis: { type: 'value', minInterval: 1 },
                    yAxis: {
                      type: 'category',
                      inverse: true,
                      data: countryRows.map((r) => r.label)
                    },
                    series: [
                      {
                        name: isEn ? 'Customers' : '客户数',
                        type: 'bar',
                        barMaxWidth: 22,
                        data: countryRows.map((r) => r.customers)
                      }
                    ]
                  }}
                />
              )}
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card size="small" title={isEn ? 'Top Countries / Regions' : '国家 / 地区占比明细'}>
              <Table
                size="small"
                pagination={false}
                rowKey="label"
                dataSource={countryRows}
                columns={[
                  { title: isEn ? 'Country / Region' : '国家 / 地区', dataIndex: 'label' },
                  { title: isEn ? 'Customers' : '客户数', dataIndex: 'customers', align: 'right', width: 90 },
                  {
                    title: isEn ? 'Share' : '占比',
                    dataIndex: 'percent',
                    width: 140,
                    render: (percent: number) => (
                      <Space size={6} style={{ width: '100%' }}>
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

        <Row gutter={[12, 12]}>
          <Col xs={24} lg={12}>
            <Card size="small" title={isEn ? 'Login Device Distribution' : '登录设备分布'}>
              {deviceData.every((d) => d.value === 0) ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ReactECharts
                  style={{ height: 300 }}
                  notMerge
                  option={{
                    color: ['#2465db', '#009688', '#faad14', '#722ed1'],
                    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
                    legend: { bottom: 0 },
                    series: [
                      {
                        type: 'pie',
                        radius: ['42%', '70%'],
                        center: ['50%', '45%'],
                        label: { formatter: '{b}: {d}%' },
                        data: deviceData
                      }
                    ]
                  }}
                />
              )}
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card
              size="small"
              title={isEn ? 'Language Distribution' : '语言分布'}
              extra={<Typography.Text type="secondary">{languages.coverage}</Typography.Text>}
            >
              {languages.rows.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ReactECharts
                  style={{ height: 300 }}
                  notMerge
                  option={{
                    color: ['#2465db', '#13c2c2', '#52c41a', '#faad14', '#eb2f96', '#722ed1', '#fa8c16', '#2f54eb'],
                    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
                    legend: { bottom: 0 },
                    series: [
                      {
                        type: 'pie',
                        radius: ['42%', '70%'],
                        center: ['50%', '45%'],
                        label: { formatter: '{b}: {d}%' },
                        data: languages.rows.map((item) => ({ name: item.label, value: item.customers }))
                      }
                    ]
                  }}
                />
              )}
            </Card>
          </Col>
        </Row>
      </Spin>
    </PageContainer>
  )
}
