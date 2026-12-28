import { CopyOutlined, DownloadOutlined, EyeOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { getLocale, useModel } from '@umijs/max'
import type { MenuProps } from 'antd'
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Descriptions,
  Drawer,
  Dropdown,
  Input,
  message as antdMessage,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import { saveAs } from 'file-saver'
import { useEffect, useMemo, useState } from 'react'

import { getStructuredAuditLogs, type LogKind, type LogRecord } from '@/services/api/systemLog'
import { collectCsvRows, CSV_ROW_LIMIT } from '@/utils/filteredCsv'
import { message } from '@/utils/message'

import {
  AUDIT_LOG_CATEGORIES,
  AUDIT_TIME_PRESETS,
  type AuditLogCategory,
  type AuditLogLevel,
  type AuditTimePreset,
  buildAuditLogCsv,
  filterStructuredLogs,
  formatCopyLine,
  getEntityPivots,
  MAX_AUDIT_RANGE_DAYS,
  parseStructuredLog,
  resolveAuditTimePresetRange,
  type StructuredAuditLogItem,
  validateAuditDateRange
} from './model'

type StructuredAuditLogProps = {
  kind: LogKind
}

const COPY = {
  'zh-CN': {
    searchPlaceholder: '搜索日志内容 / 实体 ID（如账户、订单、品种）',
    searchBtn: '搜索',
    levelPlaceholder: '所有等级',
    categoryPlaceholder: '所有类别（支持多选，共 12 类）',
    allLevels: '所有等级',
    levelInfo: '普通',
    levelWarn: '警告',
    levelError: '错误',
    exportCsv: '导出至文件 (CSV)',
    refresh: '刷新',
    timeCol: '时间',
    contentCol: '内容',
    categoryCol: '类别',
    levelCol: '等级',
    sourceCol: '来源',
    actionCol: '操作',
    copyBtn: '复制',
    detailBtn: '详情',
    copied: '已复制到剪贴板',
    exportEmpty: '当前无可导出的日志记录',
    exportDone: 'CSV 导出已开始',
    exportFailed: '导出失败，请稍后重试',
    exportLimit: `查询结果超过 ${CSV_ROW_LIMIT} 条，请缩小日期范围后再导出`,
    rangeHint: '为保障查询性能，已移除超过 3 个月的历史范围选项，单次查询最大支持近 3 个月。',
    pivotTip: '点击实体标签或右键行，可直接填入搜索框执行关联检索',
    pivotSearchPrefix: '搜索',
    drawerTitle: '结构化审计日志详情',
    totalCount: '共 {count} 条'
  },
  'zh-TW': {
    searchPlaceholder: '搜尋日誌內容 / 實體 ID（如帳戶、訂單、品種）',
    searchBtn: '搜尋',
    levelPlaceholder: '所有等級',
    categoryPlaceholder: '所有類別（支援多選，共 12 類）',
    allLevels: '所有等級',
    levelInfo: '普通',
    levelWarn: '警告',
    levelError: '錯誤',
    exportCsv: '匯出至檔案 (CSV)',
    refresh: '重新整理',
    timeCol: '時間',
    contentCol: '內容',
    categoryCol: '類別',
    levelCol: '等級',
    sourceCol: '來源',
    actionCol: '操作',
    copyBtn: '複製',
    detailBtn: '詳情',
    copied: '已複製到剪貼簿',
    exportEmpty: '目前無可匯出的日誌記錄',
    exportDone: 'CSV 匯出已開始',
    exportFailed: '匯出失敗，請稍後重試',
    exportLimit: `查詢結果超過 ${CSV_ROW_LIMIT} 筆，請縮小日期範圍後再匯出`,
    rangeHint: '為保障查詢效能，已移除超過 3 個月的歷史範圍選項，單次查詢最大支援近 3 個月。',
    pivotTip: '點擊實體標籤或右鍵列，可直接填入搜尋框執行關聯檢索',
    pivotSearchPrefix: '搜尋',
    drawerTitle: '結構化稽核日誌詳情',
    totalCount: '共 {count} 筆'
  },
  'en-US': {
    searchPlaceholder: 'Search content / entity ID (account, order, symbol...)',
    searchBtn: 'Search',
    levelPlaceholder: 'All Levels',
    categoryPlaceholder: 'All Categories (12 modules, multi-select)',
    allLevels: 'All Levels',
    levelInfo: 'Info',
    levelWarn: 'Warning',
    levelError: 'Error',
    exportCsv: 'Export CSV',
    refresh: 'Refresh',
    timeCol: 'Time',
    contentCol: 'Content',
    categoryCol: 'Category',
    levelCol: 'Level',
    sourceCol: 'Source',
    actionCol: 'Action',
    copyBtn: 'Copy',
    detailBtn: 'Details',
    copied: 'Copied to clipboard',
    exportEmpty: 'No log records to export',
    exportDone: 'CSV export started',
    exportFailed: 'Export failed. Please try again.',
    exportLimit: `More than ${CSV_ROW_LIMIT} records. Narrow the date range and try again.`,
    rangeHint: 'Date range is capped at 3 months (older unbounded presets removed for query stability).',
    pivotTip: 'Click an entity badge or right-click a row to pivot-search by that entity ID.',
    pivotSearchPrefix: 'Pivot search',
    drawerTitle: 'Structured Audit Log Detail',
    totalCount: '{count} items'
  }
} as const

export default function StructuredAuditLog({ kind }: StructuredAuditLogProps) {
  const locale = getLocale()
  const normalizedLocale: 'zh-CN' | 'zh-TW' | 'en-US' = locale === 'en-US' ? 'en-US' : locale === 'zh-TW' ? 'zh-TW' : 'zh-CN'
  const t = COPY[normalizedLocale]
  const { initialState } = useModel('@@initialState')
  const account = initialState?.currentUser?.account

  const [keyword, setKeyword] = useState<string>('')
  const [appliedKeyword, setAppliedKeyword] = useState<string>('')
  const [preset, setPreset] = useState<AuditTimePreset>('this_week')
  const [dateRange, setDateRange] = useState<[string, string]>(() => resolveAuditTimePresetRange('this_week'))
  const [level, setLevel] = useState<'ALL' | AuditLogLevel>('ALL')
  const [categories, setCategories] = useState<AuditLogCategory[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [exporting, setExporting] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [rawItems, setRawItems] = useState<StructuredAuditLogItem[]>([])
  const [detail, setDetail] = useState<StructuredAuditLogItem | undefined>(undefined)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(20)
  const [totalFromServer, setTotalFromServer] = useState<number>(0)

  const categoryLabelMap = useMemo(
    () =>
      new Map(AUDIT_LOG_CATEGORIES.map((c) => [c.key, normalizedLocale === 'en-US' ? c.en : normalizedLocale === 'zh-TW' ? c.tw : c.zh])),
    [normalizedLocale]
  )

  const query = useMemo(
    () => ({ kind, account, startTime: dateRange[0], endTime: dateRange[1], keyword: appliedKeyword }),
    [kind, account, dateRange, appliedKeyword]
  )
  const filters = useMemo(() => ({ keyword: appliedKeyword, level, categories }), [appliedKeyword, level, categories])

  useEffect(() => {
    let active = true
    setLoading(true)
    void getStructuredAuditLogs({ ...query, current: currentPage, size: pageSize })
      .then((res) => {
        if (!active) return
        const records = Array.isArray(res?.data?.records) ? res.data.records : []
        setRawItems(records.map((rec, idx) => parseStructuredLog(rec, kind, idx)))
        setTotalFromServer(Number(res?.data?.total ?? records.length))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [query, kind, currentPage, pageSize, refresh])

  const filteredItems = useMemo(() => filterStructuredLogs(rawItems, filters), [rawItems, filters])

  const handleSearch = (nextKeyword?: string) => {
    const target = (nextKeyword !== undefined ? nextKeyword : keyword).trim()
    setKeyword(target)
    setAppliedKeyword(target)
    setCurrentPage(1)
    if (target === appliedKeyword && currentPage === 1) setRefresh((value) => value + 1)
  }

  const handlePresetChange = (nextPreset: AuditTimePreset) => {
    setPreset(nextPreset)
    const range = resolveAuditTimePresetRange(nextPreset)
    setDateRange(range)
    setCurrentPage(1)
  }

  const handleCustomRangeChange = (dates: [Dayjs | null, Dayjs | null] | null) => {
    if (!dates || !dates[0] || !dates[1]) return
    const start = dates[0].format('YYYY-MM-DD')
    const end = dates[1].format('YYYY-MM-DD')
    const check = validateAuditDateRange(start, end)
    if (!check.valid) {
      antdMessage.error(check.message || '日志查询时间范围不能超过近 3 个月')
      return
    }
    setDateRange([start, end])
    setCurrentPage(1)
  }

  const handleCopy = async (item: StructuredAuditLogItem) => {
    const line = formatCopyLine(item)
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(line)
      }
      message.info(t.copied)
    } catch {
      message.info(line)
    }
  }

  const handleExportCsv = async () => {
    setExporting(true)
    try {
      const rows = await collectCsvRows<LogRecord>(({ current, pageSize: size }) => getStructuredAuditLogs({ ...query, current, size }))
      const items = filterStructuredLogs(
        rows.map((row, idx) => parseStructuredLog(row, kind, idx)),
        filters
      )
      if (!items.length) {
        antdMessage.warning(t.exportEmpty)
        return
      }
      const csv = buildAuditLogCsv(items, normalizedLocale)
      const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
      saveAs(blob, `audit_logs_${kind}_${dayjs().format('YYYYMMDD_HHmmss')}.csv`)
      message.info(t.exportDone)
    } catch (error) {
      antdMessage.error(error instanceof RangeError ? t.exportLimit : t.exportFailed)
    } finally {
      setExporting(false)
    }
  }

  const buildRowContextMenu = (record: StructuredAuditLogItem): MenuProps => {
    const pivots = getEntityPivots(record)
    const items: MenuProps['items'] = [
      {
        key: 'copy',
        icon: <CopyOutlined />,
        label: t.copyBtn,
        onClick: () => void handleCopy(record)
      },
      {
        key: 'detail',
        icon: <EyeOutlined />,
        label: t.detailBtn,
        onClick: () => setDetail(record)
      },
      ...(pivots.length > 0 ? [{ type: 'divider' as const }] : []),
      ...pivots.map((pivot) => ({
        key: `pivot-${pivot.kind}-${pivot.value}`,
        icon: <SearchOutlined />,
        label: `${t.pivotSearchPrefix} ${pivot.label}: ${pivot.value}`,
        onClick: () => handleSearch(pivot.value)
      }))
    ]
    return { items }
  }

  const levelTag = (lvl: AuditLogLevel) => {
    if (lvl === 'ERROR') return <Tag color="error">{t.levelError}</Tag>
    if (lvl === 'WARN') return <Tag color="warning">{t.levelWarn}</Tag>
    return <Tag color="default">{t.levelInfo}</Tag>
  }

  const columns: ColumnsType<StructuredAuditLogItem> = [
    {
      title: t.timeCol,
      dataIndex: 'timestamp',
      width: 195,
      fixed: 'left',
      render: (val: string) => <span className="font-mono text-xs">{val}</span>
    },
    {
      title: t.contentCol,
      dataIndex: 'content',
      render: (_, record) => {
        const pivots = getEntityPivots(record)
        return (
          <Dropdown menu={buildRowContextMenu(record)} trigger={['contextMenu']}>
            <div className="space-y-1 cursor-context-menu">
              <div className="text-sm break-all">{record.content}</div>
              {pivots.length > 0 && (
                <Space wrap size={[4, 4]}>
                  {pivots.map((p) => (
                    <Tooltip key={`${p.kind}-${p.value}`} title={`${t.pivotSearchPrefix} ${p.label}: ${p.value}`}>
                      <Tag color="blue" className="cursor-pointer !text-xs" onClick={() => handleSearch(p.value)}>
                        {p.label}: {p.value}
                      </Tag>
                    </Tooltip>
                  ))}
                </Space>
              )}
            </div>
          </Dropdown>
        )
      }
    },
    {
      title: t.categoryCol,
      dataIndex: 'category',
      width: 110,
      render: (cat: AuditLogCategory) => <Tag color="geekblue">{categoryLabelMap.get(cat) || cat}</Tag>
    },
    {
      title: t.levelCol,
      dataIndex: 'level',
      width: 90,
      render: (lvl: AuditLogLevel) => levelTag(lvl)
    },
    {
      title: t.sourceCol,
      dataIndex: 'source',
      width: 180,
      render: (_, record) => (
        <div className="text-xs">
          <div>{record.source}</div>
          {record.sourceIp && <Typography.Text type="secondary">{record.sourceIp}</Typography.Text>}
        </div>
      )
    },
    {
      title: t.actionCol,
      key: 'action',
      width: 130,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          <Button type="link" size="small" icon={<CopyOutlined />} onClick={() => void handleCopy(record)}>
            {t.copyBtn}
          </Button>
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => setDetail(record)}>
            {t.detailBtn}
          </Button>
        </Space>
      )
    }
  ]

  const minAllowedDate = dayjs()
    .subtract(MAX_AUDIT_RANGE_DAYS - 1, 'day')
    .startOf('day')

  return (
    <div className="space-y-3">
      <Card size="small">
        <div className="flex flex-wrap items-center gap-3">
          <Input.Search
            allowClear
            style={{ width: 290 }}
            value={keyword}
            placeholder={t.searchPlaceholder}
            enterButton={t.searchBtn}
            onChange={(e) => setKeyword(e.target.value)}
            onSearch={(val) => handleSearch(val)}
          />

          <Select<AuditTimePreset>
            style={{ width: 120 }}
            value={preset}
            onChange={handlePresetChange}
            options={AUDIT_TIME_PRESETS.map((p) => ({
              value: p.key,
              label: normalizedLocale === 'en-US' ? p.en : normalizedLocale === 'zh-TW' ? p.tw : p.zh
            }))}
          />

          <DatePicker.RangePicker
            allowClear={false}
            value={[dayjs(dateRange[0]), dayjs(dateRange[1])]}
            disabledDate={(cur) => Boolean(cur && (cur.isAfter(dayjs().endOf('day')) || cur.isBefore(minAllowedDate)))}
            onChange={handleCustomRangeChange}
          />

          <Select<'ALL' | AuditLogLevel>
            style={{ width: 115 }}
            value={level}
            placeholder={t.levelPlaceholder}
            onChange={(val) => {
              setLevel(val)
              setCurrentPage(1)
            }}
            options={[
              { value: 'ALL', label: t.allLevels },
              { value: 'INFO', label: t.levelInfo },
              { value: 'WARN', label: t.levelWarn },
              { value: 'ERROR', label: t.levelError }
            ]}
          />

          <Select<AuditLogCategory[]>
            mode="multiple"
            allowClear
            maxTagCount="responsive"
            style={{ minWidth: 230, maxWidth: 340 }}
            value={categories}
            placeholder={t.categoryPlaceholder}
            onChange={setCategories}
            options={AUDIT_LOG_CATEGORIES.map((c) => ({
              value: c.key,
              label: normalizedLocale === 'en-US' ? c.en : normalizedLocale === 'zh-TW' ? c.tw : c.zh
            }))}
          />

          <Space className="ml-auto">
            <Button icon={<DownloadOutlined />} loading={exporting} onClick={handleExportCsv}>
              {t.exportCsv}
            </Button>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={() => setRefresh((value) => value + 1)}>
              {t.refresh}
            </Button>
          </Space>
        </div>

        <Alert type="info" showIcon className="mt-3" message={`${t.rangeHint} ${t.pivotTip}`} />
      </Card>

      <Card size="small">
        <Table<StructuredAuditLogItem>
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={filteredItems}
          size="middle"
          scroll={{ x: 1000 }}
          pagination={{
            current: currentPage,
            pageSize,
            total: totalFromServer,
            showSizeChanger: true,
            showTotal: (total) => t.totalCount.replace('{count}', String(total)),
            onChange: (page, size) => {
              setCurrentPage(page)
              setPageSize(size)
            }
          }}
        />
      </Card>

      <Drawer title={t.drawerTitle} open={Boolean(detail)} onClose={() => setDetail(undefined)} width={560}>
        {detail && (
          <Descriptions
            bordered
            size="small"
            column={1}
            items={[
              { key: 'id', label: 'ID', children: detail.id },
              { key: 'timestamp', label: t.timeCol, children: detail.timestamp },
              { key: 'level', label: t.levelCol, children: levelTag(detail.level) },
              { key: 'category', label: t.categoryCol, children: categoryLabelMap.get(detail.category) || detail.category },
              { key: 'source', label: t.sourceCol, children: detail.source },
              { key: 'sourceIp', label: 'Source IP', children: detail.sourceIp || '—' },
              { key: 'content', label: t.contentCol, children: detail.content },
              { key: 'account', label: 'belong_account', children: detail.belongAccount || '—' },
              { key: 'group', label: 'belong_group', children: detail.belongGroup || '—' },
              { key: 'user', label: 'belong_user', children: detail.belongUser || '—' },
              { key: 'order', label: 'belong_order', children: detail.belongOrder || '—' },
              { key: 'symbol', label: 'belong_symbol', children: detail.belongSymbol || '—' },
              { key: 'uri', label: 'Request URI', children: detail.requestUri || '—' }
            ]}
          />
        )}
      </Drawer>
    </div>
  )
}
