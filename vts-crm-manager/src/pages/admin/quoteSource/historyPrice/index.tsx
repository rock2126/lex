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
import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  Form,
  Input,
  message as antdMessage,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import Big from 'big.js'
import dayjs from 'dayjs'
import { observer } from 'mobx-react'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance, StandardTableRef } from '@/components/Admin/StandardTable'
import { useStores } from '@/context/mobxProvider'
import { getSymbolPrice } from '@/services/api/quoteSource'
import { getSymbolPageList } from '@/services/api/tradeCore/symbol'
import { message } from '@/utils/message'

import { triggerCsvDownload } from '../../order/model'
import ProofreadModal from '../comp/ProofreadModal'
import WipeVerifyModal from '../comp/WipeVerifyModal'
import { exportTicksCsv, getDefaultQuoteRange, parseTicksCsv, proofreadTicks, type TickRecord } from '../model'
import { getColumns } from './tableConfig'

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
  const [params, setParams] = useState<Partial<QuoteSource.SymbolPriceParams>>({})
  const [rows, setRows] = useState<QuoteSource.SymbolPriceItem[]>([])
  const [originalRows, setOriginalRows] = useState<QuoteSource.SymbolPriceItem[]>([])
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
  const [wiping, setWiping] = useState(false)

  const [importOpen, setImportOpen] = useState(false)
  const [importCsvText, setImportCsvText] = useState('')
  const [recalcOnImport, setRecalcOnImport] = useState(true)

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
  const activeSymbol = params.symbol || defaultSymbol

  useEffect(() => {
    querySymbol({ current: 1, size: 9999 })
  }, [querySymbol])

  // V2.1.0: default quote query range = today (00:00:00 -> now/23:59:59)
  const applyDefaultFilters = useCallback(() => {
    const todayRange = getDefaultQuoteRange()
    instanceRef.current?.form?.setFieldValue('symbol', defaultSymbol || undefined)
    instanceRef.current?.form?.setFieldValue('queryTime', todayRange.startDateStr)
  }, [defaultSymbol])

  useEffect(() => {
    const timer = setTimeout(() => {
      applyDefaultFilters()
    }, 100)
    return () => clearTimeout(timer)
  }, [applyDefaultFilters])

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

  const queryData = async (query?: Partial<QuoteSource.SymbolPriceParams>) => {
    const todayRange = getDefaultQuoteRange()
    const merged: QuoteSource.SymbolPriceParams = {
      symbol: query?.symbol || params.symbol || defaultSymbol,
      queryTime: query?.queryTime ?? params.queryTime ?? todayRange.startTime,
      orderBy: query?.orderBy ?? params.orderBy,
      size: query?.size ?? params.size
    }
    if (!merged.symbol) return
    const res = await getSymbolPrice(merged)
    const data: QuoteSource.SymbolPriceItem[] = (res?.data || []).map((item, idx) => ({
      ...item,
      id: item.id || `${item.timestamp}_${idx}`,
      last: item.last ?? item.bid,
      volume: item.volume ?? '0',
      turnover: item.turnover ?? '0',
      direction: item.direction ?? 2
    }))
    setOriginalRows(data)
    setRows(filterLocalRows(data, searchValue, statusFilter))
    setSelectedRowKeys([])
  }

  const onSearchPrice = (val: string) => {
    setSearchValue(val)
    setRows(filterLocalRows(originalRows, val, statusFilter))
  }

  const onChangeStatus = (val: string) => {
    setStatusFilter(val)
    setRows(filterLocalRows(originalRows, searchValue, val))
  }

  const tickRecordsForModel: TickRecord[] = useMemo(
    () =>
      originalRows.map((r) => ({
        id: r.id,
        symbol: r.symbol || activeSymbol,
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
      timestamp: dayjs(),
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
    setEditingTickIndex(idx >= 0 ? idx : null)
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

    // Validate with Tick proofread rules 1-5 (mode='edit' skips rule 6)
    const editIssues = proofreadTicks([candidate], { mode: 'edit' })
    if (editIssues.length > 0) {
      antdMessage.error(t('Tick 数据有误，请检查！', 'Invalid tick data, please check!'))
      return
    }

    // PriceApiController currently exposes read-only GET /marketApi/price/symbol; fail closed until Phase 3 tick write API lands.
    setSavingTick(true)
    try {
      antdMessage.error(
        t(
          '当前后端尚未开放 Tick 写入接口（Phase 3），校验已通过但未提交保存',
          'Tick validation passed, but backend tick write API is not provisioned yet (Phase 3); operation was not persisted'
        )
      )
    } finally {
      setSavingTick(false)
    }
  }

  const handleDeleteByIndices = async (indices: number[]) => {
    if (!indices.length || !activeSymbol) return
    antdMessage.error(
      t(
        '当前后端尚未开放 Tick 删除接口（Phase 3），未删除服务端数据',
        'Backend tick delete API is not provisioned yet (Phase 3); server data was not modified'
      )
    )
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

  const handleConfirmWipeAll = async (_verifyCode: string) => {
    if (!activeSymbol) return
    setWiping(true)
    try {
      antdMessage.error(
        t(
          `校验码已通过，但当前后端尚未开放 ${activeSymbol} 历史 Tick 清空接口（Phase 3），未执行清空`,
          `Verify code passed, but backend tick wipe API for ${activeSymbol} is not provisioned yet (Phase 3); wipe was not executed`
        )
      )
    } finally {
      setWiping(false)
    }
  }

  const handleExportCsv = () => {
    const csv = exportTicksCsv(tickRecordsForModel)
    triggerCsvDownload(`${activeSymbol || 'ALL'}_ticks.csv`, csv)
  }

  const handleConfirmImportCsv = () => {
    const knownSymbols = new Set(symbolOptions.map((o) => o.value))
    const result = parseTicksCsv(importCsvText, knownSymbols.size > 0 ? knownSymbols : undefined)
    if (result.records.length === 0) {
      antdMessage.error(
        t('未解析到有效 Tick 行，请检查 CSV 表头（需含 symbol, timestamp, bid/ask/last）', 'No valid tick rows parsed from CSV')
      )
      return
    }
    antdMessage.error(
      t(
        `已解析 ${result.records.length} 条有效 Tick（跳过 ${result.skipped} 条），但后端 Tick 导入接口待 Phase 3 接入，未写入服务端`,
        `Parsed ${result.records.length} valid ticks (${result.skipped} skipped), but backend tick import API is pending Phase 3; nothing persisted`
      )
    )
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
            instanceRef.current?.form?.setFieldValue('symbol', row.symbol)
            instanceRef.current?.form?.setFieldValue('queryTime', todayRange.startDateStr)
            setParams({ symbol: row.symbol, queryTime: todayRange.startTime })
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
            type="warning"
            showIcon
            className="mb-3 rounded-lg"
            message={t(
              '当前后端 PriceApiController 仅开放实时/历史查询与本地 6 规则校对/CSV 导出；Tick 写入、删除及清空持久化接口待 Phase 3 后端接入。',
              'Backend PriceApiController currently supports read queries, 6-rule proofreading, and CSV export; Tick write/delete/wipe persistence APIs are pending Phase 3.'
            )}
          />
          <StandardTable
            rowKey="id"
            columns={getColumns(symbolOptions, onSearchPrice, onChangeStatus, zh)}
            opColumnWidth={130}
            showOptionColumn
            rowSelection={{
              selectedRowKeys,
              onChange: setSelectedRowKeys
            }}
            tableExtraRender={() => (
              <Space wrap>
                <Button type="primary" icon={<PlusOutlined />} onClick={openAddTickModal} disabled={!activeSymbol}>
                  {t('添加新数据', 'Add Tick')}
                </Button>
                <Button icon={<SafetyCertificateOutlined />} onClick={() => setProofreadOpen(true)} disabled={!activeSymbol}>
                  {t('校对 (6条规则)', 'Proofread (6 Rules)')}
                </Button>
                <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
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
                <Button danger onClick={() => setWipeOpen(true)} disabled={!activeSymbol}>
                  {t('删除所有历史数据', 'Wipe All History')}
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
                    if (idx >= 0) handleDeleteByIndices([idx])
                  }}
                >
                  <a className="text-red-500 text-sm">{t('删除', 'Delete')}</a>
                </Popconfirm>
              </Space>
            )}
            dataSource={rows}
            beforeSearchSubmit={(searchParams: Record<string, unknown>) => {
              const nextParams: Partial<QuoteSource.SymbolPriceParams> = {
                symbol: String(searchParams.symbol || defaultSymbol)
              }
              const queryTimeRaw = searchParams.queryTime
              if (typeof queryTimeRaw === 'string' && queryTimeRaw) {
                nextParams.queryTime = new Date(queryTimeRaw.replace(' ', 'T')).getTime()
              } else {
                nextParams.queryTime = getDefaultQuoteRange().startTime
              }
              setParams(nextParams)
              queryData(nextParams)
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
        onCancel={() => setTickModalOpen(false)}
        destroyOnClose
      >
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
        onDeleteIndices={handleDeleteByIndices}
      />

      {/* Wipe All Tick History Verify Modal (XASD29SA) */}
      <WipeVerifyModal
        open={wipeOpen}
        title={t('删除所有历史数据', 'Wipe All Tick History')}
        description={t(
          `确定要删除 ${activeSymbol} 的所有历史 Tick 数据吗？此操作不可恢复。`,
          `Wipe all historical ticks for ${activeSymbol}?`
        )}
        confirmLoading={wiping}
        onCancel={() => setWipeOpen(false)}
        onConfirm={handleConfirmWipeAll}
      />

      {/* CSV Import Modal */}
      <Modal
        title={t('从 CSV 导入 Tick 数据（仅新增）', 'Import Ticks from CSV (Append-Only)')}
        open={importOpen}
        onOk={handleConfirmImportCsv}
        onCancel={() => setImportOpen(false)}
        width={680}
      >
        <p className="text-xs text-gray-500 mb-2">
          {t(
            '需包含表头 symbol, timestamp 及 bid/ask/last 中至少一列（列顺序不限，忽略 date/time 列）。',
            'Required headers: symbol, timestamp, and at least one of bid/ask/last (order independent).'
          )}
        </p>
        <Input.TextArea
          rows={8}
          value={importCsvText}
          onChange={(e) => setImportCsvText(e.target.value)}
          placeholder="symbol,timestamp,bid,ask,last,volume,turnover,direction,source&#10;EURUSD,1735689600000,1.02650,1.02659,1.02654,10,10265,2,EXTERNAL_IMPORT"
        />
        <div className="mt-3">
          <Checkbox checked={recalcOnImport} onChange={(e) => setRecalcOnImport(e.target.checked)}>
            {t('重算受影响的 K 线', 'Recalculate affected K-lines')}
          </Checkbox>
        </div>
      </Modal>
    </PageContainer>
  )
}

export default observer(HistoryAndRealtimePricePage)
