import { ReloadOutlined } from '@ant-design/icons'
import { useParams } from '@umijs/max'
import { Alert, Button, Card, Col, Empty, Row, Space, Spin, Statistic, Table, Tag } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { computeExposureBySymbol, type ExposureSymbolRow, safeBig } from '@/pages/admin/customer/parityUtils'
import { getBgaOrderPage } from '@/services/api/tradeCore/order'

type Props = {
  initialValues?: Account.AccountPageListItem
  active?: boolean
}

export default function AccountExposureTab({ initialValues: account, active }: Props) {
  const { id } = useParams()
  const accountId = account?.id || id
  const [positions, setPositions] = useState<Order.BgaOrderPageListItem[]>([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    setFailed(false)
    try {
      const res = await getBgaOrderPage({
        accountId,
        status: 'BAG',
        current: 1,
        size: 200
      })
      if (res?.success) {
        setPositions(res.data?.records || [])
      } else {
        setFailed(true)
      }
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [accountId])

  useEffect(() => {
    if (active) {
      load()
    }
  }, [active, load])

  const summary = useMemo(() => computeExposureBySymbol(positions), [positions])

  if (!active) return null

  return (
    <Spin spinning={loading}>
      <Space direction="vertical" style={{ width: '100%' }} size={16}>
        {failed && <Alert type="error" showIcon message="加载当前账户持仓敞口失败，请重试" />}

        <Row gutter={[12, 12]}>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Statistic title="涉险品种数" value={summary.rows.length} />
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Statistic title="持仓总笔数" value={summary.totalPositions} />
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Statistic title="总敞口价值 (USD)" value={summary.totalUsdValue} />
            </Card>
          </Col>
        </Row>

        <Card
          size="small"
          title="分品种净敞口明细"
          extra={
            <Button size="small" icon={<ReloadOutlined />} onClick={load} loading={loading}>
              刷新
            </Button>
          }
        >
          <Table<ExposureSymbolRow>
            size="small"
            rowKey="symbol"
            pagination={false}
            dataSource={summary.rows}
            columns={[
              { title: '资产 / 品种', dataIndex: 'symbol', width: 130 },
              { title: '多头手数', dataIndex: 'buyVolume', align: 'right', width: 110 },
              { title: '空头手数', dataIndex: 'sellVolume', align: 'right', width: 110 },
              {
                title: '净持仓量',
                dataIndex: 'netVolume',
                align: 'right',
                width: 120,
                render: (val: string) => {
                  const num = safeBig(val)
                  return <Tag color={num.gt(0) ? 'green' : num.lt(0) ? 'red' : 'default'}>{num.gt(0) ? `+${val}` : val}</Tag>
                }
              },
              { title: '加权均价 / 汇率', dataIndex: 'avgRate', align: 'right', width: 140 },
              { title: '价值 (USD)', dataIndex: 'usdValue', align: 'right', width: 140 },
              { title: '持仓数', dataIndex: 'positionCount', align: 'right', width: 90 }
            ]}
            summary={() =>
              summary.rows.length > 0 ? (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}>
                    <strong>总计</strong>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={1} />
                  <Table.Summary.Cell index={2} />
                  <Table.Summary.Cell index={3} />
                  <Table.Summary.Cell index={4} />
                  <Table.Summary.Cell index={5} align="right">
                    <strong>{summary.totalUsdValue}</strong>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={6} align="right">
                    <strong>{summary.totalPositions}</strong>
                  </Table.Summary.Cell>
                </Table.Summary.Row>
              ) : null
            }
          />
        </Card>

        <Card size="small" title="品种敞口价值分布 (USD)">
          {summary.rows.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前无持仓敞口" />
          ) : (
            <ReactECharts
              style={{ height: 260 }}
              notMerge
              option={{
                color: ['#2465db'],
                tooltip: { trigger: 'axis' },
                grid: { top: 20, right: 20, left: 60, bottom: 32 },
                xAxis: { type: 'category', data: summary.rows.map((r) => r.symbol) },
                yAxis: { type: 'value' },
                series: [
                  {
                    name: '敞口价值 (USD)',
                    type: 'bar',
                    barMaxWidth: 36,
                    data: summary.rows.map((r) => Number(r.usdValue))
                  }
                ]
              }}
            />
          )}
        </Card>
      </Space>
    </Spin>
  )
}
