import { FormattedMessage } from '@umijs/max'
import { Alert, Empty, Table } from 'antd'
import { useEffect, useState } from 'react'

import { tradeRecordTimestamp, tradeSecondTicks } from '@/pages/admin/quoteSource/model'
import { getSymbolPrice } from '@/services/api/quoteSource'

type Props = { info: { symbol?: string; createTime?: string } }

export default function CloseQuotePrice({ info: { symbol, createTime } }: Props) {
  const queryTime = tradeRecordTimestamp(createTime)
  const [rows, setRows] = useState<QuoteSource.SymbolPriceItem[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!symbol || queryTime === undefined) return
    let active = true
    setLoading(true)
    setError('')
    setRows([])
    getSymbolPrice({ symbol, queryTime })
      .then((res) => {
        if (!active) return
        if (!res.success || !Array.isArray(res.data?.records)) throw new Error()
        setRows(tradeSecondTicks(res.data.records, queryTime))
      })
      .catch(() => {
        if (active) setError('读取成交时段的 Tick 归档失败')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [symbol, queryTime])

  if (!symbol || queryTime === undefined) return <Empty description="成交记录缺少品种或时间，无法查询报价" />
  if (error) return <Alert type="error" message={error} />
  return (
    <>
      <Alert type="info" message="以下为成交记录创建当秒的归档行情，仅供参考，无法确认下单时使用的具体报价。" />
      <Table<QuoteSource.SymbolPriceItem>
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={rows}
        locale={{ emptyText: '该秒无归档报价' }}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        scroll={{ x: 540 }}
        columns={[
          {
            title: '时间 (UTC+8)',
            dataIndex: 'timestamp',
            render: (value: number) => new Date(value + 8 * 3600000).toISOString().slice(11, 23)
          },
          { title: <FormattedMessage id="mt.bidPrice" />, dataIndex: 'bid' },
          { title: <FormattedMessage id="mt.askPrice" />, dataIndex: 'ask' },
          { title: '行情源', dataIndex: 'quoteSourceCode' }
        ]}
      />
    </>
  )
}
