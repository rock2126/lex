import {
  DeleteOutlined,
  DownloadOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  UploadOutlined
} from '@ant-design/icons'
import { useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Alert, Button, DatePicker, Form, Input, message as antdMessage, Modal, Popconfirm, Select, Space, Table, Tabs, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import Big from 'big.js'
import dayjs from 'dayjs'
import { observer } from 'mobx-react'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance, StandardTableRef } from '@/components/Admin/StandardTable'
import { useStores } from '@/context/mobxProvider'
import { getSymbolPrice, mutateSymbolTicks } from '@/services/api/quoteSource'
import { getSymbolPageList } from '@/services/api/tradeCore/symbol'

import { triggerCsvDownload } from '../../order/model'
import ProofreadModal from '../comp/ProofreadModal'
import WipeVerifyModal from '../comp/WipeVerifyModal'
import { decodeTickRow, exportTicksCsv, getDefaultQuoteRange, parseTicksCsv, type TickRecord, toTickInput } from '../model'
import { useTickColumns } from './tableConfig'

type TickFormValues = {
  timestamp: dayjs.Dayjs
  last: string
  ask: string
  bid: string
  volume?: string
  turnover?: string
  direction: 0 | 1 | 2
}

type RealtimeMonitorRow = {
  symbol: string
  alias: string
  last: string
  ask: string
  bid: string
  spread: string
  updateTime: string
  source: string
  status: string
}

