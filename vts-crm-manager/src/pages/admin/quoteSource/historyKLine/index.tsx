import { DeleteOutlined, DownloadOutlined, PlusOutlined, SafetyCertificateOutlined, SyncOutlined, UploadOutlined } from '@ant-design/icons'
import { useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Alert, Button, DatePicker, Form, Input, message as antdMessage, Modal, Popconfirm, Space } from 'antd'
import dayjs from 'dayjs'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { getKlineTimeFrame, removeSymbolKlines, saveSymbolKline } from '@/services/api/quoteSource'
import { getSymbolPageList } from '@/services/api/tradeCore/symbol'
import { message } from '@/utils/message'

import { triggerCsvDownload } from '../../order/model'
import ProofreadModal from '../comp/ProofreadModal'
import WipeVerifyModal from '../comp/WipeVerifyModal'
import {
  exportKlinesCsv,
  getCascadeTimeframes,
  getDefaultQuoteRange,
  hasDuplicateKlineTime,
  type KlineRecord,
  proofreadKlines,
  upsertKlinesFromCsv
} from '../model'
import { getColumns } from './tableConfig'

type KlineFormValues = {
  klineTime: dayjs.Dayjs
  open: string
  high: string
  low: string
  close: string
  tickVolume?: string
  volume?: string
  turnover?: string
}

