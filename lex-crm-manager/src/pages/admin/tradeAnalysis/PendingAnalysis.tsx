import { ReloadOutlined } from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import { useAccess } from '@umijs/max'
import { Alert, Button, Col, Empty, Progress, Row, Segmented, Select, Space, Spin, Statistic, Table, Tag, Typography } from 'antd'
import Big from 'big.js'
import dayjs from 'dayjs'
import React, { useEffect, useMemo, useState } from 'react'

import { getPendingOrdersSnapshot, type PendingOrder } from '@/services/api/tradeAnalysis/pending'

import { buildOrderBook, type PriceLevel, summarizePending, type SymbolSummary } from './pendingModel'

const { Text } = Typography

type Snapshot =
  | { state: 'loading' | 'error' }
  | ({ state: 'ready'; updated: string } & Awaited<ReturnType<typeof getPendingOrdersSnapshot>>)

function DepthTable({ buy, rows, maxVolume }: { buy: boolean; rows: PriceLevel[]; maxVolume: string }) {
  return (
    <ProCard
      bordered
      title={
        <Text type={buy ? 'success' : 'danger'}>
          {buy ? '买入' : '卖出'} · {rows.length} 档
        </Text>
      }
    >
      <Table<PriceLevel>
        rowKey="price"
        size="small"
        dataSource={rows}
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
        scroll={{ x: 400 }}
        locale={{ emptyText: buy ? '暂无买单' : '暂无卖单' }}
        columns={[
          { title: '价格', dataIndex: 'price', render: (price: string) => <Text type={buy ? 'success' : 'danger'}>{price}</Text> },
          { title: '笔数', dataIndex: 'count', align: 'right' },
          { title: '剩余手数', dataIndex: 'volume', align: 'right' },
          {
            title: '累计手数',
            dataIndex: 'cumulative',
            align: 'right',
            render: (value: string) => (
              <div>
                {value}
                <Progress
                  style={{ display: 'block', lineHeight: 0 }}
                  percent={Number(new Big(value).times(100).div(maxVolume).toFixed(2))}
                  size="small"
                  showInfo={false}
                  strokeColor={buy ? '#52c41a' : '#ff4d4f'}
                />
              </div>
            )
          }
        ]}
      />
    </ProCard>
  )
}

function OrderBook({ orders, row }: { orders: PendingOrder[]; row: SymbolSummary }) {
  const [kind, setKind] = useState<PendingOrder['kind']>(row.stopCount === row.total.count ? 'stop' : 'limit')
  const book = useMemo(() => buildOrderBook(orders, row.symbol, kind), [orders, row.symbol, kind])
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Space wrap>
        <Segmented
          value={kind}
          options={[
            { label: `限价单 (${row.total.count - row.stopCount})`, value: 'limit' },
            { label: `触发单 (${row.stopCount})`, value: 'stop' }
          ]}
          onChange={(value) => setKind(value === 'stop' ? 'stop' : 'limit')}
        />
        <Text type="secondary">
          {kind === 'limit' ? '买价从高到低，卖价从低到高' : '按触发价排列，买价从低到高，卖价从高到低，含 Stop Limit'}
          。深度条按买卖两侧较大的累计手数缩放。
        </Text>
      </Space>
      <Row gutter={[16, 16]} key={kind}>
        <Col xs={24} xl={12}>
          <DepthTable buy rows={book.buys} maxVolume={book.maxVolume} />
        </Col>
        <Col xs={24} xl={12}>
          <DepthTable buy={false} rows={book.sells} maxVolume={book.maxVolume} />
        </Col>
      </Row>
    </Space>
  )
}

