import { DeleteOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { useIntl } from '@umijs/max'
import { Alert, Button, InputNumber, Modal, Popconfirm, Space, Switch, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs from 'dayjs'
import React, { useCallback, useMemo, useState } from 'react'

import { type KlineRecord, type ProofreadIssue, proofreadKlines, proofreadTicks, type TickRecord } from '../model'

type ProofreadModalProps =
  | {
      mode: 'tick'
      open: boolean
      symbol: string
      records: TickRecord[]
      onClose: () => void
      onDeleteIndices?: (indices: number[]) => void
    }
  | {
      mode: 'kline'
      open: boolean
      symbol: string
      timeframe: string
      records: KlineRecord[]
      onClose: () => void
      onDeleteIndices: (indices: number[]) => void
    }

type IssueRow = {
  key: string
  index: number
  ruleCode: number
  timestamp: number
  reason: string
  summary: string
}

export default function ProofreadModal(props: ProofreadModalProps) {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [gapThreshold, setGapThreshold] = useState<number>(10)
  const [allowNegativePrice, setAllowNegativePrice] = useState(false)
  const [scanned, setScanned] = useState(false)

  const issueRows: IssueRow[] = useMemo(() => {
    if (!scanned) return []
    if (props.mode === 'tick') {
      const issues: ProofreadIssue<TickRecord>[] = proofreadTicks(props.records, {
        allowNegativePrice,
        gapThresholdPercent: gapThreshold,
        mode: 'scan'
      })
      return issues
        .map((item, idx) => ({
          key: `${item.index}_${item.ruleCode}_${idx}`,
          index: item.index,
          ruleCode: item.ruleCode,
          timestamp: item.record.timestamp,
          reason: zh ? item.reasonZh : item.reasonEn,
          summary: `Bid=${item.record.bid}, Ask=${item.record.ask}, Last=${item.record.last}`
        }))
        .sort((a, b) => b.timestamp - a.timestamp)
    }

    const issues: ProofreadIssue<KlineRecord>[] = proofreadKlines(props.records, {
      allowNegativePrice,
      gapThresholdPercent: gapThreshold,
      mode: 'scan'
    })
    return issues
      .map((item, idx) => ({
        key: `${item.index}_${item.ruleCode}_${idx}`,
        index: item.index,
        ruleCode: item.ruleCode,
        timestamp: item.record.klineTime,
        reason: zh ? item.reasonZh : item.reasonEn,
        summary: `O=${item.record.open}, H=${item.record.high}, L=${item.record.low}, C=${item.record.close}`
      }))
      .sort((a, b) => b.timestamp - a.timestamp)
  }, [props, scanned, allowNegativePrice, gapThreshold, zh])

  const uniqueBadIndices = useMemo(() => Array.from(new Set(issueRows.map((r) => r.index))), [issueRows])

  const columns: ColumnsType<IssueRow> = [
    {
      title: t('规则', 'Rule'),
      dataIndex: 'ruleCode',
      width: 90,
      render: (code: number) => <Tag color="red">{t(`错误 ${code}`, `Rule ${code}`)}</Tag>
    },
    {
      title: t('时间', 'Timestamp'),
      dataIndex: 'timestamp',
      width: 195,
      render: (ts: number) => dayjs(ts).format(props.mode === 'tick' ? 'YYYY-MM-DD HH:mm:ss.SSS' : 'YYYY-MM-DD HH:mm:ss')
    },
    {
      title: t('数据摘要', 'Snapshot'),
      dataIndex: 'summary',
      width: 240
    },
    {
      title: t('问题描述', 'Issue'),
      dataIndex: 'reason'
    },
    {
      title: t('操作', 'Action'),
      key: 'action',
      width: 90,
      render: (_v, row) => (
        <Popconfirm
          title={t('确定要删除该条错误数据吗？', 'Delete this invalid record?')}
          onConfirm={() => props.onDeleteIndices?.([row.index])}
        >
          <a className="text-red-500 text-xs">{t('删除', 'Delete')}</a>
        </Popconfirm>
      )
    }
  ]

  return (
    <Modal
      title={
        <span className="inline-flex items-center gap-2">
          <SafetyCertificateOutlined />
          {props.mode === 'tick'
            ? t(`Tick 数据校对（6 条规则） - ${props.symbol}`, `Tick Proofread (6 Rules) - ${props.symbol}`)
            : t(
                `历史 K 线校对（6 条规则） - ${props.symbol} (${props.timeframe})`,
                `Historical K-line Proofread (6 Rules) - ${props.symbol} (${props.timeframe})`
              )}
        </span>
      }
      open={props.open}
      width={880}
      onCancel={props.onClose}
      footer={
        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-500">
            {t(
              `已加载 ${props.records.length} 条记录，扫描到 ${issueRows.length} 个问题`,
              `Loaded ${props.records.length} rows, found ${issueRows.length} issues`
            )}
          </span>
          <Space>
            {props.onDeleteIndices && uniqueBadIndices.length > 0 && (
              <Popconfirm
                title={t(`确定要删除所有 ${uniqueBadIndices.length} 条错误数据吗？`, `Delete all ${uniqueBadIndices.length} invalid rows?`)}
                onConfirm={() => props.onDeleteIndices?.(uniqueBadIndices)}
              >
                <Button danger icon={<DeleteOutlined />}>
                  {t(`删除所有错误数据 (${uniqueBadIndices.length})`, `Delete All Invalid (${uniqueBadIndices.length})`)}
                </Button>
              </Popconfirm>
            )}
            <Button onClick={props.onClose}>{t('关闭', 'Close')}</Button>
          </Space>
        </div>
      }
    >
      <Alert
        type="info"
        showIcon
        className="mb-3"
        message={
          props.mode === 'tick'
            ? t(
                '校对规则：1.时间倒序 2.负价格 3.零价格 4.负成交量/额 5.买价<卖价(负点差) 6.相邻最新价跳空超 N%',
                'Rules: 1.Out-of-order time 2.Negative price 3.Zero price 4.Negative volume/turnover 5.Negative spread (Ask<Bid) 6.Adjacent last gap > N%'
              )
            : t(
                '校对规则：1.时间<=上根 2.High/Low包络非法 3.负OHLC 4.零OHLC 5.负成交量/额 6.相邻K线跳空超 N%',
                'Rules: 1.Time<=prev 2.High/Low envelope invalid 3.Negative OHLC 4.Zero OHLC 5.Negative volume/turnover 6.Prev close to open gap > N%'
              )
        }
      />

      <div className="flex flex-wrap items-center gap-4 mb-4">
        <Space>
          <span className="text-xs text-gray-600">{t('跳空阈值 (%)', 'Gap Threshold (%)')}:</span>
          <InputNumber size="small" min={0.1} max={1000} step={1} value={gapThreshold} onChange={(v) => setGapThreshold(Number(v || 10))} />
        </Space>
        <Space>
          <span className="text-xs text-gray-600">{t('允许负价格品种', 'Allow Negative Prices')}:</span>
          <Switch size="small" checked={allowNegativePrice} onChange={setAllowNegativePrice} />
        </Space>
        <Button type="primary" size="small" onClick={() => setScanned(true)}>
          {t('开始校对', 'Start Proofread')}
        </Button>
      </div>

      <Table<IssueRow>
        rowKey="key"
        size="small"
        columns={props.onDeleteIndices ? columns : columns.filter((column) => column.key !== 'action')}
        dataSource={issueRows}
        pagination={{ pageSize: 10 }}
        locale={{
          emptyText: scanned
            ? t('未发现异常数据', 'No data issues found')
            : t('请点击“开始校对”扫描当前数据集', 'Click "Start Proofread" to scan current dataset')
        }}
      />
    </Modal>
  )
}