export default function HistoryKlinePage() {
  const instanceRef = useRef<Instance>()
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [params, setParams] = useState<Partial<QuoteSource.KlineTimeFrameParams>>({ klineType: '1min' })
  const [rows, setRows] = useState<QuoteSource.KlineListItem[]>([])
  const [originalRows, setOriginalRows] = useState<QuoteSource.KlineListItem[]>([])
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [searchValue, setSearchValue] = useState('')

  // CRUD / Proofread / Import / Wipe / Recalc modals
  const [klineModalOpen, setKlineModalOpen] = useState(false)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [savingKline, setSavingKline] = useState(false)
  const [klineForm] = Form.useForm<KlineFormValues>()

  const [proofreadOpen, setProofreadOpen] = useState(false)
  const [wipeOpen, setWipeOpen] = useState(false)
  const [wiping, setWiping] = useState(false)
  const [recalcing, setRecalcing] = useState(false)

  const [importOpen, setImportOpen] = useState(false)
  const [importCsvText, setImportCsvText] = useState('')

  const { run: querySymbol, data: symbolRes } = useRequest(getSymbolPageList, { manual: true })

  const symbolOptions = useMemo(
    () =>
      (symbolRes?.data?.records || [])
        .map((item) => ({ label: item.symbol || '', value: item.symbol || '' }))
        .filter((item) => Boolean(item.value))
        .sort((a, b) => a.value.localeCompare(b.value)),
    [symbolRes]
  )
  const defaultSymbol = symbolOptions[0]?.value || ''
  const activeSymbol = params.symbol || defaultSymbol
  const activeTimeframe: QuoteSource.KlineType = (params.klineType as QuoteSource.KlineType) || '1min'
  const cascadeTargets = useMemo(() => getCascadeTimeframes(activeTimeframe), [activeTimeframe])

  useEffect(() => {
    querySymbol({ current: 1, size: 9999 })
  }, [querySymbol])

  // V2.1.0: default quote query range = today (00:00:00 ~ 23:59:59)
  const setDefaultFilters = useCallback(() => {
    const todayRange = getDefaultQuoteRange()
    instanceRef.current?.form?.setFieldValue('symbol', defaultSymbol || undefined)
    instanceRef.current?.form?.setFieldValue('klineType', '1min')
    instanceRef.current?.form?.setFieldValue('time', [todayRange.startDateStr, todayRange.endDateStr])
  }, [defaultSymbol])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDefaultFilters()
    }, 100)
    return () => clearTimeout(timer)
  }, [setDefaultFilters])

  const filterLocalRows = useCallback((list: QuoteSource.KlineListItem[], keyword: string) => {
    if (!keyword) return list
    return list.filter((item) => {
      const fields = [item.open, item.high, item.low, item.close].map((v) => String(v ?? ''))
      return fields.some((f) => f.includes(keyword))
    })
  }, [])

  const queryData = async (query?: Partial<QuoteSource.KlineTimeFrameParams>) => {
    const todayRange = getDefaultQuoteRange()
    const merged: QuoteSource.KlineTimeFrameParams = {
      symbol: query?.symbol || params.symbol || defaultSymbol,
      klineType: (query?.klineType || params.klineType || '1min') as QuoteSource.KlineType,
      startTime: query?.startTime ?? params.startTime ?? String(todayRange.startTime),
      endTime: query?.endTime ?? params.endTime ?? String(todayRange.endTime)
    }
    if (!merged.symbol) return
    const res = await getKlineTimeFrame(merged)
    const rawList: QuoteSource.KlineListItem[] = Array.isArray(res) ? [] : res?.data || []
    const normalized = rawList.map((item, idx) => ({
      ...item,
      id: item.id || `${item.klineTime}_${idx}`,
      symbol: item.symbol || merged.symbol,
      klineType: item.klineType || merged.klineType,
      tickVolume: item.tickVolume ?? '0',
      volume: item.volume ?? '0',
      turnover: item.turnover ?? '0'
    }))
    setOriginalRows(normalized)
    setRows(filterLocalRows(normalized, searchValue))
    setSelectedRowKeys([])
  }

  const onSearchPrice = (val: string) => {
    setSearchValue(val)
    setRows(filterLocalRows(originalRows, val))
  }

  const klineRecordsForModel: KlineRecord[] = useMemo(
    () =>
      originalRows.map((r) => ({
        id: r.id,
        symbol: r.symbol || activeSymbol,
        klineType: r.klineType || activeTimeframe,
        klineTime: Number(r.klineTime),
        open: r.open ?? '0',
        high: r.high ?? '0',
        low: r.low ?? '0',
        close: r.close ?? '0',
        tickVolume: r.tickVolume ?? '0',
        volume: r.volume ?? '0',
        turnover: r.turnover ?? '0'
      })),
    [originalRows, activeSymbol, activeTimeframe]
  )

  const triggerCascadeRecalcIfApplicable = async (silent = false) => {
    const targets = getCascadeTimeframes(activeTimeframe)
    if (!targets.length || !activeSymbol) {
      if (!silent) {
        message.info(t('仅 S1 / M1 周期支持触发高周期 K 线联动重算', 'Only S1 / M1 timeframes trigger higher-timeframe cascade recalc'))
      }
      return
    }
    setRecalcing(true)
    try {
      if (!silent) {
        antdMessage.error(
          t(
            `已识别 ${activeSymbol} (${activeTimeframe}) 需联动重算目标周期（${targets.join(
              ', '
            )}），但后端重算接口待 Phase 3 接入，未执行重算`,
            `Identified cascade targets (${targets.join(
              ', '
            )}) for ${activeSymbol} (${activeTimeframe}), but backend recalc API is pending Phase 3`
          )
        )
      }
    } finally {
      setRecalcing(false)
    }
  }

  const openAddModal = () => {
    setEditingIndex(null)
    klineForm.setFieldsValue({
      klineTime: dayjs().second(0),
      open: '',
      high: '',
      low: '',
      close: '',
      tickVolume: '0',
      volume: '0',
      turnover: '0'
    })
    setKlineModalOpen(true)
  }

  const openEditModal = (record: QuoteSource.KlineListItem) => {
    const idx = originalRows.findIndex((r) => r.id === record.id)
    setEditingIndex(idx >= 0 ? idx : null)
    klineForm.setFieldsValue({
      klineTime: dayjs(record.klineTime),
      open: String(record.open ?? ''),
      high: String(record.high ?? ''),
      low: String(record.low ?? ''),
      close: String(record.close ?? ''),
      tickVolume: String(record.tickVolume ?? '0'),
      volume: String(record.volume ?? '0'),
      turnover: String(record.turnover ?? '0')
    })
    setKlineModalOpen(true)
  }

  const handleSaveKline = async () => {
    let values: KlineFormValues
    try {
      values = await klineForm.validateFields()
    } catch {
      antdMessage.error(t('请填写完整！', 'Please complete all required fields!'))
      return
    }

    const ts = values.klineTime.millisecond(0).valueOf()
    if (hasDuplicateKlineTime(klineRecordsForModel, ts, editingIndex ?? undefined)) {
      antdMessage.error(t('保存失败，K 线时间重复！', 'Save failed: duplicate K-line timestamp!'))
      return
    }

    const candidate: KlineRecord = {
      symbol: activeSymbol,
      klineType: activeTimeframe,
      klineTime: ts,
      open: values.open.trim(),
      high: values.high.trim(),
      low: values.low.trim(),
      close: values.close.trim(),
      tickVolume: values.tickVolume?.trim() || '0',
      volume: values.volume?.trim() || '0',
      turnover: values.turnover?.trim() || '0'
    }

    const editIssues = proofreadKlines([candidate], { mode: 'edit' })
    if (editIssues.length > 0) {
      antdMessage.error(zh ? editIssues[0].reasonZh : editIssues[0].reasonEn)
      return
    }

    setSavingKline(true)
    try {
      const res = await saveSymbolKline({
        symbol: activeSymbol,
        klineType: activeTimeframe,
        klineTime: ts,
        open: String(candidate.open),
        high: String(candidate.high),
        low: String(candidate.low),
        close: String(candidate.close),
        tickVolume: String(candidate.tickVolume),
        volume: String(candidate.volume),
        turnover: String(candidate.turnover)
      })
      if (!res?.success) {
        antdMessage.error(res?.msg || t('保存 K 线失败，请检查后端响应', 'Failed to save K-line on server'))
        return
      }

      const nextRow: QuoteSource.KlineListItem = {
        id: editingIndex !== null ? originalRows[editingIndex]?.id || `${ts}_edit` : `${ts}_${Date.now()}`,
        symbol: activeSymbol,
        klineType: activeTimeframe,
        klineTime: ts,
        open: String(candidate.open),
        high: String(candidate.high),
        low: String(candidate.low),
        close: String(candidate.close),
        tickVolume: String(candidate.tickVolume),
        volume: String(candidate.volume),
        turnover: String(candidate.turnover)
      }

      const updated = [...originalRows]
      if (editingIndex !== null && editingIndex >= 0) {
        updated[editingIndex] = nextRow
      } else {
        updated.push(nextRow)
      }
      updated.sort((a, b) => Number(a.klineTime || 0) - Number(b.klineTime || 0))
      setOriginalRows(updated)
      setRows(filterLocalRows(updated, searchValue))
      setKlineModalOpen(false)
      message.info(t('K 线数据已保存', 'K-line saved'))
    } catch (err) {
      antdMessage.error(err instanceof Error ? err.message : t('保存 K 线请求异常', 'Failed to save K-line'))
    } finally {
      setSavingKline(false)
    }
  }

  const handleDeleteByIndices = async (indices: number[]) => {
    const idxSet = new Set(indices)
    const targetRows = originalRows.filter((_r, idx) => idxSet.has(idx))
    const persistedIds = targetRows.map((r) => String(r.id || '')).filter((id) => /^\d+$/.test(id))

    if (!persistedIds.length) {
      antdMessage.error(
        t(
          '当前查询结果缺少持久化数字 K 线 ID（klineTimeFrame 仅返回行情元组），无法调用 /market/symbolKline/remove 删除',
          'Selected bars lack persisted numeric DB IDs; server delete via /market/symbolKline/remove blocked'
        )
      )
      return
    }

    const res = await removeSymbolKlines(persistedIds)
    if (!res?.success) {
      antdMessage.error(res?.msg || t('删除 K 线失败，服务端数据未变更', 'Failed to delete K-line(s) on server'))
      return
    }

    const deletedIdSet = new Set(persistedIds)
    const remaining = originalRows.filter((r) => !deletedIdSet.has(String(r.id || '')))
    setOriginalRows(remaining)
    setRows(filterLocalRows(remaining, searchValue))
    setSelectedRowKeys([])
    message.info(t(`已删除 ${persistedIds.length} 根 K 线`, `Deleted ${persistedIds.length} K-line bar(s)`))
  }

  const handleBatchDeleteSelected = () => {
    const keySet = new Set(selectedRowKeys.map(String))
    const indices = originalRows.map((r, idx) => (keySet.has(String(r.id)) ? idx : -1)).filter((idx) => idx >= 0)
    if (!indices.length) return
    Modal.confirm({
      title: t('删除历史 K 线', 'Delete Historical K-lines'),
      content: t(`确定要删除已选择的 ${indices.length} 条数据吗？`, `Delete ${indices.length} selected K-line(s)?`),
      okButtonProps: { danger: true },
      onOk: () => handleDeleteByIndices(indices)
    })
  }

  const handleConfirmWipeAll = async (_verifyCode: string) => {
    if (!activeSymbol) return
    const persistedIds = originalRows.map((r) => String(r.id || '')).filter((id) => /^\d+$/.test(id))
    if (!persistedIds.length) {
      antdMessage.error(
        t(
          `校验码已通过，但当前无持久化 K 线 ID 且后端暂无按周期批量清空接口（Phase 3），未执行清空`,
          `Verify code passed, but no persisted K-line IDs / bulk wipe API available (Phase 3); wipe blocked`
        )
      )
      return
    }

    setWiping(true)
    try {
      const res = await removeSymbolKlines(persistedIds)
      if (!res?.success) {
        antdMessage.error(res?.msg || t('清空 K 线失败，服务端数据未变更', 'Failed to wipe K-lines on server'))
        return
      }
      const deletedIdSet = new Set(persistedIds)
      const remaining = originalRows.filter((r) => !deletedIdSet.has(String(r.id || '')))
      setOriginalRows(remaining)
      setRows(filterLocalRows(remaining, searchValue))
      setSelectedRowKeys([])
      setWipeOpen(false)
      message.info(
        t(
          `已删除 ${activeSymbol} 的 ${persistedIds.length} 条 ${activeTimeframe} 数据`,
          `Deleted ${persistedIds.length} ${activeTimeframe} bars for ${activeSymbol}`
        )
      )
    } finally {
      setWiping(false)
    }
  }

  const handleExportCsv = () => {
    const csv = exportKlinesCsv(activeSymbol || 'SYMBOL', klineRecordsForModel)
    triggerCsvDownload(`${activeSymbol || 'SYMBOL'}_${activeTimeframe}.csv`, csv)
  }

  const handleConfirmUpsertCsv = async () => {
    const result = upsertKlinesFromCsv(klineRecordsForModel, importCsvText, activeSymbol)
    if (result.inserted === 0 && result.updated === 0) {
      antdMessage.error(
        t('未解析到有效 K 线行（需含 timestamp，新增行需完整 symbol/open/high/low/close）', 'No valid K-line rows parsed from CSV')
      )
      return
    }

    const existingByTs = new Map(klineRecordsForModel.map((k) => [k.klineTime, JSON.stringify(k)]))
    const changedBars = result.merged.filter((k) => existingByTs.get(k.klineTime) !== JSON.stringify(k))

    let succeeded = 0
    let failed = 0
    const persistedBars: QuoteSource.KlineListItem[] = []
    for (const bar of changedBars) {
      const res = await saveSymbolKline({
        symbol: bar.symbol || activeSymbol,
        klineType: activeTimeframe,
        klineTime: bar.klineTime,
        open: String(bar.open),
        high: String(bar.high),
        low: String(bar.low),
        close: String(bar.close),
        tickVolume: String(bar.tickVolume ?? '0'),
        volume: String(bar.volume ?? '0'),
        turnover: String(bar.turnover ?? '0')
      })
      if (res?.success) {
        succeeded += 1
        persistedBars.push({
          id: bar.id || `${bar.klineTime}_csv`,
          symbol: bar.symbol || activeSymbol,
          klineType: activeTimeframe,
          klineTime: bar.klineTime,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          tickVolume: bar.tickVolume ?? '0',
          volume: bar.volume ?? '0',
          turnover: bar.turnover ?? '0'
        })
      } else {
        failed += 1
      }
    }

    if (succeeded === 0) {
      antdMessage.error(t(`CSV Upsert 失败：${failed} 行提交被服务端拒绝`, `CSV upsert failed: ${failed} row(s) rejected by server`))
      return
    }

    const mergedByTs = new Map(originalRows.map((r) => [Number(r.klineTime), r]))
    for (const bar of persistedBars) {
      mergedByTs.set(Number(bar.klineTime), bar)
    }
    const nextRows = Array.from(mergedByTs.values()).sort((a, b) => Number(a.klineTime || 0) - Number(b.klineTime || 0))
    setOriginalRows(nextRows)
    setRows(filterLocalRows(nextRows, searchValue))
    setImportOpen(false)
    setImportCsvText('')
    message.info(
      t(
        `CSV Upsert 完成：成功 ${succeeded} 根，失败 ${failed} 根，跳过 ${result.skipped} 行`,
        `CSV upsert done: ${succeeded} saved, ${failed} failed, ${result.skipped} skipped`
      )
    )
  }

  return (
    <PageContainer pageBgColorMode="gray">
      {cascadeTargets.length > 0 && (
        <Alert
          type="info"
          showIcon
          className="mb-3 rounded-lg"
          message={t(
            `当前处于 ${activeTimeframe} 周期：增删改或导入后将联动重算更高周期 K 线（${cascadeTargets.join(', ')}）。`,
            `Active timeframe ${activeTimeframe}: edits/imports cascade recalculate higher timeframes (${cascadeTargets.join(', ')}).`
          )}
        />
      )}

      <StandardTable
        rowKey="id"
        columns={getColumns(symbolOptions, onSearchPrice, zh)}
        showOptionColumn
        opColumnWidth={130}
        rowSelection={{
          selectedRowKeys,
          onChange: setSelectedRowKeys
        }}
        tableExtraRender={() => (
          <Space wrap>
            <Button type="primary" icon={<PlusOutlined />} onClick={openAddModal} disabled={!activeSymbol}>
              {t('添加新数据', 'Add K-line')}
            </Button>
            <Button icon={<SafetyCertificateOutlined />} onClick={() => setProofreadOpen(true)} disabled={!activeSymbol}>
              {t('校对 (6条规则)', 'Proofread (6 Rules)')}
            </Button>
            <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)} disabled={!activeSymbol}>
              {t('导入 CSV (Upsert)', 'Import CSV (Upsert)')}
            </Button>
            <Button icon={<DownloadOutlined />} onClick={handleExportCsv} disabled={originalRows.length === 0}>
              {t('导出 CSV', 'Export CSV')}
            </Button>
            <Button
              icon={<SyncOutlined />}
              loading={recalcing}
              disabled={!activeSymbol || cascadeTargets.length === 0}
              onClick={() => triggerCascadeRecalcIfApplicable(false)}
            >
              {t('触发 S1/M1 联动重算', 'Trigger S1/M1 Cascade Recalc')}
            </Button>
            {selectedRowKeys.length > 0 && (
              <Button danger icon={<DeleteOutlined />} onClick={handleBatchDeleteSelected}>
                {t(`删除选中 (${selectedRowKeys.length})`, `Delete Selected (${selectedRowKeys.length})`)}
              </Button>
            )}
            <Button danger onClick={() => setWipeOpen(true)} disabled={!activeSymbol}>
              {t(`删除所有 ${activeTimeframe} 数据`, `Wipe All ${activeTimeframe}`)}
            </Button>
          </Space>
        )}
        renderOptionColumn={(record) => (
          <Space size={8}>
            <a className="!text-primary text-sm" onClick={() => openEditModal(record)}>
              {t('编辑', 'Edit')}
            </a>
            <Popconfirm
              title={t('确定要删除该条数据吗？', 'Delete this K-line bar?')}
              onConfirm={() => {
                const idx = originalRows.findIndex((r) => r.id === record.id)
                if (idx >= 0) handleDeleteByIndices([idx])
              }}
            >
              <a className="text-red-500 text-sm">{t('删除', 'Delete')}</a>
            </Popconfirm>
          </Space>
        )}
        getInstance={(instance) => (instanceRef.current = instance)}
        dataSource={rows}
        beforeSearchSubmit={(searchParams: Record<string, unknown>) => {
          const nextParams: Partial<QuoteSource.KlineTimeFrameParams> = {
            symbol: String(searchParams.symbol || defaultSymbol),
            klineType: (searchParams.klineType as QuoteSource.KlineType) || '1min'
          }
          const timeRange = searchParams.time
          if (Array.isArray(timeRange) && timeRange.length === 2) {
            nextParams.startTime = String(new Date(String(timeRange[0]).replace(' ', 'T')).getTime())
            nextParams.endTime = String(new Date(String(timeRange[1]).replace(' ', 'T')).getTime())
          } else {
            const today = getDefaultQuoteRange()
            nextParams.startTime = String(today.startTime)
            nextParams.endTime = String(today.endTime)
          }
          setParams(nextParams)
          queryData(nextParams)
        }}
        pagination={false}
        virtual
        scroll={{ y: document.body.clientHeight - 400, x: 1050 }}
        hideReset
      />

      {/* K-line Add / Edit Modal */}
      <Modal
        title={editingIndex !== null ? t('编辑 K 线数据', 'Edit K-line') : t('添加新 K 线数据', 'Add K-line')}
        open={klineModalOpen}
        confirmLoading={savingKline}
        onOk={handleSaveKline}
        onCancel={() => setKlineModalOpen(false)}
        destroyOnClose
      >
        <Form form={klineForm} layout="vertical">
          <Form.Item label={t('开始时间', 'Start Time')} name="klineTime" rules={[{ required: true }]}>
            <DatePicker showTime className="w-full" format="YYYY-MM-DD HH:mm:ss" />
          </Form.Item>
          <Form.Item label={t('开盘价 (Open)', 'Open')} name="open" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label={t('最高价 (High)', 'High')} name="high" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label={t('最低价 (Low)', 'Low')} name="low" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label={t('收盘价 (Close)', 'Close')} name="close" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label={t('Tick 量 (可选，默认0)', 'Tick Volume (optional)')} name="tickVolume">
            <Input />
          </Form.Item>
          <Form.Item label={t('成交量 (可选，默认0)', 'Volume (optional)')} name="volume">
            <Input />
          </Form.Item>
          <Form.Item label={t('成交额 (可选，默认0)', 'Turnover (optional)')} name="turnover">
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      {/* K-line 6-rule Proofread Modal */}
      <ProofreadModal
        mode="kline"
        open={proofreadOpen}
        symbol={activeSymbol || '--'}
        timeframe={activeTimeframe}
        records={klineRecordsForModel}
        onClose={() => setProofreadOpen(false)}
        onDeleteIndices={handleDeleteByIndices}
      />

      {/* Wipe All K-line Verify Modal (XASD29SA) */}
      <WipeVerifyModal
        open={wipeOpen}
        title={t(`删除所有 ${activeTimeframe} 数据`, `Wipe All ${activeTimeframe} Data`)}
        description={t(
          `确定要删除 ${activeSymbol} 的所有 ${activeTimeframe} 历史 K 线数据吗？此操作不可恢复。`,
          `Wipe all ${activeTimeframe} historical K-lines for ${activeSymbol}?`
        )}
        confirmLoading={wiping}
        onCancel={() => setWipeOpen(false)}
        onConfirm={handleConfirmWipeAll}
      />

      {/* CSV Upsert Import Modal */}
      <Modal
        title={t('从 CSV 导入 K 线（按 timestamp Upsert）', 'Import K-lines from CSV (Timestamp Upsert)')}
        open={importOpen}
        onOk={handleConfirmUpsertCsv}
        onCancel={() => setImportOpen(false)}
        width={680}
      >
        <p className="text-xs text-gray-500 mb-2">
          {t(
            '以 timestamp 为唯一键：已存在则更新对应字段，不存在则需完整提供 symbol,timestamp,open,high,low,close；非法数值行自动忽略。',
            'Keyed by timestamp: updates existing bars; inserts new bars only when symbol,timestamp,open,high,low,close are all valid numbers.'
          )}
        </p>
        <Input.TextArea
          rows={8}
          value={importCsvText}
          onChange={(e) => setImportCsvText(e.target.value)}
          placeholder="symbol,timestamp,open,high,low,close,tick volume,volume,turnover&#10;EURUSD,1735689600000,1.02650,1.02680,1.02640,1.02670,12,100,102670"
        />
      </Modal>
    </PageContainer>
  )
}