export default function PendingAnalysis({ showBook, onShowBook }: { showBook: boolean; onShowBook: () => void }) {
  const access = useAccess()
  const [isSimulate, setIsSimulate] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [snapshot, setSnapshot] = useState<Snapshot>({ state: 'loading' })
  const [symbol, setSymbol] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    getPendingOrdersSnapshot(isSimulate, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSnapshot({ ...data, state: 'ready', updated: dayjs().format('YYYY-MM-DD HH:mm:ss') })
      })
      .catch(() => {
        if (!controller.signal.aborted) setSnapshot({ state: 'error' })
      })
    return () => controller.abort()
  }, [isSimulate, refresh])

  const { symbols, totals } = useMemo(() => summarizePending(snapshot.state === 'ready' ? snapshot.orders : []), [snapshot])
  const selected = symbols.find((row) => row.symbol === symbol) ?? (showBook ? symbols[0] : undefined)
  const stats = selected ?? totals
  const loading = snapshot.state === 'loading'
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Space wrap size={16}>
        <Segmented
          value={isSimulate ? 'demo' : 'real'}
          options={[
            { value: 'real', label: '真实账户' },
            { value: 'demo', label: '模拟账户' }
          ]}
          onChange={(value) => {
            setSnapshot({ state: 'loading' })
            setSymbol(undefined)
            setIsSimulate(value === 'demo')
          }}
        />
        <Select
          aria-label="交易品种"
          style={{ minWidth: 180 }}
          showSearch
          allowClear={!showBook}
          placeholder={showBook ? '选择品种' : '全部品种'}
          value={selected?.symbol}
          onChange={setSymbol}
          options={symbols.map((row) => ({ value: row.symbol, label: row.symbol }))}
        />
        <Button
          icon={<ReloadOutlined />}
          loading={loading}
          onClick={() => {
            setSnapshot({ state: 'loading' })
            setRefresh((count) => count + 1)
          }}
        >
          刷新数据
        </Button>
        {snapshot.state === 'ready' && <Text type="secondary">更新于 {snapshot.updated}</Text>}
      </Space>
      <Text type="secondary">
        仅统计当前权限可见的平台挂单，按未成交手数汇总。包含部分成交订单，不含市价单、持仓止盈止损单和外部市场流动性。
      </Text>
      {loading && (
        <Spin tip="正在读取挂单">
          <div style={{ height: 160 }} />
        </Spin>
      )}
      {snapshot.state === 'error' && <Alert showIcon type="error" message="挂单读取失败或分页期间订单发生变化，请刷新重试。" />}
      {snapshot.state === 'ready' && snapshot.excluded > 0 && (
        <Alert showIcon type="warning" message={`已排除 ${snapshot.excluded} 笔状态、类型、方向、价格或数量异常的记录。`} />
      )}
      {snapshot.state === 'ready' && !symbols.length && <Empty description="暂无有效挂单" />}
      {snapshot.state === 'ready' && symbols.length > 0 && (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={12} md={6}>
              <Statistic title={showBook ? '该品种挂单总笔数（限价 + 触发）' : '挂单笔数'} value={stats.total.count} />
            </Col>
            <Col xs={12} md={6}>
              <Statistic title="剩余总手数" value={stats.total.volume} />
            </Col>
            <Col xs={12} md={6}>
              <Statistic title={`买入剩余手数 · ${stats.BUY.count} 笔`} value={stats.BUY.volume} />
            </Col>
            <Col xs={12} md={6}>
              <Statistic title={`卖出剩余手数 · ${stats.SELL.count} 笔`} value={stats.SELL.volume} />
            </Col>
          </Row>
          {showBook && selected ? (
            <OrderBook key={selected.symbol} orders={snapshot.orders} row={selected} />
          ) : (
            <>
              <ProCard bordered title="品种挂单汇总">
                <Table<SymbolSummary>
                  key={selected?.symbol}
                  rowKey="symbol"
                  size="small"
                  scroll={{ x: 820 }}
                  dataSource={selected ? [selected] : symbols}
                  pagination={{ defaultPageSize: 10, hideOnSinglePage: true }}
                  columns={[
                    { title: '品种', dataIndex: 'symbol' },
                    { title: '买入笔数 / 剩余手数', render: (_, r) => `${r.BUY.count} / ${r.BUY.volume}` },
                    { title: '卖出笔数 / 剩余手数', render: (_, r) => `${r.SELL.count} / ${r.SELL.volume}` },
                    { title: '限价 / 触发 (笔)', render: (_, r) => `${r.total.count - r.stopCount} / ${r.stopCount}` },
                    { title: '剩余总手数', dataIndex: ['total', 'volume'], sorter: (a, b) => new Big(a.total.volume).cmp(b.total.volume) },
                    {
                      title: 'OrderBook',
                      render: (_, r) => (
                        <Button
                          type="link"
                          size="small"
                          onClick={() => {
                            setSymbol(r.symbol)
                            onShowBook()
                          }}
                        >
                          查看深度
                        </Button>
                      )
                    }
                  ]}
                />
              </ProCard>
              {access.canAdmin({ code: 'order:pending' }) && (
                <ProCard bordered title="挂单明细">
                  <Table<PendingOrder>
                    key={selected?.symbol}
                    rowKey="id"
                    size="small"
                    scroll={{ x: 1100 }}
                    dataSource={selected ? snapshot.orders.filter((order) => order.symbol === selected.symbol) : snapshot.orders}
                    pagination={{ defaultPageSize: 10, hideOnSinglePage: true }}
                    columns={[
                      { title: '订单号', dataIndex: 'id' },
                      { title: '品种', dataIndex: 'symbol' },
                      {
                        title: '类型',
                        dataIndex: 'label',
                        render: (label: string, row) => <Tag color={row.side === 'BUY' ? 'green' : 'red'}>{label}</Tag>
                      },
                      { title: '挂单价', dataIndex: 'price' },
                      { title: '剩余手数', dataIndex: 'remaining' },
                      { title: '已成交手数', dataIndex: 'filled' },
                      { title: '创建时间', dataIndex: 'createTime' },
                      { title: '到期时间', dataIndex: 'expirationTime' }
                    ]}
                  />
                </ProCard>
              )}
            </>
          )}
        </>
      )}
    </Space>
  )
}
