import {
  DownloadOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  SyncOutlined,
  UploadOutlined
} from '@ant-design/icons'
import { useIntl } from '@umijs/max'
import {
  Alert,
  Button,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  message as antdMessage,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import Big from 'big.js'
import dayjs from 'dayjs'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import {
  approveCorporateActionEvent,
  batchImportCorporateActionEvents,
  type CorporateActionAdjustment,
  type CorporateActionEvent,
  type CorporateActionSymbolOption,
  deleteCorporateActionEvent,
  executeCorporateActionAdjustments,
  getCorporateActionAdjustments,
  getCorporateActionEvents,
  getCorporateActionSymbols,
  rejectCorporateActionEvent,
  saveCorporateActionEvent,
  type SaveCorporateActionEventParams,
  skipCorporateActionAdjustment,
  snapshotCorporateActionEvent,
  submitCorporateActionEvent,
  triggerCorporateActionGatewaySync
} from '@/services/api/tradeCore/corporateAction'
import { message } from '@/utils/message'

import { triggerCsvDownload } from '../order/model'
import {
  CORPORATE_ACTION_EVENT_TYPE_META,
  type CorporateActionEventType,
  type CorporateActionProofreadIssue,
  type CorporateActionProofreadRecord,
  exportCorporateActionsCsv,
  formatSplitRatioLabel,
  isDividendType,
  isSplitType,
  parseCorporateActionsCsv,
  proofreadCorporateActions
} from './model'

const { RangePicker } = DatePicker

const SYMBOL_TYPE_OPTIONS = [
  { value: 'STOCK', labelZh: '股票', labelEn: 'Stock' },
  { value: 'STOCK_INDEX', labelZh: '股票指数', labelEn: 'Stock Index' },
  { value: 'STOCK_ETF', labelZh: '股票 ETF', labelEn: 'Stock ETF' }
]

const EVENT_STATUS_META: Record<string, { labelZh: string; labelEn: string; color: string }> = {
  DRAFT: { labelZh: '草稿', labelEn: 'Draft', color: 'default' },
  PENDING_REVIEW: { labelZh: '待审核', labelEn: 'Pending Review', color: 'processing' },
  APPROVED: { labelZh: '已通过', labelEn: 'Approved', color: 'success' },
  REJECTED: { labelZh: '已驳回', labelEn: 'Rejected', color: 'error' }
}

const ADJ_STATUS_META: Record<string, { labelZh: string; labelEn: string; color: string }> = {
  PENDING: { labelZh: '待执行', labelEn: 'Pending', color: 'warning' },
  EXECUTED: { labelZh: '已执行', labelEn: 'Executed', color: 'success' },
  SKIPPED: { labelZh: '已跳过', labelEn: 'Skipped', color: 'default' },
  FAILED: { labelZh: '执行失败', labelEn: 'Failed', color: 'error' }
}

const CALC_TEMPLATE_OPTIONS = [
  { value: 'PER_SHARE', labelZh: '按每股分红（手数 × 合约规模 × 每股分红）', labelEn: 'Per Share (Lots × Contract Size × Dividend)' },
  { value: 'PER_LOT', labelZh: '按每手分红（手数 × 每手分红）', labelEn: 'Per Lot (Lots × Dividend)' }
]

function formatNumber(val: number | string | undefined, maxDecimals = 4) {
  if (val === undefined || val === null || val === '') return '-'
  const raw = String(val).trim()
  try {
    const rounded = new Big(raw).round(maxDecimals, Big.roundHalfUp).toFixed()
    const [intPart, decPart] = rounded.split('.')
    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    if (!decPart) return withCommas
    const trimmedDec = decPart.replace(/0+$/, '')
    return trimmedDec ? `${withCommas}.${trimmedDec}` : withCommas
  } catch {
    return raw
  }
}

function getDecimalSign(val: number | string | undefined): -1 | 0 | 1 {
  if (val === undefined || val === null || String(val).trim() === '') return 0
  try {
    const b = new Big(String(val).trim())
    if (b.gt(0)) return 1
    if (b.lt(0)) return -1
    return 0
  } catch {
    return 0
  }
}

function normalizeDecimalString(val: number | string | undefined, fallback = '0'): string {
  if (val === undefined || val === null || String(val).trim() === '') return fallback
  const trimmed = String(val).trim()
  return new Big(trimmed).toFixed()
}

type EventFormValues = {
  eventType: CorporateActionEventType
  eventName: string
  serverName?: string
  symbolType: 'STOCK' | 'STOCK_INDEX' | 'STOCK_ETF'
  symbol: string
  calcTemplate: 'PER_SHARE' | 'PER_LOT'
  exDividendDate: dayjs.Dayjs
  recordDate?: dayjs.Dayjs | null
  paymentDate?: dayjs.Dayjs | null
  positionCutoffTime: dayjs.Dayjs
  dividendCurrency?: string
  accountCurrency?: string
  currencyPrecision?: number
  exchangeRate?: string
  dividendAmount?: string
  longTaxRate?: string
  splitRatio?: string
  source?: string
}

export default function CorporateActionPage() {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [activeTab, setActiveTab] = useState<'adjustments' | 'events'>('adjustments')

  // Adjustments state
  const [adjLoading, setAdjLoading] = useState(false)
  const [adjRows, setAdjRows] = useState<CorporateActionAdjustment[]>([])
  const [adjTotal, setAdjTotal] = useState(0)
  const [adjPage, setAdjPage] = useState(1)
  const [adjSize, setAdjSize] = useState(20)
  const [adjSelectedKeys, setAdjSelectedKeys] = useState<React.Key[]>([])
  const [adjFilterEventId, setAdjFilterEventId] = useState<string | undefined>()
  const [adjFilterAccount, setAdjFilterAccount] = useState('')
  const [adjFilterEventName, setAdjFilterEventName] = useState('')
  const [adjFilterSymbol, setAdjFilterSymbol] = useState('')
  const [adjFilterDirection, setAdjFilterDirection] = useState<string | undefined>()
  const [adjFilterStatus, setAdjFilterStatus] = useState<string | undefined>()
  const [adjFilterRange, setAdjFilterRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null)
  const [detailAdj, setDetailAdj] = useState<CorporateActionAdjustment | null>(null)

  // Events state
  const [eventLoading, setEventLoading] = useState(false)
  const [eventRows, setEventRows] = useState<CorporateActionEvent[]>([])
  const [eventTotal, setEventTotal] = useState(0)
  const [eventPage, setEventPage] = useState(1)
  const [eventSize, setEventSize] = useState(20)
  const [eventFilterName, setEventFilterName] = useState('')
  const [eventFilterSymbolType, setEventFilterSymbolType] = useState<string | undefined>()
  const [eventFilterStatus, setEventFilterStatus] = useState<string | undefined>()
  const [eventFilterType, setEventFilterType] = useState<string | undefined>()

  // Create / Edit drawer state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<CorporateActionEvent | null>(null)
  const [savingEvent, setSavingEvent] = useState(false)
  const [symbolOptions, setSymbolOptions] = useState<CorporateActionSymbolOption[]>([])
  const [symbolsLoading, setSymbolsLoading] = useState(false)
  const [form] = Form.useForm<EventFormValues>()
  const watchEventType = Form.useWatch('eventType', form) || 'CASH_DIVIDEND'
  const watchSymbolType = Form.useWatch('symbolType', form)
  const watchCalcTemplate = Form.useWatch('calcTemplate', form)
  const watchDividendCurrency = Form.useWatch('dividendCurrency', form)
  const watchAccountCurrency = Form.useWatch('accountCurrency', form)
  const watchSplitRatio = Form.useWatch('splitRatio', form)

  // Reject / Proofread / Import / Sync state
  const [rejectTarget, setRejectTarget] = useState<CorporateActionEvent | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectSubmitting, setRejectSubmitting] = useState(false)
  const [executing, setExecuting] = useState(false)

  const [proofreadOpen, setProofreadOpen] = useState(false)
  const [proofreadIssues, setProofreadIssues] = useState<CorporateActionProofreadIssue[]>([])
  const [proofreadScanned, setProofreadScanned] = useState(false)

  const [importOpen, setImportOpen] = useState(false)
  const [importCsvText, setImportCsvText] = useState('')
  const [importingCsv, setImportingCsv] = useState(false)
  const [syncingGateway, setSyncingGateway] = useState(false)

  const loadAdjustments = useCallback(
    async (overrides?: {
      page?: number
      size?: number
      eventId?: string
      account?: string
      eventName?: string
      symbol?: string
      direction?: string
      status?: string
      range?: [dayjs.Dayjs | null, dayjs.Dayjs | null] | null
    }) => {
      const page = overrides?.page ?? adjPage
      const size = overrides?.size ?? adjSize
      const eventId = overrides && 'eventId' in overrides ? overrides.eventId : adjFilterEventId
      const account = overrides && 'account' in overrides ? overrides.account : adjFilterAccount
      const eventName = overrides && 'eventName' in overrides ? overrides.eventName : adjFilterEventName
      const symbol = overrides && 'symbol' in overrides ? overrides.symbol : adjFilterSymbol
      const direction = overrides && 'direction' in overrides ? overrides.direction : adjFilterDirection
      const status = overrides && 'status' in overrides ? overrides.status : adjFilterStatus
      const range = overrides && 'range' in overrides ? overrides.range : adjFilterRange

      setAdjLoading(true)
      try {
        const res = await getCorporateActionAdjustments({
          eventId: eventId || undefined,
          tradeAccountId: account?.trim() || undefined,
          eventName: eventName?.trim() || undefined,
          symbol: symbol?.trim() || undefined,
          buySell: direction || undefined,
          status: status || undefined,
          startTime: range?.[0] ? range[0].format('YYYY-MM-DD HH:mm:ss') : undefined,
          endTime: range?.[1] ? range[1].format('YYYY-MM-DD HH:mm:ss') : undefined,
          current: page,
          size
        })
        if (res.success && res.data) {
          setAdjRows(res.data.records || [])
          setAdjTotal(Number(res.data.total || 0))
        }
      } finally {
        setAdjLoading(false)
      }
    },
    [
      adjPage,
      adjSize,
      adjFilterEventId,
      adjFilterAccount,
      adjFilterEventName,
      adjFilterSymbol,
      adjFilterDirection,
      adjFilterStatus,
      adjFilterRange
    ]
  )

  const loadEvents = useCallback(
    async (overrides?: { page?: number; size?: number; name?: string; symbolType?: string; status?: string }) => {
      const page = overrides?.page ?? eventPage
      const size = overrides?.size ?? eventSize
      const name = overrides && 'name' in overrides ? overrides.name : eventFilterName
      const symbolType = overrides && 'symbolType' in overrides ? overrides.symbolType : eventFilterSymbolType
      const status = overrides && 'status' in overrides ? overrides.status : eventFilterStatus

      setEventLoading(true)
      try {
        const res = await getCorporateActionEvents({
          eventName: name?.trim() || undefined,
          symbolType: symbolType || undefined,
          status: status || undefined,
          current: page,
          size
        })
        if (res.success && res.data) {
          setEventRows(res.data.records || [])
          setEventTotal(Number(res.data.total || 0))
        }
      } finally {
        setEventLoading(false)
      }
    },
    [eventPage, eventSize, eventFilterName, eventFilterSymbolType, eventFilterStatus]
  )

  useEffect(() => {
    if (activeTab === 'adjustments') {
      loadAdjustments()
    } else {
      loadEvents()
    }
  }, [activeTab, adjPage, adjSize, eventPage, eventSize])

  const displayedEvents = useMemo(() => {
    if (!eventFilterType) return eventRows
    return eventRows.filter((row) => (row.eventType || 'CASH_DIVIDEND') === eventFilterType)
  }, [eventRows, eventFilterType])

  useEffect(() => {
    if (!drawerOpen) return
    let active = true
    setSymbolsLoading(true)
    getCorporateActionSymbols(watchSymbolType)
      .then((res) => {
        if (active && res.success) {
          setSymbolOptions(res.data || [])
        }
      })
      .finally(() => {
        if (active) setSymbolsLoading(false)
      })
    return () => {
      active = false
    }
  }, [drawerOpen, watchSymbolType])

  useEffect(() => {
    if (!drawerOpen) return
    if (
      watchDividendCurrency &&
      watchAccountCurrency &&
      watchDividendCurrency.trim().toUpperCase() === watchAccountCurrency.trim().toUpperCase()
    ) {
      form.setFieldValue('exchangeRate', '1')
    }
  }, [drawerOpen, watchDividendCurrency, watchAccountCurrency, form])

  const handleRefresh = () => {
    if (activeTab === 'adjustments') {
      loadAdjustments()
    } else {
      loadEvents()
    }
  }

  const openCreateDrawer = () => {
    setEditingEvent(null)
    form.resetFields()
    form.setFieldsValue({
      eventType: 'CASH_DIVIDEND',
      serverName: 'VTS',
      symbolType: 'STOCK',
      calcTemplate: 'PER_SHARE',
      dividendCurrency: 'USD',
      accountCurrency: 'USD',
      currencyPrecision: 2,
      exchangeRate: '1',
      longTaxRate: '30',
      source: 'MANUAL'
    })
    setDrawerOpen(true)
  }

  const openEditDrawer = (record: CorporateActionEvent) => {
    setEditingEvent(record)
    form.setFieldsValue({
      eventType: (record.eventType as CorporateActionEventType) || 'CASH_DIVIDEND',
      eventName: record.eventName,
      serverName: record.serverName || 'VTS',
      symbolType: record.symbolType,
      symbol: record.symbol,
      calcTemplate: record.calcTemplate,
      exDividendDate: record.exDividendDate ? dayjs(record.exDividendDate) : undefined,
      recordDate: record.recordDate ? dayjs(record.recordDate) : null,
      paymentDate: record.paymentDate ? dayjs(record.paymentDate) : null,
      positionCutoffTime: record.positionCutoffTime ? dayjs(record.positionCutoffTime) : undefined,
      dividendCurrency: record.dividendCurrency,
      accountCurrency: record.accountCurrency,
      currencyPrecision: record.currencyPrecision,
      exchangeRate: record.exchangeRate !== undefined ? String(record.exchangeRate) : '1',
      dividendAmount: record.dividendAmount !== undefined ? String(record.dividendAmount) : undefined,
      longTaxRate: record.longTaxRate !== undefined ? String(record.longTaxRate) : '0',
      splitRatio: record.splitRatio !== undefined ? String(record.splitRatio) : undefined,
      source: record.source || 'MANUAL'
    })
    setDrawerOpen(true)
  }

  const toProofreadRecord = (e: CorporateActionEvent): CorporateActionProofreadRecord => ({
    id: e.id,
    symbol: e.symbol,
    eventType: (e.eventType as CorporateActionEventType) || 'CASH_DIVIDEND',
    exDividendDate: e.exDividendDate,
    recordDate: e.recordDate,
    paymentDate: e.paymentDate || e.exDividendDate,
    dividendAmount: isDividendType(e.eventType || 'CASH_DIVIDEND') ? e.dividendAmount : undefined,
    dividendCurrency: e.dividendCurrency,
    splitRatio: isSplitType(e.eventType || 'CASH_DIVIDEND') ? e.splitRatio : undefined,
    source: e.source || 'MANUAL',
    updateTime: e.updateTime || e.createTime,
    updateUser: e.updateUser || e.createUser
  })

  const handleSaveEvent = async () => {
    const values = await form.validateFields()
    const eventType = values.eventType || 'CASH_DIVIDEND'
    const candidate: CorporateActionProofreadRecord = {
      id: editingEvent?.id,
      symbol: values.symbol,
      eventType,
      exDividendDate: values.exDividendDate.format('YYYY-MM-DD'),
      recordDate: values.recordDate ? values.recordDate.format('YYYY-MM-DD') : undefined,
      paymentDate: values.paymentDate ? values.paymentDate.format('YYYY-MM-DD') : undefined,
      dividendAmount: isDividendType(eventType) ? values.dividendAmount : undefined,
      dividendCurrency: isDividendType(eventType) ? values.dividendCurrency?.trim().toUpperCase() : undefined,
      splitRatio: isSplitType(eventType) ? values.splitRatio?.trim() : undefined,
      source: values.source || 'MANUAL'
    }

    const others = eventRows.filter((e) => e.id !== editingEvent?.id).map(toProofreadRecord)
    const editIssues = proofreadCorporateActions([...others, candidate], { mode: 'edit' }).filter((issue) => issue.index === others.length)
    if (editIssues.length > 0) {
      antdMessage.error(zh ? editIssues[0].reasonZh : editIssues[0].reasonEn)
      return
    }

    let exchangeRateStr = '1'
    let dividendAmountStr = '0'
    let longTaxRateStr = '0'
    try {
      exchangeRateStr = normalizeDecimalString(values.exchangeRate, '1')
      dividendAmountStr = isDividendType(eventType) ? normalizeDecimalString(values.dividendAmount, '0') : '0'
      longTaxRateStr = isDividendType(eventType) ? normalizeDecimalString(values.longTaxRate, '0') : '0'
    } catch {
      antdMessage.error(t('汇率、分红金额或税率数值格式不正确', 'Invalid decimal format for FX rate, dividend amount, or tax rate'))
      return
    }

    setSavingEvent(true)
    try {
      const payload: SaveCorporateActionEventParams = {
        id: editingEvent?.id,
        eventType,
        eventName: values.eventName.trim(),
        serverName: values.serverName || 'VTS',
        symbolType: values.symbolType,
        symbol: values.symbol,
        calcTemplate: values.calcTemplate || 'PER_SHARE',
        exDividendDate: values.exDividendDate.format('YYYY-MM-DD'),
        recordDate: values.recordDate ? values.recordDate.format('YYYY-MM-DD') : undefined,
        paymentDate: values.paymentDate ? values.paymentDate.format('YYYY-MM-DD') : undefined,
        positionCutoffTime: values.positionCutoffTime.format('YYYY-MM-DD HH:mm:ss'),
        dividendCurrency: (values.dividendCurrency || 'USD').trim().toUpperCase(),
        accountCurrency: (values.accountCurrency || 'USD').trim().toUpperCase(),
        currencyPrecision: Number(values.currencyPrecision ?? 2),
        exchangeRate: exchangeRateStr,
        dividendAmount: dividendAmountStr,
        longTaxRate: longTaxRateStr,
        splitRatio: isSplitType(eventType) ? values.splitRatio?.trim() : undefined,
        source: values.source || 'MANUAL'
      }
      const res = await saveCorporateActionEvent(payload)
      if (res.success) {
        message.info(editingEvent ? t('事件已更新', 'Event updated') : t('事件创建成功', 'Event created'))
        setDrawerOpen(false)
        setActiveTab('events')
        setEventPage(1)
        loadEvents({ page: 1 })
      }
    } finally {
      setSavingEvent(false)
    }
  }

  const handleRunProofread = () => {
    const records = displayedEvents.map(toProofreadRecord)
    const issues = proofreadCorporateActions(records, { mode: 'scan' })
    setProofreadIssues(issues)
    setProofreadScanned(true)
  }

  const handleExportEventsCsv = () => {
    const records = displayedEvents.map(toProofreadRecord)
    const csv = exportCorporateActionsCsv(records)
    triggerCsvDownload('Dividend&Splits.csv', csv)
  }

  const handleImportCsvConfirm = async () => {
    const parsed = parseCorporateActionsCsv(importCsvText)
    if (parsed.records.length === 0) {
      antdMessage.error(
        t(
          '未解析到有效权息数据行，请检查 CSV 格式（需含 symbol, ex-dividend date 及 dividend 或 split）',
          'No valid corporate action rows parsed'
        )
      )
      return
    }
    setImportingCsv(true)
    try {
      const payloads: SaveCorporateActionEventParams[] = parsed.records.map((rec) => ({
        eventType: rec.eventType,
        eventName: `${rec.symbol} ${rec.exDividendDate} ${rec.eventType}`,
        serverName: 'VTS',
        symbolType: 'STOCK',
        symbol: rec.symbol,
        calcTemplate: 'PER_SHARE',
        exDividendDate: rec.exDividendDate || dayjs().format('YYYY-MM-DD'),
        recordDate: rec.recordDate,
        paymentDate: rec.paymentDate,
        positionCutoffTime: `${rec.exDividendDate || dayjs().format('YYYY-MM-DD')} 00:00:00`,
        dividendCurrency: rec.dividendCurrency || 'USD',
        accountCurrency: rec.dividendCurrency || 'USD',
        currencyPrecision: 2,
        exchangeRate: '1',
        dividendAmount:
          rec.dividendAmount !== undefined && rec.dividendAmount !== null ? normalizeDecimalString(rec.dividendAmount, '0') : '0',
        longTaxRate: '0',
        splitRatio: rec.splitRatio ? String(rec.splitRatio) : undefined,
        source: rec.source || 'CSV_IMPORT'
      }))
      const summary = await batchImportCorporateActionEvents(payloads)
      message.info(
        t(
          `CSV 导入完成：成功 ${summary.succeeded} 条，失败 ${summary.failed.length} 条，跳过 ${parsed.skipped} 行`,
          `CSV import done: ${summary.succeeded} succeeded, ${summary.failed.length} failed, ${parsed.skipped} skipped`
        )
      )
      setImportOpen(false)
      setImportCsvText('')
      setActiveTab('events')
      loadEvents({ page: 1 })
    } finally {
      setImportingCsv(false)
    }
  }

  const handleGatewaySync = async () => {
    setSyncingGateway(true)
    try {
      const res = await triggerCorporateActionGatewaySync()
      if (res?.success && res?.data?.triggered) {
        message.info(t('正在同步，请稍后...', 'Syncing corporate action gateways, please wait...'))
      } else if (res?.data?.noGateway || res?.code === 404 || res?.msg?.toLowerCase().includes('gateway')) {
        antdMessage.error(t('请先添加拆合股网关或现金分红网关！', 'Please add a Split or Cash Dividend gateway first!'))
      } else {
        antdMessage.error(t('同步失败，请重试！', 'Sync failed, please retry!'))
      }
    } catch {
      antdMessage.error(t('同步失败，请重试！', 'Sync failed, please retry!'))
    } finally {
      setSyncingGateway(false)
    }
  }

  const handleSnapshot = async (record: CorporateActionEvent) => {
    const res = await snapshotCorporateActionEvent(record.id)
    if (res.success && res.data) {
      message.info(t(`已生成持仓快照，共 ${res.data.snapshotCount} 笔持仓`, `Snapshot generated: ${res.data.snapshotCount} positions`))
      loadEvents()
    }
  }

  const handleSubmitReview = async (record: CorporateActionEvent) => {
    const res = await submitCorporateActionEvent(record.id)
    if (res.success) {
      message.info(t('已提交审核', 'Submitted for review'))
      loadEvents()
    }
  }

  const handleApprove = async (record: CorporateActionEvent) => {
    const res = await approveCorporateActionEvent(record.id)
    if (res.success) {
      message.info(t('审核已通过，可执行余额调整', 'Event approved'))
      loadEvents()
    }
  }

  const handleRejectConfirm = async () => {
    if (!rejectTarget) return
    setRejectSubmitting(true)
    try {
      const res = await rejectCorporateActionEvent(rejectTarget.id, rejectReason.trim())
      if (res.success) {
        message.info(t('事件已驳回', 'Event rejected'))
        setRejectTarget(null)
        setRejectReason('')
        loadEvents()
      }
    } finally {
      setRejectSubmitting(false)
    }
  }

  const handleDeleteEvent = async (record: CorporateActionEvent) => {
    const res = await deleteCorporateActionEvent(record.id)
    if (res.success) {
      message.info(t('事件已删除', 'Event deleted'))
      loadEvents()
    }
  }

  const handleExecuteAdjustments = async (payload: { adjustmentIds?: string[]; eventId?: string }) => {
    setExecuting(true)
    try {
      const res = await executeCorporateActionAdjustments(payload)
      if (res.success && res.data) {
        const { succeeded, skipped, failed } = res.data
        message.info(
          t(
            `余额调整完成：成功 ${succeeded} 笔，跳过 ${skipped} 笔，失败 ${failed} 笔`,
            `Executed: ${succeeded} succeeded, ${skipped} skipped, ${failed} failed`
          )
        )
        setAdjSelectedKeys([])
        if (activeTab === 'adjustments') {
          loadAdjustments()
        } else {
          loadEvents()
        }
      }
    } finally {
      setExecuting(false)
    }
  }

  const handleSkipAdjustment = async (record: CorporateActionAdjustment) => {
    const res = await skipCorporateActionAdjustment(record.id)
    if (res.success) {
      message.info(t('已跳过该明细', 'Adjustment skipped'))
      loadAdjustments()
    }
  }

  const openEventAdjustments = (record: CorporateActionEvent) => {
    setAdjFilterEventId(record.id)
    setAdjFilterEventName(record.eventName)
    setAdjPage(1)
    setActiveTab('adjustments')
    loadAdjustments({ page: 1, eventId: record.id, eventName: record.eventName })
  }

  const resetAdjFilters = () => {
    setAdjFilterEventId(undefined)
    setAdjFilterAccount('')
    setAdjFilterEventName('')
    setAdjFilterSymbol('')
    setAdjFilterDirection(undefined)
    setAdjFilterStatus(undefined)
    setAdjFilterRange(null)
    setAdjPage(1)
    setAdjSelectedKeys([])
    loadAdjustments({
      page: 1,
      eventId: undefined,
      account: '',
      eventName: '',
      symbol: '',
      direction: undefined,
      status: undefined,
      range: null
    })
  }

  const resetEventFilters = () => {
    setEventFilterName('')
    setEventFilterSymbolType(undefined)
    setEventFilterStatus(undefined)
    setEventFilterType(undefined)
    setEventPage(1)
    loadEvents({ page: 1, name: '', symbolType: undefined, status: undefined })
  }

  const symbolTypeLabel = useCallback(
    (code: string) => {
      const found = SYMBOL_TYPE_OPTIONS.find((item) => item.value === code)
      return found ? t(found.labelZh, found.labelEn) : code
    },
    [t]
  )

  const adjColumns: ColumnsType<CorporateActionAdjustment> = useMemo(
    () => [
      { title: t('客户 UID', 'Client UID'), dataIndex: 'userAccount', width: 120, render: (v, r) => v || r.clientId || '-' },
      { title: t('交易账号', 'Trade Account'), dataIndex: 'tradeAccountId', width: 130 },
      { title: t('服务器', 'Server'), dataIndex: 'serverName', width: 90, render: (v) => v || 'VTS' },
      { title: t('仓位 ID', 'Position ID'), dataIndex: 'positionId', width: 185 },
      { title: t('事件名称', 'Event Name'), dataIndex: 'eventName', width: 180, ellipsis: true },
      { title: t('交易品种', 'Symbol'), dataIndex: 'symbol', width: 110 },
      {
        title: t('方向', 'Direction'),
        dataIndex: 'buySell',
        width: 85,
        render: (v) => (v === 'BUY' ? <Tag color="green">{t('多单', 'BUY')}</Tag> : <Tag color="red">{t('空单', 'SELL')}</Tag>)
      },
      { title: t('持仓手数', 'Volume'), dataIndex: 'orderVolume', width: 100, align: 'right', render: (v) => formatNumber(v, 4) },
      { title: t('合约规模', 'Contract Size'), dataIndex: 'contractSize', width: 100, align: 'right', render: (v) => formatNumber(v, 2) },
      { title: t('税率 (%)', 'Tax (%)'), dataIndex: 'taxRate', width: 90, align: 'right', render: (v) => `${formatNumber(v, 2)}%` },
      {
        title: t('调整金额', 'Adjustment'),
        dataIndex: 'adjustmentAmount',
        width: 140,
        align: 'right',
        render: (v, r) => {
          const sign = getDecimalSign(v)
          const prefix = sign > 0 ? '+' : ''
          return (
            <span style={{ color: sign >= 0 ? '#16a34a' : '#dc2626', fontWeight: 600 }}>
              {prefix}
              {formatNumber(v, 4)} {r.accountCurrency}
            </span>
          )
        }
      },
      {
        title: t('调整状态', 'Status'),
        dataIndex: 'status',
        width: 105,
        render: (v, r) => {
          const meta = ADJ_STATUS_META[v] || { labelZh: v, labelEn: v, color: 'default' }
          const tag = <Tag color={meta.color}>{t(meta.labelZh, meta.labelEn)}</Tag>
          return r.errorMessage ? <Tooltip title={r.errorMessage}>{tag}</Tooltip> : tag
        }
      },
      { title: t('创建时间 (UTC+8)', 'Created At (UTC+8)'), dataIndex: 'createTime', width: 165 },
      {
        title: t('操作', 'Actions'),
        key: 'actions',
        fixed: 'right',
        width: 165,
        render: (_, record) => {
          const canExecute = record.eventStatus === 'APPROVED' && (record.status === 'PENDING' || record.status === 'FAILED')
          const canSkip = record.status === 'PENDING' || record.status === 'FAILED'
          return (
            <Space size={8}>
              {canExecute && (
                <Popconfirm
                  title={t('确认对该交易账号执行余额调整？', 'Execute balance adjustment for this account?')}
                  onConfirm={() => handleExecuteAdjustments({ adjustmentIds: [record.id] })}
                >
                  <a className="!text-primary font-medium text-sm">{t('执行调整', 'Execute')}</a>
                </Popconfirm>
              )}
              {canSkip && (
                <Popconfirm title={t('确认跳过该笔调整明细？', 'Skip this adjustment?')} onConfirm={() => handleSkipAdjustment(record)}>
                  <a className="text-gray-600 text-sm">{t('跳过', 'Skip')}</a>
                </Popconfirm>
              )}
              <a className="!text-primary text-sm" onClick={() => setDetailAdj(record)}>
                {t('详情', 'Details')}
              </a>
            </Space>
          )
        }
      }
    ],
    [t]
  )

  const eventColumns: ColumnsType<CorporateActionEvent> = useMemo(
    () => [
      {
        title: t('方案 / 事件类型', 'Event Type'),
        dataIndex: 'eventType',
        width: 140,
        render: (v: string) => {
          const key = (v as CorporateActionEventType) || 'CASH_DIVIDEND'
          const meta = CORPORATE_ACTION_EVENT_TYPE_META[key] || CORPORATE_ACTION_EVENT_TYPE_META.CASH_DIVIDEND
          return <Tag color={meta.color}>{t(meta.labelZh, meta.labelEn)}</Tag>
        }
      },
      { title: t('事件名称', 'Event Name'), dataIndex: 'eventName', width: 185, ellipsis: true },
      { title: t('交易品种类型', 'Symbol Type'), dataIndex: 'symbolType', width: 115, render: (v) => symbolTypeLabel(v) },
      { title: t('交易品种', 'Symbol'), dataIndex: 'symbol', width: 105 },
      { title: t('除权除息日', 'Ex-Date'), dataIndex: 'exDividendDate', width: 120 },
      { title: t('股权登记日', 'Record Date'), dataIndex: 'recordDate', width: 120, render: (v) => v || '--' },
      { title: t('派息日', 'Payment Date'), dataIndex: 'paymentDate', width: 120, render: (v) => v || '--' },
      {
        title: t('派息 / 拆合股参数', 'Dividend / Split Params'),
        key: 'params',
        width: 225,
        render: (_, r) => {
          const typeKey = r.eventType || 'CASH_DIVIDEND'
          return (
            <div className="text-xs leading-5">
              {isDividendType(typeKey) && (
                <div>
                  {formatNumber(r.dividendAmount, 8)} {r.dividendCurrency} /{' '}
                  {r.calcTemplate === 'PER_LOT' ? t('手', 'lot') : t('股', 'share')}
                </div>
              )}
              {isSplitType(typeKey) && (
                <div className="text-purple-700 font-medium">
                  {t('拆合股', 'Split')}: {formatSplitRatioLabel(r.splitRatio, typeKey, zh)} ({r.splitRatio || '--'})
                </div>
              )}
            </div>
          )
        }
      },
      {
        title: t('快照笔数', 'Snapshot'),
        dataIndex: 'snapshotCount',
        width: 90,
        align: 'right',
        render: (v, r) => (
          <a className="!text-primary font-medium" onClick={() => openEventAdjustments(r)}>
            {v ?? 0}
          </a>
        )
      },
      {
        title: t('事件状态', 'Status'),
        dataIndex: 'status',
        width: 105,
        render: (v, r) => {
          const meta = EVENT_STATUS_META[v] || { labelZh: v, labelEn: v, color: 'default' }
          const tag = <Tag color={meta.color}>{t(meta.labelZh, meta.labelEn)}</Tag>
          return r.reviewRemark ? <Tooltip title={r.reviewRemark}>{tag}</Tooltip> : tag
        }
      },
      {
        title: t('操作', 'Actions'),
        key: 'actions',
        fixed: 'right',
        width: 255,
        render: (_, record) => {
          const editable = record.status === 'DRAFT' || record.status === 'REJECTED'
          return (
            <Space size={8} wrap>
              {editable && (
                <>
                  <a className="!text-primary text-sm" onClick={() => openEditDrawer(record)}>
                    {t('编辑', 'Edit')}
                  </a>
                  <Popconfirm
                    title={t('将按截止时间重新统计符合条件的持仓，确认生成快照？', 'Generate position snapshot at cutoff time?')}
                    onConfirm={() => handleSnapshot(record)}
                  >
                    <a className="!text-primary text-sm">{t('持仓快照', 'Snapshot')}</a>
                  </Popconfirm>
                  <Popconfirm
                    title={t('确认提交该事件审核？若未生成快照将自动生成。', 'Submit this event for review?')}
                    onConfirm={() => handleSubmitReview(record)}
                  >
                    <a className="!text-primary text-sm">{t('提交审核', 'Submit')}</a>
                  </Popconfirm>
                  <Popconfirm
                    title={t('确认删除该事件及未执行的快照明细？', 'Delete this event and pending snapshot rows?')}
                    onConfirm={() => handleDeleteEvent(record)}
                  >
                    <a className="text-red-500 text-sm">{t('删除', 'Delete')}</a>
                  </Popconfirm>
                </>
              )}
              {record.status === 'PENDING_REVIEW' && (
                <>
                  <Popconfirm
                    title={t('确认审核通过该事件？', 'Approve this corporate action event?')}
                    onConfirm={() => handleApprove(record)}
                  >
                    <a className="!text-primary font-medium text-sm">{t('审核通过', 'Approve')}</a>
                  </Popconfirm>
                  <a
                    className="text-red-500 text-sm"
                    onClick={() => {
                      setRejectTarget(record)
                      setRejectReason('')
                    }}
                  >
                    {t('驳回', 'Reject')}
                  </a>
                  <a className="!text-primary text-sm" onClick={() => openEventAdjustments(record)}>
                    {t('明细', 'Details')}
                  </a>
                </>
              )}
              {record.status === 'APPROVED' && (
                <>
                  <Popconfirm
                    title={t('确认对该事件下所有待执行明细执行账户余额调整？', 'Execute all pending adjustments for this event?')}
                    onConfirm={() => handleExecuteAdjustments({ eventId: record.id })}
                  >
                    <a className="!text-primary font-medium text-sm">{t('执行调整', 'Execute All')}</a>
                  </Popconfirm>
                  <a className="!text-primary text-sm" onClick={() => openEventAdjustments(record)}>
                    {t('查看明细', 'View Details')}
                  </a>
                </>
              )}
            </Space>
          )
        }
      }
    ],
    [t, symbolTypeLabel, zh]
  )

  const renderFooterPager = (
    page: number,
    size: number,
    total: number,
    currentCount: number,
    onPageChange: (nextPage: number) => void,
    onSizeChange: (nextSize: number) => void
  ) => {
    const totalPages = Math.max(1, Math.ceil(total / size))
    return (
      <div className="flex items-center justify-end gap-3 pt-4 text-sm text-gray-500">
        <span>
          {t(`第 ${page} 页 · 本页 ${currentCount} 条 · 共 ${total} 条`, `Page ${page} · ${currentCount} shown · ${total} total`)}
        </span>
        <Button size="small" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          {t('上一页', 'Prev')}
        </Button>
        <Button size="small" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          {t('下一页', 'Next')}
        </Button>
        <Select
          size="small"
          value={size}
          style={{ width: 72 }}
          options={[10, 20, 50, 100].map((v) => ({ value: v, label: String(v) }))}
          onChange={(v) => {
            onSizeChange(v)
            onPageChange(1)
          }}
        />
      </div>
    )
  }

  return (
    <div className="p-6 min-h-full" style={{ background: 'var(--bg-base-gray)' }}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-semibold text-primary m-0 leading-tight">
            {t('公司行动 / 权息数据', 'Corporate Actions & Ex-Rights')}
          </h1>
          <p className="text-sm text-gray-500 mt-1 mb-0">
            {t(
              '现金分红、拆股、合股事件管理、9 条校对规则、CSV 导入导出及网关同步',
              'Cash dividends, stock splits & reverse splits, 9-rule proofreading, CSV import/export & gateway sync'
            )}
          </p>
        </div>
        <Space wrap>
          <Button icon={<SyncOutlined />} loading={syncingGateway} onClick={handleGatewaySync}>
            {t('同步网关', 'Gateway Sync')}
          </Button>
          <Button
            icon={<SafetyCertificateOutlined />}
            onClick={() => {
              setProofreadScanned(false)
              setProofreadIssues([])
              setProofreadOpen(true)
            }}
          >
            {t('权息校对 (9条规则)', 'Proofread (9 Rules)')}
          </Button>
          <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
            {t('导入 CSV', 'Import CSV')}
          </Button>
          <Button icon={<DownloadOutlined />} onClick={handleExportEventsCsv} disabled={displayedEvents.length === 0}>
            {t('导出 CSV', 'Export CSV')}
          </Button>
          <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
            {t('刷新', 'Refresh')}
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateDrawer}>
            {t('创建事件', 'Create Event')}
          </Button>
        </Space>
      </div>

      {/* UTC+8 Banner */}
      <Alert
        type="info"
        showIcon
        className="mb-4 rounded-lg"
        message={t(
          '本页时间均为 UTC+8。支持现金分红、拆股、合股及组合事件。',
          'All timestamps on this page are in UTC+8. Supports Cash Dividend, Stock Split, Reverse Split & Combined events.'
        )}
      />

      {/* Tabs */}
      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as 'adjustments' | 'events')}
        items={[
          { key: 'adjustments', label: t('现金调整明细', 'Cash Adjustments') },
          { key: 'events', label: t('权息事件列表', 'Corporate Action Events') }
        ]}
      />

      {/* Main Content Card */}
      <div className="bg-white rounded-xl border border-gray-200/80 p-4">
        {activeTab === 'adjustments' ? (
          <>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <Input
                allowClear
                placeholder={t('搜索交易账号', 'Search trade account')}
                style={{ width: 170 }}
                value={adjFilterAccount}
                onChange={(e) => setAdjFilterAccount(e.target.value)}
                onPressEnter={() => {
                  setAdjPage(1)
                  loadAdjustments({ page: 1 })
                }}
              />
              <Input
                allowClear
                placeholder={t('搜索事件名称', 'Search event name')}
                style={{ width: 175 }}
                value={adjFilterEventName}
                onChange={(e) => {
                  setAdjFilterEventId(undefined)
                  setAdjFilterEventName(e.target.value)
                }}
                onPressEnter={() => {
                  setAdjPage(1)
                  loadAdjustments({ page: 1, eventId: undefined })
                }}
              />
              <Input
                allowClear
                placeholder={t('搜索交易品种', 'Search symbol')}
                style={{ width: 155 }}
                value={adjFilterSymbol}
                onChange={(e) => setAdjFilterSymbol(e.target.value)}
                onPressEnter={() => {
                  setAdjPage(1)
                  loadAdjustments({ page: 1 })
                }}
              />
              <Select
                allowClear
                placeholder={t('方向', 'Direction')}
                style={{ width: 120 }}
                value={adjFilterDirection}
                onChange={(v) => setAdjFilterDirection(v)}
                options={[
                  { value: 'BUY', label: t('多单 (BUY)', 'Long (BUY)') },
                  { value: 'SELL', label: t('空单 (SELL)', 'Short (SELL)') }
                ]}
              />
              <Select
                allowClear
                placeholder={t('调整状态', 'Status')}
                style={{ width: 135 }}
                value={adjFilterStatus}
                onChange={(v) => setAdjFilterStatus(v)}
                options={Object.entries(ADJ_STATUS_META).map(([value, meta]) => ({
                  value,
                  label: t(meta.labelZh, meta.labelEn)
                }))}
              />
              <RangePicker
                showTime
                placeholder={[t('创建开始时间', 'Start time'), t('创建结束时间', 'End time')]}
                value={adjFilterRange}
                onChange={(vals) => setAdjFilterRange(vals)}
              />
              <Button
                type="primary"
                icon={<SearchOutlined />}
                onClick={() => {
                  setAdjPage(1)
                  loadAdjustments({ page: 1 })
                }}
              >
                {t('筛选', 'Filter')}
              </Button>
              <Button icon={<ReloadOutlined />} onClick={resetAdjFilters}>
                {t('重置', 'Reset')}
              </Button>
              {adjSelectedKeys.length > 0 && (
                <Popconfirm
                  title={t(
                    `确认批量执行选中的 ${adjSelectedKeys.length} 笔余额调整？`,
                    `Execute ${adjSelectedKeys.length} selected adjustments?`
                  )}
                  onConfirm={() => handleExecuteAdjustments({ adjustmentIds: adjSelectedKeys.map(String) })}
                >
                  <Button type="primary" loading={executing}>
                    {t(`批量执行调整 (${adjSelectedKeys.length})`, `Execute Selected (${adjSelectedKeys.length})`)}
                  </Button>
                </Popconfirm>
              )}
            </div>

            <Table<CorporateActionAdjustment>
              rowKey="id"
              loading={adjLoading}
              columns={adjColumns}
              dataSource={adjRows}
              pagination={false}
              scroll={{ x: 1620 }}
              rowSelection={{
                selectedRowKeys: adjSelectedKeys,
                onChange: setAdjSelectedKeys,
                getCheckboxProps: (record) => ({
                  disabled: !(record.eventStatus === 'APPROVED' && (record.status === 'PENDING' || record.status === 'FAILED'))
                })
              }}
            />
            {renderFooterPager(adjPage, adjSize, adjTotal, adjRows.length, setAdjPage, setAdjSize)}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <Input
                allowClear
                placeholder={t('搜索事件名称', 'Search event name')}
                style={{ width: 200 }}
                value={eventFilterName}
                onChange={(e) => setEventFilterName(e.target.value)}
                onPressEnter={() => {
                  setEventPage(1)
                  loadEvents({ page: 1 })
                }}
              />
              <Select
                allowClear
                placeholder={t('方案 / 事件类型', 'Event Type')}
                style={{ width: 170 }}
                value={eventFilterType}
                onChange={(v) => setEventFilterType(v)}
                options={(Object.keys(CORPORATE_ACTION_EVENT_TYPE_META) as CorporateActionEventType[]).map((key) => ({
                  value: key,
                  label: t(CORPORATE_ACTION_EVENT_TYPE_META[key].labelZh, CORPORATE_ACTION_EVENT_TYPE_META[key].labelEn)
                }))}
              />
              <Select
                allowClear
                placeholder={t('交易品种类型', 'Symbol Type')}
                style={{ width: 160 }}
                value={eventFilterSymbolType}
                onChange={(v) => setEventFilterSymbolType(v)}
                options={SYMBOL_TYPE_OPTIONS.map((item) => ({ value: item.value, label: t(item.labelZh, item.labelEn) }))}
              />
              <Select
                allowClear
                placeholder={t('事件状态', 'Event Status')}
                style={{ width: 150 }}
                value={eventFilterStatus}
                onChange={(v) => setEventFilterStatus(v)}
                options={Object.entries(EVENT_STATUS_META).map(([value, meta]) => ({
                  value,
                  label: t(meta.labelZh, meta.labelEn)
                }))}
              />
              <Button
                type="primary"
                icon={<SearchOutlined />}
                onClick={() => {
                  setEventPage(1)
                  loadEvents({ page: 1 })
                }}
              >
                {t('筛选', 'Filter')}
              </Button>
              <Button icon={<ReloadOutlined />} onClick={resetEventFilters}>
                {t('重置', 'Reset')}
              </Button>
            </div>

            <Table<CorporateActionEvent>
              rowKey="id"
              loading={eventLoading}
              columns={eventColumns}
              dataSource={displayedEvents}
              pagination={false}
              scroll={{ x: 1650 }}
            />
            {renderFooterPager(eventPage, eventSize, eventTotal, displayedEvents.length, setEventPage, setEventSize)}
          </>
        )}
      </div>

      {/* Create / Edit Event Drawer */}
      <Drawer
        title={editingEvent ? t('编辑权息事件', 'Edit Corporate Action Event') : t('创建权息事件', 'Create Corporate Action Event')}
        open={drawerOpen}
        width={700}
        destroyOnClose
        onClose={() => setDrawerOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button onClick={() => setDrawerOpen(false)}>{t('取消', 'Cancel')}</Button>
            <Button type="primary" loading={savingEvent} onClick={handleSaveEvent}>
              {t('保存', 'Save')}
            </Button>
          </div>
        }
      >
        <Form form={form} layout="vertical">
          <div className="text-sm font-semibold text-primary mb-3">{t('事件信息', 'Event Information')}</div>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label={t('事件类型 / 方案', 'Event Type')}
                name="eventType"
                rules={[{ required: true, message: t('请选择事件类型', 'Please select event type') }]}
              >
                <Select
                  options={(Object.keys(CORPORATE_ACTION_EVENT_TYPE_META) as CorporateActionEventType[]).map((key) => ({
                    value: key,
                    label: t(CORPORATE_ACTION_EVENT_TYPE_META[key].labelZh, CORPORATE_ACTION_EVENT_TYPE_META[key].labelEn)
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label={t('数据来源', 'Data Source')} name="source">
                <Input placeholder="MANUAL" maxLength={64} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            label={t('事件名称', 'Event Name')}
            name="eventName"
            rules={[{ required: true, message: t('请输入事件名称', 'Please enter event name') }]}
          >
            <Input maxLength={128} placeholder={t('例如：AAPL 2026 Q4 拆股 1拆4', 'e.g. AAPL 2026 Q4 4-for-1 Split')} />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label={t('服务器', 'Server')} name="serverName">
                <Input disabled />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={t('交易品种类型', 'Symbol Type')}
                name="symbolType"
                rules={[{ required: true, message: t('请选择交易品种类型', 'Please select symbol type') }]}
              >
                <Select
                  options={SYMBOL_TYPE_OPTIONS.map((item) => ({ value: item.value, label: t(item.labelZh, item.labelEn) }))}
                  onChange={() => form.setFieldValue('symbol', undefined)}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label={t('交易品种', 'Symbol')}
                name="symbol"
                rules={[{ required: true, message: t('请选择交易品种', 'Please select symbol') }]}
              >
                <Select
                  showSearch
                  loading={symbolsLoading}
                  placeholder={t('请选择交易品种', 'Select symbol')}
                  optionFilterProp="label"
                  options={symbolOptions.map((item) => ({
                    value: item.symbol,
                    label: `${item.symbol}${item.alias && item.alias !== item.symbol ? ` (${item.alias})` : ''} · ${t(
                      '合约规模',
                      'Size'
                    )} ${item.contractSize}`
                  }))}
                  onChange={(val) => {
                    const matched = symbolOptions.find((item) => item.symbol === val)
                    if (matched?.currency) {
                      form.setFieldValue('dividendCurrency', matched.currency.toUpperCase())
                    }
                  }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={t('持仓截止时间（UTC+8）', 'Position Cutoff Time (UTC+8)')}
                name="positionCutoffTime"
                rules={[{ required: true, message: t('请选择持仓截止时间', 'Please select cutoff time') }]}
              >
                <DatePicker showTime className="w-full" format="YYYY-MM-DD HH:mm:ss" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                label={t('除权除息日', 'Ex-Dividend / Split Date')}
                name="exDividendDate"
                rules={[{ required: true, message: t('请选择除权除息日', 'Please select ex-date') }]}
              >
                <DatePicker className="w-full" format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label={t('股权登记日', 'Record Date')} name="recordDate">
                <DatePicker className="w-full" format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                label={t('派息日', 'Payment Date')}
                name="paymentDate"
                rules={isDividendType(watchEventType) ? [{ required: true, message: t('请选择派息日', 'Please select payment date') }] : []}
              >
                <DatePicker className="w-full" format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
          </Row>

          {/* Split / Reverse Split Parameters */}
          {isSplitType(watchEventType) && (
            <>
              <div className="text-sm font-semibold text-primary mt-2 mb-3">{t('拆合股参数', 'Split / Reverse-Split Parameters')}</div>
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item
                    label={t('每股拆合股比例 (如 4/1 或 1/4)', 'Split Ratio (e.g. 4/1 or 1/4)')}
                    name="splitRatio"
                    rules={[{ required: true, message: t('请输入拆合股比例', 'Please enter split ratio') }]}
                    extra={
                      watchSplitRatio
                        ? `${t('展示预览', 'Preview')}: ${formatSplitRatioLabel(watchSplitRatio, watchEventType, zh)}`
                        : t('拆股示例: 4/1 (1拆4)；合股示例: 1/4 (4合1)', 'Split: 4/1 (1-for-4); Reverse Split: 1/4 (4-for-1)')
                    }
                  >
                    <Input placeholder={watchEventType === 'REVERSE_SPLIT' ? '1/4' : '4/1'} />
                  </Form.Item>
                </Col>
              </Row>
            </>
          )}

          {/* Cash Dividend Parameters */}
          {isDividendType(watchEventType) && (
            <>
              <div className="text-sm font-semibold text-primary mt-2 mb-3">{t('现金分红结算参数', 'Cash Dividend Parameters')}</div>
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item label={t('计算模板', 'Calculation Template')} name="calcTemplate" rules={[{ required: true }]}>
                    <Select options={CALC_TEMPLATE_OPTIONS.map((item) => ({ value: item.value, label: t(item.labelZh, item.labelEn) }))} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item label={t('分红币种', 'Dividend Currency')} name="dividendCurrency" rules={[{ required: true }]}>
                    <Input placeholder="USD" maxLength={16} />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col span={8}>
                  <Form.Item label={t('账户币种', 'Account Currency')} name="accountCurrency" rules={[{ required: true }]}>
                    <Input placeholder="USD" maxLength={16} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label={t('币种精度', 'Currency Precision')} name="currencyPrecision" rules={[{ required: true }]}>
                    <InputNumber className="w-full" min={0} max={8} precision={0} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label={t('汇率', 'Exchange Rate')} name="exchangeRate" rules={[{ required: true }]}>
                    <InputNumber<string> stringMode className="w-full" min="0.00000001" step="0.01" />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item
                    label={
                      watchCalcTemplate === 'PER_LOT' ? t('每手分红金额', 'Dividend per Lot') : t('每股分红金额', 'Dividend per Share')
                    }
                    name="dividendAmount"
                    rules={[{ required: true }]}
                  >
                    <InputNumber<string> stringMode className="w-full" min="0.00000001" step="0.01" placeholder="0.25" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item label={t('多仓税率（%）', 'Long Tax Rate (%)')} name="longTaxRate" rules={[{ required: true }]}>
                    <InputNumber<string> stringMode className="w-full" min="0" max="100" step="1" placeholder="30" />
                  </Form.Item>
                </Col>
              </Row>
            </>
          )}
        </Form>
      </Drawer>

      {/* 9-Rule Proofread Drawer */}
      <Drawer
        title={t('权息数据校对（9 条规则）', 'Corporate Action Proofread (9 Rules)')}
        open={proofreadOpen}
        width={820}
        onClose={() => setProofreadOpen(false)}
      >
        <Alert
          type="info"
          showIcon
          className="mb-4"
          message={t(
            '拆合股与现金分红将分别扫描：1.拆合股重复日期 2.分红重复日期 3.金额/比例<=0 4.分红缺金额 5.分红缺派息日/币种 6.拆合股缺比例 7.组合缺金额或比例 8.缺除权除息日 9.日期超过未来360天',
            'Scans splits & dividends separately: 1.Dup split dates 2.Dup dividend dates 3.Amount/ratio<=0 4.Missing dividend 5.Missing payment date/currency 6.Missing split ratio 7.Combined missing fields 8.Missing ex-date 9.Date > 360d future'
          )}
        />
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs text-gray-500">
            {t(`当前待扫描事件数：${displayedEvents.length}`, `Events queued for scan: ${displayedEvents.length}`)}
          </span>
          <Button type="primary" icon={<SafetyCertificateOutlined />} onClick={handleRunProofread}>
            {t('开始校对', 'Start Proofread')}
          </Button>
        </div>

        <Table<CorporateActionProofreadIssue>
          rowKey={(r, idx) => `${r.index}_${r.ruleCode}_${idx}`}
          size="small"
          dataSource={proofreadIssues}
          pagination={{ pageSize: 10 }}
          locale={{
            emptyText: proofreadScanned
              ? t('未发现权息数据异常', 'No corporate action issues detected')
              : t('点击“开始校对”执行 9 条规则检查', 'Click "Start Proofread" to run all 9 rules')
          }}
          columns={[
            {
              title: t('规则', 'Rule'),
              dataIndex: 'ruleCode',
              width: 85,
              render: (code: number) => <Tag color="red">{t(`错误 ${code}`, `Rule ${code}`)}</Tag>
            },
            {
              title: t('品种', 'Symbol'),
              width: 100,
              render: (_v, row) => row.record.symbol
            },
            {
              title: t('方案', 'Type'),
              width: 130,
              render: (_v, row) => {
                const meta = CORPORATE_ACTION_EVENT_TYPE_META[row.record.eventType as CorporateActionEventType]
                return meta ? t(meta.labelZh, meta.labelEn) : row.record.eventType
              }
            },
            {
              title: t('除权除息日', 'Ex-Date'),
              width: 115,
              render: (_v, row) => row.record.exDividendDate || '--'
            },
            {
              title: t('问题描述', 'Issue'),
              render: (_v, row) => (zh ? row.reasonZh : row.reasonEn)
            },
            {
              title: t('操作', 'Action'),
              width: 110,
              render: (_v, row) => {
                const matched = displayedEvents[row.index]
                if (!matched) return '--'
                return (
                  <Space size={8}>
                    <a
                      className="!text-primary text-xs"
                      onClick={() => {
                        setProofreadOpen(false)
                        openEditDrawer(matched)
                      }}
                    >
                      {t('修正', 'Fix')}
                    </a>
                    <Popconfirm title={t('确定要删除该条错误数据吗？', 'Delete this event?')} onConfirm={() => handleDeleteEvent(matched)}>
                      <a className="text-red-500 text-xs">{t('删除', 'Delete')}</a>
                    </Popconfirm>
                  </Space>
                )
              }
            }
          ]}
        />
      </Drawer>

      {/* CSV Import Modal */}
      <Modal
        title={t('从 CSV 导入权息数据', 'Import Corporate Actions from CSV')}
        open={importOpen}
        confirmLoading={importingCsv}
        onOk={handleImportCsvConfirm}
        onCancel={() => setImportOpen(false)}
        width={700}
      >
        <p className="text-xs text-gray-500 mb-2">
          {t(
            '列顺序不限，至少需包含 symbol、ex-dividend date 以及 dividend 或 split 其中之一。',
            'Order-independent headers; requires symbol, ex-dividend date, and at least one of dividend or split.'
          )}
        </p>
        <Input.TextArea
          rows={8}
          value={importCsvText}
          onChange={(e) => setImportCsvText(e.target.value)}
          placeholder="symbol,type,ex-dividend date,record date,dividend,currency,payment date,split,source&#10;AAPL,Cash Dividend,2026-08-10,2026-08-11,0.25,USD,2026-08-15,,CSV_IMPORT&#10;TSLA,Stock Split,2026-09-01,2026-09-02,,,,4/1,CSV_IMPORT"
        />
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        title={t('驳回公司行动事件', 'Reject Corporate Action Event')}
        open={Boolean(rejectTarget)}
        confirmLoading={rejectSubmitting}
        onOk={handleRejectConfirm}
        onCancel={() => setRejectTarget(null)}
      >
        <p className="text-sm text-gray-600 mb-2">
          {t('事件名称', 'Event')}: <strong>{rejectTarget?.eventName}</strong>
        </p>
        <Input.TextArea
          rows={3}
          maxLength={500}
          placeholder={t('请输入驳回原因（可选）', 'Enter rejection reason (optional)')}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </Modal>

      {/* Adjustment Calculation Detail Modal */}
      <Modal
        title={t('现金调整明细详情', 'Cash Adjustment Details')}
        open={Boolean(detailAdj)}
        footer={
          <Button type="primary" onClick={() => setDetailAdj(null)}>
            {t('关闭', 'Close')}
          </Button>
        }
        onCancel={() => setDetailAdj(null)}
        width={620}
      >
        {detailAdj && (
          <Descriptions bordered column={2} size="small">
            <Descriptions.Item label={t('事件名称', 'Event')} span={2}>
              {detailAdj.eventName}
            </Descriptions.Item>
            <Descriptions.Item label={t('客户 UID', 'Client UID')}>{detailAdj.userAccount || detailAdj.clientId || '-'}</Descriptions.Item>
            <Descriptions.Item label={t('交易账号', 'Trade Account')}>{detailAdj.tradeAccountId}</Descriptions.Item>
            <Descriptions.Item label={t('仓位 ID', 'Position ID')}>{detailAdj.positionId}</Descriptions.Item>
            <Descriptions.Item label={t('交易品种', 'Symbol')}>{detailAdj.symbol}</Descriptions.Item>
            <Descriptions.Item label={t('方向', 'Direction')}>
              {detailAdj.buySell === 'BUY' ? t('多单 (BUY)', 'Long (BUY)') : t('空单 (SELL)', 'Short (SELL)')}
            </Descriptions.Item>
            <Descriptions.Item label={t('持仓手数 / 合约规模', 'Volume / Size')}>
              {formatNumber(detailAdj.orderVolume, 4)} × {formatNumber(detailAdj.contractSize, 2)}
            </Descriptions.Item>
            <Descriptions.Item label={t('分红单价', 'Dividend Rate')}>
              {formatNumber(detailAdj.dividendAmount, 4)} {detailAdj.dividendCurrency}
            </Descriptions.Item>
            <Descriptions.Item label={t('税前金额', 'Gross Amount')}>
              {formatNumber(detailAdj.grossAmount, 4)} {detailAdj.dividendCurrency}
            </Descriptions.Item>
            <Descriptions.Item label={t('代扣税额', 'Withholding Tax')}>
              {formatNumber(detailAdj.taxAmount, 4)} {detailAdj.dividendCurrency} ({formatNumber(detailAdj.taxRate, 2)}%)
            </Descriptions.Item>
            <Descriptions.Item label={t('结算汇率', 'FX Rate')}>{formatNumber(detailAdj.exchangeRate, 6)}</Descriptions.Item>
            <Descriptions.Item label={t('最终调整金额', 'Adjustment Amount')} span={2}>
              <strong style={{ color: getDecimalSign(detailAdj.adjustmentAmount) >= 0 ? '#16a34a' : '#dc2626' }}>
                {getDecimalSign(detailAdj.adjustmentAmount) > 0 ? '+' : ''}
                {formatNumber(detailAdj.adjustmentAmount, 4)} {detailAdj.accountCurrency}
              </strong>
            </Descriptions.Item>
            <Descriptions.Item label={t('调整状态', 'Status')}>
              {t(
                ADJ_STATUS_META[detailAdj.status]?.labelZh || detailAdj.status,
                ADJ_STATUS_META[detailAdj.status]?.labelEn || detailAdj.status
              )}
            </Descriptions.Item>
            <Descriptions.Item label={t('资金流水号', 'Ledger Order No')}>{detailAdj.moneyRecordOrderNo || '-'}</Descriptions.Item>
            <Descriptions.Item label={t('执行人', 'Executed By')}>{detailAdj.executedBy || '-'}</Descriptions.Item>
            <Descriptions.Item label={t('执行时间 (UTC+8)', 'Executed At (UTC+8)')}>{detailAdj.executedAt || '-'}</Descriptions.Item>
            {detailAdj.errorMessage && (
              <Descriptions.Item label={t('失败原因', 'Error')} span={2}>
                <span className="text-red-500">{detailAdj.errorMessage}</span>
              </Descriptions.Item>
            )}
          </Descriptions>
        )}
      </Modal>
    </div>
  )
}
