import { BarChartOutlined, ReloadOutlined } from '@ant-design/icons'
import { getLocale } from '@umijs/max'
import { Alert, Button, Card, Col, DatePicker, Drawer, Empty, Progress, Row, Space, Spin, Statistic, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import ReactECharts from 'echarts-for-react'
import { useEffect, useState } from 'react'

import { type CustomerInsights, getCustomerInsights } from '@/services/api/crm/insights'

import { completeTrend, distribution, languageDistribution } from './model'

const zh = {
  title: '客户分析',
  total: '已开户客户',
  verified: '已通过 KYC',
  loginToday: '今日登录',
  loginWeek: '近 7 日登录',
  loginMonth: '近 30 日登录',
  loginHalfYear: '近 180 日登录',
  registrations: '新增注册',
  openingCustomers: '新开账户客户',
  tradingCustomers: '成交客户',
  countries: '注册国家或地区',
  languages: '客户语言',
  note: '仅统计可见且持有 LEX 交易账户的客户。概览和分布为当前快照，按客户去重。登录使用最近登录时间，日期筛选只作用于趋势。',
  trend: '每日客户趋势',
  hint: '同一客户一天内多次开户或成交各计一人。',
  error: '无法加载客户分析，请重试',
  retry: '重新加载',
  other: '其他',
  unknown: '未填写'
}
const en: typeof zh = {
  title: 'Customer insights',
  total: 'Account holders',
  verified: 'KYC verified',
  loginToday: 'Sign-ins today',
  loginWeek: 'Sign-ins · 7 days',
  loginMonth: 'Sign-ins · 30 days',
  loginHalfYear: 'Sign-ins · 180 days',
  registrations: 'New customers',
  openingCustomers: 'Opened an account',
  tradingCustomers: 'Traded',
  countries: 'Registered country or region',
  languages: 'Customer language',
  note: 'Current snapshot of distinct customers with a LEX account you can access. Sign-ins use the last login time. The date range applies only to the trend.',
  trend: 'Daily customers',
  hint: 'Each series counts a customer once per day.',
  error: 'Could not load customer insights.',
  retry: 'Retry',
  other: 'Other',
  unknown: 'Unknown'
}
const tw: typeof zh = {
  title: '客戶分析',
  total: '已開戶客戶',
  verified: '已通過 KYC',
  loginToday: '今日登入',
  loginWeek: '近 7 日登入',
  loginMonth: '近 30 日登入',
  loginHalfYear: '近 180 日登入',
  registrations: '新增註冊',
  openingCustomers: '新開帳戶客戶',
  tradingCustomers: '成交客戶',
  countries: '註冊國家或地區',
  languages: '客戶語言',
  note: '僅統計可見且持有 LEX 交易帳戶的客戶。概覽和分布為目前快照，按客戶去重。登入使用最近登入時間，日期篩選只作用於趨勢。',
  trend: '每日客戶趨勢',
  hint: '同一客戶一天內多次開戶或成交各計一人。',
  error: '無法載入客戶分析，請重試',
  retry: '重新載入',
  other: '其他',
  unknown: '未填寫'
}

export default function Insights() {
  const [open, setOpen] = useState(false)
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().subtract(9, 'day'), dayjs()])
  const [version, reload] = useState(0)
  const [data, setData] = useState<CustomerInsights>()
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const text = getLocale() === 'en-US' ? en : getLocale() === 'zh-TW' ? tw : zh
  useEffect(() => {
    if (!open) return
    let current = true
    setLoading(true)
    setFailed(false)
    setData(undefined)
    getCustomerInsights(range[0].format('YYYY-MM-DD'), range[1].format('YYYY-MM-DD'))
      .then((res) => {
        if (!current) return
        if (res?.success && res.data) setData(res.data)
        else setFailed(true)
      })
      .catch(() => {
        if (current) setFailed(true)
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [open, range, version])
  const trend = data ? completeTrend(range[0], range[1], data.trend) : []
  const languages = data && languageDistribution(data.languages, data.overview.total, getLocale())
  const countries = data && distribution(data.countries, data.overview.total, text.other, text.unknown)
  return (
    <>
      <Button icon={<BarChartOutlined />} onClick={() => setOpen(true)}>
        {text.title}
      </Button>
      <Drawer
        open={open}
        onClose={() => {
          setOpen(false)
          setData(undefined)
        }}
        title={text.title}
        width={920}
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => reload((v) => v + 1)} disabled={loading}>
            {text.retry}
          </Button>
        }
      >
        <Spin spinning={loading}>
          {failed && <Alert type="error" showIcon message={text.error} />}
          {data && (
            <>
              <Typography.Paragraph type="secondary">
                {data.asOf}　{text.note}
              </Typography.Paragraph>
              <Row gutter={[12, 12]}>
                {(['total', 'verified', 'loginToday', 'loginWeek', 'loginMonth', 'loginHalfYear'] as const).map((k) => (
                  <Col xs={12} md={8} key={k}>
                    <Card size="small">
                      <Statistic title={text[k]} value={data.overview[k]} />
                    </Card>
                  </Col>
                ))}
              </Row>
            </>
          )}
          <Card size="small" style={{ margin: '16px 0' }}>
            <Space wrap>
              <Typography.Text strong>{text.trend}</Typography.Text>
              <DatePicker.RangePicker
                allowClear={false}
                value={range}
                disabledDate={(d, info) =>
                  d.isAfter(dayjs(), 'day') || !!(info.from && Math.abs(d.startOf('day').diff(info.from.startOf('day'), 'day')) > 365)
                }
                onChange={(v) => {
                  if (v?.[0] && v[1]) setRange([v[0], v[1]])
                }}
              />
            </Space>
            {data && (
              <>
                <ReactECharts
                  style={{ height: 275 }}
                  notMerge
                  option={{
                    color: ['#2465db', '#009688', '#d98222'],
                    tooltip: { trigger: 'axis' },
                    legend: { bottom: 0 },
                    grid: { top: 25, right: 20, left: 46, bottom: 64 },
                    xAxis: { type: 'category', data: trend.map((v) => v.day) },
                    yAxis: { type: 'value', minInterval: 1 },
                    series: (['registrations', 'openingCustomers', 'tradingCustomers'] as const).map((k) => ({
                      name: text[k],
                      type: 'line',
                      showSymbol: trend.length < 20,
                      data: trend.map((v) => v[k])
                    }))
                  }}
                />
                <Typography.Text type="secondary">{text.hint}</Typography.Text>
              </>
            )}
          </Card>
          {countries && languages && (
            <Row gutter={[12, 12]}>
              {[
                { title: text.countries, rows: countries, color: '#2465db', coverage: '' },
                { title: text.languages, ...languages, color: '#009688' }
              ].map(({ title, rows, color, coverage }) => (
                <Col key={title} xs={24} md={12}>
                  <Card size="small" title={title} extra={coverage && <Typography.Text type="secondary">{coverage}</Typography.Text>}>
                    {rows.length === 0 ? (
                      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
                    ) : (
                      rows.map(({ label, customers, percent }, i) => (
                        <div key={i}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>{label}</span>
                            <span>
                              {customers}　{percent}%
                            </span>
                          </div>
                          <Progress size="small" percent={percent} showInfo={false} strokeColor={color} />
                        </div>
                      ))
                    )}
                  </Card>
                </Col>
              ))}
            </Row>
          )}
        </Spin>
      </Drawer>
    </>
  )
}
