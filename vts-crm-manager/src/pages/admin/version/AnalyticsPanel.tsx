import { getLocale } from '@umijs/max'
import { Alert, Card, Col, Empty, Row, Segmented, Statistic, Typography } from 'antd'
import * as echarts from 'echarts'
import ReactECharts from 'echarts-for-react'
import { useMemo, useState } from 'react'

import { buildDeterministicVersionAnalytics } from '@/services/api/version'

import { aggregateVersionCoverage, buildUpdateProgressSeries, computeVersionRates, type VersionAnalyticsRange } from './model'

type AnalyticsPanelProps = {
  versions: readonly Version.VersionItem[]
  focusVersion?: Version.VersionItem
  compact?: boolean
}

const COPY = {
  'zh-CN': {
    overviewTitle: '更新概览',
    updateRate: '更新率',
    crossRate: '跨版本更新率',
    updatedDevices: '已更新设备数',
    totalDevices: '目标客户端总设备数',
    coverageTitle: '各版本覆盖率（Top 9 + 其他）',
    progressTitle: '用户更新进度',
    other: '其他',
    range24h: '近24小时',
    range7d: '近7天',
    range30d: '近30天',
    rangeAll: '全部',
    devicesAxis: '设备数',
    cumulativeSeries: '累计更新设备',
    intervalSeries: '区间新增更新',
    estimatedNote: '当前基于已发布版本列表生成统计视图；接入客户端遥测接口后将自动展示实时设备分布。'
  },
  'zh-TW': {
    overviewTitle: '更新概覽',
    updateRate: '更新率',
    crossRate: '跨版本更新率',
    updatedDevices: '已更新裝置數',
    totalDevices: '目標用戶端總裝置數',
    coverageTitle: '各版本覆蓋率（Top 9 + 其他）',
    progressTitle: '用戶更新進度',
    other: '其他',
    range24h: '近24小時',
    range7d: '近7天',
    range30d: '近30天',
    rangeAll: '全部',
    devicesAxis: '裝置數',
    cumulativeSeries: '累計更新裝置',
    intervalSeries: '區間新增更新',
    estimatedNote: '目前基於已發佈版本列表產生統計視圖；接入用戶端遙測介面後將自動顯示即時裝置分佈。'
  },
  'en-US': {
    overviewTitle: 'Update Overview',
    updateRate: 'Update Rate',
    crossRate: 'Cross-Version Rate',
    updatedDevices: 'Updated Devices',
    totalDevices: 'Total Client Devices',
    coverageTitle: 'Version Coverage (Top 9 + Other)',
    progressTitle: 'User Update Progress',
    other: 'Other',
    range24h: '24h',
    range7d: '7d',
    range30d: '30d',
    rangeAll: 'All',
    devicesAxis: 'Devices',
    cumulativeSeries: 'Cumulative Updated',
    intervalSeries: 'Period New Updates',
    estimatedNote: 'Derived from published version records; live telemetry will replace estimates once connected.'
  }
} as const

export default function AnalyticsPanel({ versions, focusVersion, compact = false }: AnalyticsPanelProps) {
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const [range, setRange] = useState<VersionAnalyticsRange>('7d')

  const analytics = useMemo(() => buildDeterministicVersionAnalytics(versions, focusVersion), [versions, focusVersion])
  const rates = useMemo(
    () => computeVersionRates(analytics.totalDevices, analytics.updatedDevices, analytics.crossVersionUpdatedDevices),
    [analytics]
  )
  const coverageSlices = useMemo(() => aggregateVersionCoverage(analytics.coverage, 9, t.other), [analytics.coverage, t.other])
  const progressSeries = useMemo(() => buildUpdateProgressSeries(analytics.progressEvents, range), [analytics.progressEvents, range])

  const pieOption = useMemo(
    () => ({
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c} ({d}%)'
      },
      legend: {
        orient: 'vertical',
        right: 8,
        top: 'middle',
        type: 'scroll',
        textStyle: { fontSize: 12 }
      },
      series: [
        {
          name: t.coverageTitle,
          type: 'pie',
          radius: ['42%', '72%'],
          center: ['36%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 6,
            borderColor: '#ffffff',
            borderWidth: 2
          },
          label: {
            show: false
          },
          emphasis: {
            label: {
              show: true,
              fontSize: 13,
              fontWeight: 'bold'
            }
          },
          data: coverageSlices.map((item) => ({
            name: item.name,
            value: item.value
          }))
        }
      ]
    }),
    [coverageSlices, t.coverageTitle]
  )

  const areaOption = useMemo(
    () => ({
      tooltip: {
        trigger: 'axis'
      },
      grid: {
        left: 48,
        right: 20,
        top: 24,
        bottom: 32
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: progressSeries.labels,
        axisLabel: { fontSize: 11 }
      },
      yAxis: {
        type: 'value',
        name: t.devicesAxis,
        nameTextStyle: { fontSize: 11 }
      },
      series: [
        {
          name: t.cumulativeSeries,
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { width: 2.5, color: '#2563eb' },
          itemStyle: { color: '#2563eb' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(37, 99, 235, 0.35)' },
              { offset: 1, color: 'rgba(37, 99, 235, 0.02)' }
            ])
          },
          data: progressSeries.cumulativeCounts
        }
      ]
    }),
    [progressSeries, t.cumulativeSeries, t.devicesAxis]
  )

  const chartHeight = compact ? 220 : 260

  return (
    <div className="space-y-4">
      {analytics.isEstimated && <Alert type="info" showIcon message={t.estimatedNote} />}

      <Row gutter={[12, 12]}>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title={t.updateRate} value={rates.updateRatePct} suffix="%" precision={2} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title={t.crossRate} value={rates.crossVersionRatePct} suffix="%" precision={2} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title={t.updatedDevices} value={analytics.updatedDevices} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title={t.totalDevices} value={analytics.totalDevices} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={10}>
          <Card size="small" title={<Typography.Text strong>{t.coverageTitle}</Typography.Text>}>
            {coverageSlices.length > 0 ? (
              <ReactECharts option={pieOption} style={{ height: chartHeight }} notMerge lazyUpdate />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={14}>
          <Card
            size="small"
            title={<Typography.Text strong>{t.progressTitle}</Typography.Text>}
            extra={
              <Segmented
                size="small"
                value={range}
                onChange={(val) => setRange(val as VersionAnalyticsRange)}
                options={[
                  { label: t.range24h, value: '24h' },
                  { label: t.range7d, value: '7d' },
                  { label: t.range30d, value: '30d' },
                  { label: t.rangeAll, value: 'all' }
                ]}
              />
            }
          >
            {progressSeries.labels.length > 0 ? (
              <ReactECharts option={areaOption} style={{ height: chartHeight }} notMerge lazyUpdate />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  )
}