function HistoryAndRealtimePricePage() {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])
  const { ws } = useStores()

  const [activeTab, setActiveTab] = useState<'realtime' | 'ticks'>('ticks')
  const instanceRef = useRef<Instance>()
  const tableRef = useRef<StandardTableRef>(null)
  const requestId = useRef(0)
  const pendingWrite = useRef(false)
  const [loading, setLoading] = useState(false)
  const [snapshot, setSnapshot] = useState<{
    symbol: string
    startTime: number
    revision: string
    canWrite: boolean
    rows: QuoteSource.SymbolPriceItem[]
  }>()
  const originalRows = snapshot?.rows ?? []
  const activeSymbol = snapshot?.symbol || ''
  const startTime = snapshot?.startTime ?? 0
  const range = snapshot
    ? activeSymbol +
      ' · ' +
      dayjs(startTime).format('YYYY-MM-DD HH:mm:ss') +
      ' ~ ' +
      dayjs(startTime + 3599999).format('YYYY-MM-DD HH:mm:ss.SSS')
    : ''
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [searchValue, setSearchValue] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [realtimeKeyword, setRealtimeKeyword] = useState('')

  // Modals state
  const [tickModalOpen, setTickModalOpen] = useState(false)
  const [editingTickIndex, setEditingTickIndex] = useState<number | null>(null)
  const [savingTick, setSavingTick] = useState(false)
  const [tickForm] = Form.useForm<TickFormValues>()

  const [proofreadOpen, setProofreadOpen] = useState(false)
  const [wipeOpen, setWipeOpen] = useState(false)
  const writable = Boolean(snapshot?.canWrite) && !savingTick && !loading

  const [importOpen, setImportOpen] = useState(false)
  const [importCsvText, setImportCsvText] = useState('')

  const { run: querySymbol, data: symbolRes } = useRequest(getSymbolPageList, { manual: true })

  const symbolList = useMemo(() => symbolRes?.data?.records || [], [symbolRes])
  const symbolOptions = useMemo(
    () =>
      symbolList
        .map((item) => ({ label: item.symbol || '', value: item.symbol || '' }))
        .filter((item) => Boolean(item.value))
        .sort((a, b) => a.value.localeCompare(b.value)),
    [symbolList]
  )
  const defaultSymbol = symbolOptions[0]?.value || ''

  useEffect(() => {
    querySymbol({ current: 1, size: 9999 })
  }, [querySymbol])

  const queryData = useCallback(
    async ({ symbol, queryTime }: QuoteSource.SymbolPriceParams) => {
      if (!symbol) return
      const id = ++requestId.current
      setSelectedRowKeys([])
      setSnapshot(undefined)
      setLoading(true)
      try {
        const res = await getSymbolPrice({ symbol, queryTime })
        if (id !== requestId.current) return
        if (!res.success || !res.data?.revision || !Array.isArray(res.data.records)) {
          antdMessage.error(res.message || res.msg || t('Tick 查询失败', 'Unable to load ticks'))
          return
        }
        setSnapshot({
          symbol,
          startTime: Math.floor(queryTime / 3600000) * 3600000,
          revision: res.data.revision,
          canWrite: res.data.canWrite === true,
          rows: res.data.records.map(decodeTickRow)
        })
      } catch {
        if (id === requestId.current) antdMessage.error(t('读取 Tick 归档失败', 'Unable to read tick archive'))
      } finally {
        if (id === requestId.current) setLoading(false)
      }
    },
    [t]
  )

  useEffect(() => {
    if (!defaultSymbol || requestId.current) return
    const today = getDefaultQuoteRange()
    instanceRef.current?.form?.setFieldValue('symbol', defaultSymbol)
    instanceRef.current?.form?.setFieldValue('queryTime', dayjs(today.startTime))
    queryData({ symbol: defaultSymbol, queryTime: today.startTime })
  }, [defaultSymbol, queryData])

  const filterLocalRows = useCallback((list: QuoteSource.SymbolPriceItem[], priceKeyword: string, statusVal: string) => {
    let result = list
    if (statusVal) {
      result = result.filter((item) => item.status === statusVal)
    }
    if (priceKeyword) {
      result = result.filter((item) => {
        const bid = String(item.bid || '')
        const ask = String(item.ask || '')
        const last = String(item.last || '')
        return bid.includes(priceKeyword) || ask.includes(priceKeyword) || last.includes(priceKeyword)
      })
    }
    return result
  }, [])

  const rows = useMemo(
    () => filterLocalRows(originalRows, searchValue, statusFilter),
    [filterLocalRows, originalRows, searchValue, statusFilter]
  )
  const columns = useTickColumns(symbolOptions, setSearchValue, setStatusFilter, zh)
  useEffect(() => {
    if (snapshot && activeTab === 'ticks') {
      instanceRef.current?.form?.setFieldValue('symbol', snapshot.symbol)
      instanceRef.current?.form?.setFieldValue('queryTime', dayjs(snapshot.startTime))
    }
  }, [activeTab, snapshot])

  const submitChange = async (change: QuoteSource.TickChange) => {
    if (!writable || !snapshot || pendingWrite.current) return
    pendingWrite.current = true
    setSavingTick(true)
    const queryId = requestId.current
    try {
      const res = await mutateSymbolTicks({
        ...change,
        symbol: activeSymbol,
        startTime,
        endTime: startTime + 3600000,
        loadedCount: originalRows.length,
        revision: snapshot.revision
      })
      if (!res.success || typeof res.data !== 'number' || res.data <= 0) {
        antdMessage.error(res.message || res.msg || t('无法确认写入结果，请重新查询', 'Update not confirmed. Refresh the archive.'))
        return
      }
      antdMessage.success(t(`已更新 ${res.data} 条 Tick`, `Updated ${res.data} tick(s)`))
      setTickModalOpen(false)
      setImportOpen(false)
      setImportCsvText('')
      setWipeOpen(false)
      setProofreadOpen(false)
      if (queryId === requestId.current) await queryData({ symbol: activeSymbol, queryTime: startTime })
    } catch {
      antdMessage.error(t('无法确认写入结果，请重新查询', 'Update not confirmed. Refresh the archive.'))
    } finally {
      pendingWrite.current = false
      setSavingTick(false)
    }
  }

  const tickRecordsForModel: TickRecord[] = useMemo(
    () =>
      originalRows.map((r) => ({
        id: r.id,
        symbol: activeSymbol,
        timestamp: Number(r.timestamp),
        bid: r.bid,
        ask: r.ask,
        last: r.last ?? r.bid,
        volume: r.volume ?? '0',
        turnover: r.turnover ?? '0',
        direction: r.direction ?? 2,
        source: r.quoteSourceCode || 'GATEWAY'
      })),
    [originalRows, activeSymbol]
  )

  const openAddTickModal = () => {
    setEditingTickIndex(null)
    tickForm.setFieldsValue({
      timestamp: dayjs(startTime),
      last: '',
      ask: '',
      bid: '',
      volume: '0',
      turnover: '0',
      direction: 2
    })
    setTickModalOpen(true)
  }

  const openEditTickModal = (record: QuoteSource.SymbolPriceItem) => {
    const idx = originalRows.findIndex((r) => r.id === record.id)
    if (idx < 0) return
    setEditingTickIndex(idx)
    tickForm.setFieldsValue({
      timestamp: dayjs(record.timestamp),
      last: String(record.last ?? record.bid ?? ''),
      ask: String(record.ask ?? ''),
      bid: String(record.bid ?? ''),
      volume: String(record.volume ?? '0'),
      turnover: String(record.turnover ?? '0'),
      direction: (record.direction ?? 2) as 0 | 1 | 2
    })
    setTickModalOpen(true)
  }

  const handleSaveTick = async () => {
    let values: TickFormValues
    try {
      values = await tickForm.validateFields()
    } catch {
      antdMessage.error(t('请填写完整！', 'Please complete all required fields!'))
      return
    }

    const ts = values.timestamp.valueOf()
    const candidate: TickRecord = {
      symbol: activeSymbol,
      timestamp: ts,
      last: values.last.trim(),
      ask: values.ask.trim(),
      bid: values.bid.trim(),
      volume: values.volume?.trim() || '0',
      turnover: values.turnover?.trim() || '0',
      direction: values.direction ?? 2,
      source: 'EXTERNAL_IMPORT'
    }

    const tick = toTickInput(candidate, startTime)
    if (!tick) {
      antdMessage.error(t('请检查时间范围、价格、点差、成交量和成交额', 'Check the hour, prices, spread, volume and turnover'))
      return
    }
    await submitChange(
      editingTickIndex === null ? { action: 'ADD', ticks: [tick] } : { action: 'EDIT', ids: [String(editingTickIndex)], ticks: [tick] }
    )
  }

  const handleDeleteByIndices = async (indices: number[]) => {
    if (indices.length) await submitChange({ action: 'DELETE', ids: indices.map(String) })
  }

  const handleBatchDeleteSelected = () => {
    const keySet = new Set(selectedRowKeys.map(String))
    const indices = originalRows.map((r, idx) => (keySet.has(String(r.id)) ? idx : -1)).filter((idx) => idx >= 0)
    if (!indices.length) return
    Modal.confirm({
      title: t('删除 Tick 数据', 'Delete Ticks'),
      content: t(`确定要删除已选择的 ${indices.length} 条数据吗？`, `Delete ${indices.length} selected tick(s)?`),
      okButtonProps: { danger: true },
      onOk: () => handleDeleteByIndices(indices)
    })
  }

  const handleExportCsv = () => {
    const csv = exportTicksCsv(tickRecordsForModel)
    triggerCsvDownload(`${activeSymbol || 'ALL'}_ticks.csv`, csv)
  }

  const handleConfirmImportCsv = async () => {
    const { records, skipped } = parseTicksCsv(importCsvText, new Set([activeSymbol]))
    const ticks = records.map((record) => toTickInput(record, startTime)).filter((tick): tick is QuoteSource.TickInput => tick !== null)
    if (skipped || !ticks.length || ticks.length !== records.length || ticks.length > 5000) {
      antdMessage.error(
        t(
          '导入失败，请检查表头、品种、时间、价格及行数，整批未提交',
          'Check headers, symbol, times, prices and row count. No ticks submitted.'
        )
      )
      return
    }
    await submitChange({ action: 'IMPORT', ticks })
  }

  // Real-time tick monitor rows from WebSocket quotes map + symbol catalog
  const realtimeRows: RealtimeMonitorRow[] = useMemo(() => {
    const quotesMap = ws?.quotes
    const kw = realtimeKeyword.trim().toLowerCase()
    return symbolList
      .filter((sym) => {
        if (!kw) return true
        return (
          String(sym.symbol || '')
            .toLowerCase()
            .includes(kw) ||
          String(sym.alias || '')
            .toLowerCase()
            .includes(kw)
        )
      })
      .map((sym) => {
        const code = sym.symbol || ''
        let ask = '--'
        let bid = '--'
        let ts = ''
        quotesMap?.forEach((val, key) => {
          if (key.endsWith(`/${code}`) || val?.symbol === code) {
            if (val.priceData?.buy !== undefined && val.priceData?.buy !== null) ask = String(val.priceData.buy)
            if (val.priceData?.sell !== undefined && val.priceData?.sell !== null) bid = String(val.priceData.sell)
            if (val.priceData?.id) ts = dayjs(val.priceData.id).format('YYYY-MM-DD HH:mm:ss.SSS')
          }
        })
        let spread = '--'
        if (ask !== '--' && bid !== '--') {
          try {
            spread = new Big(ask).minus(new Big(bid)).toString()
          } catch {
            spread = '--'
          }
        }
        return {
          symbol: code,
          alias: sym.alias || '--',
          last: bid !== '--' ? bid : ask,
          ask,
          bid,
          spread,
          updateTime: ts || '--',
          source: sym.subSymbol || 'GATEWAY',
          status: sym.status || 'ENABLE'
        }
      })
  }, [symbolList, ws?.quotes, realtimeKeyword])

  const realtimeColumns: ColumnsType<RealtimeMonitorRow> = [
    { title: t('品种代码', 'Symbol'), dataIndex: 'symbol', width: 140, fixed: 'left' },
    { title: t('别名', 'Alias'), dataIndex: 'alias', width: 150 },
    { title: t('最新价', 'Last'), dataIndex: 'last', width: 120 },
    { title: t('买价 (Ask)', 'Ask'), dataIndex: 'ask', width: 120 },
    { title: t('卖价 (Bid)', 'Bid'), dataIndex: 'bid', width: 120 },
    { title: t('点差', 'Spread'), dataIndex: 'spread', width: 110 },
    { title: t('更新时间 (ms)', 'Update Time (ms)'), dataIndex: 'updateTime', width: 200 },
    { title: t('来源', 'Source'), dataIndex: 'source', width: 140 },
    {
      title: t('状态', 'Status'),
      dataIndex: 'status',
      width: 100,
      render: (st: string) => <Tag color={st === 'ENABLE' ? 'success' : 'default'}>{st}</Tag>
    },
    {
      title: t('操作', 'Action'),
      key: 'action',
      width: 120,
      fixed: 'right',
      render: (_v, row) => (
        <a
          className="!text-primary text-sm"
          onClick={() => {
            const todayRange = getDefaultQuoteRange()
            setActiveTab('ticks')
            setSearchValue('')
            setStatusFilter('')
            queryData({ symbol: row.symbol, queryTime: todayRange.startTime })
          }}
        >
          {t('查看历史 Tick', 'Tick History')}
        </a>
      )
    }
  ]

  return (
    <PageContainer pageBgColorMode="gray">
      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as 'realtime' | 'ticks')}
        items={[
          { key: 'realtime', label: t('实时报价监控', 'Real-Time Tick Monitor') },
          { key: 'ticks', label: t('Tick 历史与校对管理', 'Tick History & Proofread') }
        ]}
      />

      {activeTab === 'realtime' ? (
        <div className="bg-white rounded-xl border border-gray-200/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <Input.Search
              allowClear
              style={{ width: 260 }}
              placeholder={t('搜索品种代码 / 别名', 'Search symbol / alias')}
              value={realtimeKeyword}
              onChange={(e) => setRealtimeKeyword(e.target.value)}
            />
            <Space>
              <Button icon={<ReloadOutlined />} onClick={() => querySymbol({ current: 1, size: 9999 })}>
                {t('刷新品种', 'Refresh Symbols')}
              </Button>
            </Space>
          </div>
          <Table<RealtimeMonitorRow>
            rowKey="symbol"
            size="small"
            columns={realtimeColumns}
            dataSource={realtimeRows}
            scroll={{ x: 1200 }}
            pagination={{ pageSize: 20 }}
          />
        </div>
      ) : (
        <>
          <Alert
            type="info"
            showIcon
            className="mb-3 rounded-lg"
            message={loading ? t('读取中…', 'Loading…') : range || t('请查询品种和时间', 'Select a symbol and time')}
            description={
              snapshot &&
              (snapshot.canWrite
                ? t(
                    '操作仅影响本小时归档。清空包括筛选隐藏的记录，保留查询后追加的报价。K 线由后台修复任务处理，不会同步重算。',
                    'Changes apply to this hour. Wipe includes filtered rows and keeps later arrivals. K-line repair runs separately.'
                  )
                : t('当前归档只读', 'This archive is read-only'))
            }
          />
          <StandardTable<QuoteSource.SymbolPriceItem>
            rowKey="id"
            columns={columns}
            opColumnWidth={130}
            showOptionColumn={writable}
            rowSelection={
              writable
                ? {
                    selectedRowKeys,
                    onChange: setSelectedRowKeys
                  }
                : undefined
            }
            tableExtraRender={() => (
              <Space wrap>
                <Button type="primary" icon={<PlusOutlined />} onClick={openAddTickModal} disabled={!writable}>
                  {t('添加新数据', 'Add Tick')}
                </Button>
                <Button icon={<SafetyCertificateOutlined />} onClick={() => setProofreadOpen(true)} disabled={!activeSymbol}>
                  {t('校对 (6条规则)', 'Proofread (6 Rules)')}
                </Button>
                <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)} disabled={!writable}>
                  {t('导入 CSV', 'Import CSV')}
                </Button>
                <Button icon={<DownloadOutlined />} onClick={handleExportCsv} disabled={originalRows.length === 0}>
                  {t('导出 CSV', 'Export CSV')}
                </Button>
                {selectedRowKeys.length > 0 && (
                  <Button danger icon={<DeleteOutlined />} onClick={handleBatchDeleteSelected}>
                    {t(`删除选中 (${selectedRowKeys.length})`, `Delete Selected (${selectedRowKeys.length})`)}
                  </Button>
                )}
                <Button danger onClick={() => setWipeOpen(true)} disabled={!writable || !originalRows.length}>
                  {t('清空本小时已加载数据', 'Wipe Loaded Hour')}
                </Button>
              </Space>
            )}
            renderOptionColumn={(record) => (
              <Space size={8}>
                <a className="!text-primary text-sm" onClick={() => openEditTickModal(record)}>
                  {t('编辑', 'Edit')}
                </a>
                <Popconfirm
                  title={t('确定要删除该条数据吗？', 'Delete this tick?')}
                  onConfirm={() => {
                    const idx = originalRows.findIndex((r) => r.id === record.id)
                    if (idx >= 0) return handleDeleteByIndices([idx])
                  }}
                >
                  <a className="text-red-500 text-sm">{t('删除', 'Delete')}</a>
                </Popconfirm>
              </Space>
            )}
            dataSource={rows}
            beforeSearchSubmit={(searchParams: Record<string, unknown>) => {
              if (pendingWrite.current) return
              const symbol = String(searchParams.symbol || activeSymbol || defaultSymbol)
              const queryTime = searchParams.queryTime
                ? dayjs(String(searchParams.queryTime)).valueOf()
                : snapshot?.startTime ?? getDefaultQuoteRange().startTime
              if (Number.isFinite(queryTime)) queryData({ symbol, queryTime })
            }}
            pagination={false}
            virtual
            scroll={{ y: document.body.clientHeight - 400, x: 1100 }}
            getInstance={(instance) => (instanceRef.current = instance)}
            hideReset
            ref={tableRef}
          />
        </>
      )}

      {/* Tick Add / Edit Modal */}
      <Modal
        title={editingTickIndex !== null ? t('编辑 Tick 数据', 'Edit Tick') : t('添加新 Tick 数据', 'Add Tick')}
        open={tickModalOpen}
        confirmLoading={savingTick}
        onOk={handleSaveTick}
        onCancel={() => !savingTick && setTickModalOpen(false)}
        destroyOnClose
      >
        <p>{range}</p>
        <Form form={tickForm} layout="vertical">
          <Form.Item label={t('时间 (精确到毫秒)', 'Timestamp (ms)')} name="timestamp" rules={[{ required: true }]}>
            <DatePicker showTime className="w-full" format="YYYY-MM-DD HH:mm:ss.SSS" />
          </Form.Item>
          <Form.Item label={t('最新价 (Last)', 'Last Price')} name="last" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label={t('买价 (Ask)', 'Ask Price')} name="ask" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label={t('卖价 (Bid)', 'Bid Price')} name="bid" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label={t('成交量 (可选，默认0)', 'Volume (optional, default 0)')} name="volume">
            <Input />
          </Form.Item>
          <Form.Item label={t('成交额 (可选，默认0)', 'Turnover (optional, default 0)')} name="turnover">
            <Input />
          </Form.Item>
          <Form.Item label={t('成交方向', 'Direction')} name="direction">
            <Select
              options={[
                { value: 0, label: t('0 - 主买', '0 - Buy') },
                { value: 1, label: t('1 - 主卖', '1 - Sell') },
                { value: 2, label: t('2 - 中性', '2 - Neutral') }
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Tick 6-rule Proofread Modal */}
      <ProofreadModal
        mode="tick"
        open={proofreadOpen}
        symbol={activeSymbol || '--'}
        records={tickRecordsForModel}
        onClose={() => setProofreadOpen(false)}
        onDeleteIndices={writable ? handleDeleteByIndices : undefined}
      />

      <WipeVerifyModal
        open={wipeOpen}
        title={t('清空本小时已加载数据', 'Wipe Loaded Hour')}
        description={t(
          `确定清空 ${range} 已加载的 ${originalRows.length} 条 Tick 吗？包括筛选隐藏的记录。此操作不可恢复。`,
          `Wipe ${originalRows.length} loaded ticks for ${range}, including filtered rows? This cannot be undone.`
        )}
        confirmLoading={savingTick}
        onCancel={() => !savingTick && setWipeOpen(false)}
        onConfirm={(verifyCode) => submitChange({ action: 'WIPE', verifyCode })}
      />

      <Modal
        title={t('从 CSV 导入 Tick 数据（仅新增）', 'Import Ticks from CSV (Append-Only)')}
        open={importOpen}
        confirmLoading={savingTick}
        onOk={handleConfirmImportCsv}
        onCancel={() => !savingTick && setImportOpen(false)}
        width={680}
      >
        <p>{range}</p>
        <p className="text-xs text-gray-500 mb-2">
          {t(
            '仅导入所选品种和小时，最多 5000 行，来源标记为 EXTERNAL_IMPORT。需包含 symbol、timestamp（毫秒）和 bid/ask/last 中至少一列。',
            'Selected symbol and hour only, up to 5,000 rows. Source is EXTERNAL_IMPORT. Include symbol, timestamp (ms), and bid, ask or last.'
          )}
        </p>
        <Input.TextArea
          rows={8}
          value={importCsvText}
          onChange={(e) => setImportCsvText(e.target.value)}
          placeholder="symbol,timestamp,bid,ask,last,volume,turnover,direction,source&#10;EURUSD,1735689600000,1.02650,1.02659,1.02654,10,10265,2,EXTERNAL_IMPORT"
        />
      </Modal>
    </PageContainer>
  )
}

export default observer(HistoryAndRealtimePricePage)
