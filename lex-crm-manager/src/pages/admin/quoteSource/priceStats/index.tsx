import { CalculatorOutlined, ReloadOutlined, SyncOutlined } from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import { Alert, Button, Col, Input, message, Modal, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { getPriceStatsList, type PriceAdjustmentBasis, type PriceStatsItem, recalculatePriceStats } from '@/services/api/market/priceStats'

import { computePriceStatisticsFromBars, type DailyPriceBar, selectAdjustmentBasis } from './model'

const { Text } = Typography

const BASIS_LABEL: Record<PriceAdjustmentBasis, { label: string; color: string }> = {
  FORWARD: { label: '前复权', color: 'blue' },
  BACKWARD: { label: '后复权', color: 'cyan' },
  UNADJUSTED: { label: '不复权', color: 'default' }
}

function renderSignedPct(val?: string) {
  if (!val) return '-'
  const num = Number(val)
  const color = num > 0 ? 'var(--color-green)' : num < 0 ? 'var(--color-red)' : undefined
  return <span style={{ color, fontWeight: 500 }}>{num > 0 ? `+${val}%` : `${val}%`}</span>
}

const SAMPLE_BARS_CSV = [
  '2025-01-02,100.00,104.00,99.00,102.00',
  '2025-03-15,102.00,120.00,101.00,118.00',
  '2025-06-20,118.00,119.00,90.00,96.00',
  '2025-12-31,96.00,112.00,95.00,110.00',
  '2026-01-06,110.00,115.00,108.00,114.00'
].join('\n')

export default function PriceStatsPage() {
  const [loading, setLoading] = useState(false)
  const [recalcLoading, setRecalcLoading] = useState(false)
  const [backendNotice, setBackendNotice] = useState<string | null>(null)

  const [items, setItems] = useState<PriceStatsItem[]>([])
  const [keyword, setKeyword] = useState('')
  const [assetClass, setAssetClass] = useState<string>('ALL')
  const [basisFilter, setBasisFilter] = useState<PriceAdjustmentBasis | 'ALL'>('ALL')

  // Interactive calculator modal
  const [calcOpen, setCalcOpen] = useState(false)
  const [calcBarsText, setCalcBarsText] = useState(SAMPLE_BARS_CSV)
  const [calcHasForward, setCalcHasForward] = useState(true)
  const [calcHasBackward, setCalcHasBackward] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getPriceStatsList({
        current: 1,
        size: 200,
        keyword: keyword.trim() || undefined,
        assetClass: assetClass === 'ALL' ? undefined : assetClass,
        adjustmentBasis: basisFilter === 'ALL' ? undefined : basisFilter
      })
      if (res.success && Array.isArray(res.data?.records)) {
        setItems(res.data.records)
        setBackendNotice(null)
      } else {
        setItems([])
        setBackendNotice(
          '价格统计后端接口（/api/trade-market/marketApi/priceStats/*）暂未部署或返回异常。可使用右上角「指标计算器」基于 K 线样本验证 52W / ATH / 区间涨跌幅与最大回撤公式。'
        )
      }
    } finally {
      setLoading(false)
    }
  }, [keyword, assetClass, basisFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleRecalculate = async () => {
    setRecalcLoading(true)
    try {
      const res = await recalculatePriceStats()
      if (!res?.success || typeof res.data !== 'number' || !Number.isInteger(res.data) || res.data <= 0) {
        message.error(res?.msg || '触发重算失败：后端接口未响应成功')
        return
      }
      message.success(`已根据日 K 线重算 ${res.data} 个品种的不复权统计`)
      await loadData()
    } finally {
      setRecalcLoading(false)
    }
  }

  const parsedCalcResult = useMemo(() => {
    const bars: DailyPriceBar[] = calcBarsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [date, open, high, low, close] = line.split(',').map((s) => s.trim())
        return { date, open, high, low, close }
      })
      .filter((b) => Boolean(b.date && b.close))

    const basis = selectAdjustmentBasis({
      hasForwardAdjusted: calcHasForward,
      hasBackwardAdjusted: calcHasBackward
    })

    return {
      basis,
      stats: computePriceStatisticsFromBars(bars, 2),
      barCount: bars.length
    }
  }, [calcBarsText, calcHasForward, calcHasBackward])

  const columns: ColumnsType<PriceStatsItem> = [
    {
      title: '品种',
      dataIndex: 'symbol',
      width: 130,
      fixed: 'left',
      render: (sym: string, record) => (
        <Space direction="vertical" size={0}>
          <Text strong>{sym}</Text>
          {record.assetClass && <Tag>{record.assetClass}</Tag>}
        </Space>
      )
    },
    {
      title: '复权口径',
      dataIndex: 'adjustmentBasis',
      width: 100,
      render: (b: PriceAdjustmentBasis) => <Tag color={BASIS_LABEL[b]?.color}>{BASIS_LABEL[b]?.label || b}</Tag>
    },
    { title: '日开 / 前收', key: 'openPrev', width: 150, render: (_, r) => `${r.todayOpen} / ${r.prevClose}` },
    { title: '日最高 / 最低', key: 'todayHL', width: 160, render: (_, r) => `${r.todayHigh} / ${r.todayLow}` },
    {
      title: '今日量 / Tick',
      key: 'volTick',
      width: 150,
      render: (_, r) => (r.adjustmentBasis === 'UNADJUSTED' ? '-' : `${r.todayVolume} / ${r.todayTicks}`)
    },
    {
      title: '日涨跌 / 涨幅',
      key: 'todayChg',
      width: 150,
      render: (_, r) => (
        <Space size={4}>
          <span>{r.todayChange}</span>
          {renderSignedPct(r.todayChangePct)}
        </Space>
      )
    },
    { title: '日振幅', dataIndex: 'todayAmplitudePct', width: 100, render: (v: string) => `${v}%` },
    {
      title: '昨结价(期货)',
      dataIndex: 'prevSettlement',
      width: 115,
      render: (v?: string, r?: PriceStatsItem) => (r?.assetClass === 'FUTURES' ? v || '-' : '-')
    },
    { title: '52周最高 / 最低', key: 'w52', width: 170, render: (_, r) => `${r.high52W} / ${r.low52W}` },
    { title: '历史最高 / 最低', key: 'ath', width: 170, render: (_, r) => `${r.allTimeHigh} / ${r.allTimeLow}` },
    { title: '近5日', dataIndex: 'return5D', width: 95, render: renderSignedPct },
    { title: '近1月', dataIndex: 'return1M', width: 95, render: renderSignedPct },
    { title: '近6月', dataIndex: 'return6M', width: 95, render: renderSignedPct },
    { title: '近1年', dataIndex: 'return1Y', width: 95, render: renderSignedPct },
    { title: '近5年', dataIndex: 'return5Y', width: 95, render: renderSignedPct },
    { title: '上市至今', dataIndex: 'returnSinceListing', width: 100, render: renderSignedPct },
    { title: '年初至今(YTD)', dataIndex: 'returnYTD', width: 115, render: renderSignedPct },
    {
      title: '最大跌幅',
      dataIndex: 'maxDrawdownPct',
      width: 110,
      fixed: 'right',
      render: (v: string) => <Text type="danger">{v}%</Text>
    }
  ]

  return (
    <PageContainer pageTitle="价格统计" subTitle="品种日内行情、52周/历史极值、多周期涨跌幅与最大跌幅统计">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {backendNotice && <Alert type="warning" showIcon message="后端 Wave-3 接口状态提示" description={backendNotice} />}

        <Alert
          type="info"
          showIcon
          message="价格统计口径"
          description="重算使用已保存的不复权日 K 线，按各品种最后一个有行情的交易日统计，历史极值及区间收益限于已有日线。日线不含成交量与 Tick 数，复权数据保持原值。"
        />

        <ProCard
          bordered
          title="品种价格统计表"
          extra={
            <Space wrap>
              <Input.Search
                allowClear
                placeholder="搜索品种代码"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onSearch={() => loadData()}
                style={{ width: 200 }}
              />
              <Select
                value={assetClass}
                onChange={setAssetClass}
                style={{ width: 130 }}
                options={[
                  { label: '全部类别', value: 'ALL' },
                  { label: 'FOREX', value: 'FOREX' },
                  { label: 'CFD', value: 'CFD' },
                  { label: 'FUTURES', value: 'FUTURES' },
                  { label: 'STOCK', value: 'STOCK' },
                  { label: 'CRYPTO', value: 'CRYPTO' }
                ]}
              />
              <Select
                value={basisFilter}
                onChange={setBasisFilter}
                style={{ width: 120 }}
                options={[
                  { label: '全部复权', value: 'ALL' },
                  { label: '前复权', value: 'FORWARD' },
                  { label: '后复权', value: 'BACKWARD' },
                  { label: '不复权', value: 'UNADJUSTED' }
                ]}
              />
              <Button icon={<CalculatorOutlined />} onClick={() => setCalcOpen(true)}>
                指标计算器
              </Button>
              <Button icon={<SyncOutlined />} loading={recalcLoading} onClick={handleRecalculate}>
                触发重算
              </Button>
              <Button icon={<ReloadOutlined />} loading={loading} onClick={loadData}>
                刷新
              </Button>
            </Space>
          }
        >
          <Table<PriceStatsItem>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={items}
            scroll={{ x: 2200 }}
            pagination={{ pageSize: 15, showTotal: (t) => `共 ${t} 个品种` }}
          />
        </ProCard>
      </Space>

      {/* 价格统计指标计算器 Modal */}
      <Modal
        title="价格统计指标本地校验计算器（big.js）"
        open={calcOpen}
        onCancel={() => setCalcOpen(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setCalcOpen(false)}>
            关闭
          </Button>
        ]}
        width={820}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space>
            <Text>模拟复权数据可用性：</Text>
            <Select
              value={calcHasForward ? 'FWD' : calcHasBackward ? 'BWD' : 'NONE'}
              style={{ width: 220 }}
              onChange={(v) => {
                setCalcHasForward(v === 'FWD')
                setCalcHasBackward(v === 'BWD')
              }}
              options={[
                { label: '存在前复权（选前复权）', value: 'FWD' },
                { label: '仅存在后复权（选后复权）', value: 'BWD' },
                { label: '无复权数据（选不复权）', value: 'NONE' }
              ]}
            />
            <Tag color={BASIS_LABEL[parsedCalcResult.basis].color}>当前选用：{BASIS_LABEL[parsedCalcResult.basis].label}</Tag>
          </Space>

          <Input.TextArea
            rows={5}
            value={calcBarsText}
            onChange={(e) => setCalcBarsText(e.target.value)}
            placeholder="每行格式：YYYY-MM-DD,open,high,low,close"
          />

          <Row gutter={12}>
            <Col span={6}>
              <Statistic title="今日涨跌幅" value={parsedCalcResult.stats.todayChangePct} suffix="%" />
            </Col>
            <Col span={6}>
              <Statistic title="今日振幅" value={parsedCalcResult.stats.todayAmplitudePct} suffix="%" />
            </Col>
            <Col span={6}>
              <Statistic title="52W 高 / 低" value={`${parsedCalcResult.stats.high52W} / ${parsedCalcResult.stats.low52W}`} />
            </Col>
            <Col span={6}>
              <Statistic title="ATH / ATL" value={`${parsedCalcResult.stats.allTimeHigh} / ${parsedCalcResult.stats.allTimeLow}`} />
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={6}>
              <Statistic title="近 5 日" value={parsedCalcResult.stats.return5D} suffix="%" />
            </Col>
            <Col span={6}>
              <Statistic title="近 1 月" value={parsedCalcResult.stats.return1M} suffix="%" />
            </Col>
            <Col span={6}>
              <Statistic title="年初至今 (YTD)" value={parsedCalcResult.stats.returnYTD} suffix="%" />
            </Col>
            <Col span={6}>
              <Statistic
                title="最大跌幅"
                value={parsedCalcResult.stats.maxDrawdown.maxDrawdownPct}
                suffix="%"
                valueStyle={{ color: 'var(--color-red)' }}
              />
            </Col>
          </Row>
        </Space>
      </Modal>
    </PageContainer>
  )
}
