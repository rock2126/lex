import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CopyOutlined,
  EditOutlined,
  FileExcelOutlined,
  SearchOutlined,
  SortAscendingOutlined,
  SortDescendingOutlined,
  SwapOutlined
} from '@ant-design/icons'
import { FormattedMessage, useIntl, useSearchParams } from '@umijs/max'
import { Button, Input, message, Modal, Space, Tooltip, TreeSelect } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import {
  buildCopiedSymbolCode,
  buildFullSymbolCode,
  CategoryTreeNode,
  compareSymbolCodeAsciiPlus100,
  isInvalidSymbolWildcardQuery,
  matchSymbolWildcard,
  resolveLocalizedName
} from '@/pages/admin/symbol/rules'
import { copySymbol, getSymbolPageList, moveSymbols, removeSymbol } from '@/services/api/tradeCore/symbol'
import { push } from '@/utils/navigator'

import BatchEditModal from './comp/BatchEditModal'
import ExcelImportExportModal from './comp/ExcelImportExportModal'
import SymbolTree from './comp/SymbolTree'
import { getColumns } from './tableConfig'

type SymbolQueryParams = API.PageParam & {
  symbolGroupId?: string
  symbol?: string
  remark?: string
  status?: API.Status
  calculationType?: API.CalculationType
}

type CategoryTreeSelectNode = {
  value: string
  title: string
  children?: CategoryTreeSelectNode[]
}

function toTreeSelectOptions(nodes: readonly CategoryTreeNode[], locale: string): CategoryTreeSelectNode[] {
  return nodes.map((node) => ({
    value: node.id,
    title: resolveLocalizedName(node.localeNames, node.title, locale),
    children: node.children?.length ? toTreeSelectOptions(node.children, locale) : undefined
  }))
}

const SYMBOL_ORDER_STORAGE_KEY = 'vts_crm_symbol_list_order_v1'

function saveLocalSymbolOrder(groupKey: string, orderedIds: string[]) {
  try {
    const raw = window.localStorage.getItem(SYMBOL_ORDER_STORAGE_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {}
    map[groupKey || '__all__'] = orderedIds
    window.localStorage.setItem(SYMBOL_ORDER_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // ignore storage errors
  }
}

function applyLocalSymbolOrder(groupKey: string, rows: Symbol.SymbolListItem[]): Symbol.SymbolListItem[] {
  try {
    const raw = window.localStorage.getItem(SYMBOL_ORDER_STORAGE_KEY)
    if (!raw) return rows
    const map = JSON.parse(raw) as Record<string, string[]>
    const orderedIds = map[groupKey || '__all__']
    if (!orderedIds?.length) return rows
    const rank = new Map(orderedIds.map((id, idx) => [id, idx]))
    return [...rows].sort((a, b) => {
      const ra = rank.get(String(a.id ?? '')) ?? Number.MAX_SAFE_INTEGER
      const rb = rank.get(String(b.id ?? '')) ?? Number.MAX_SAFE_INTEGER
      return ra - rb
    })
  } catch {
    return rows
  }
}

export default function List() {
  const intl = useIntl()
  const currentLocale = intl.locale || 'zh-CN'
  const instanceRef = useRef<Instance | undefined>(undefined)

  const [symbolGroupId, setSymbolGroupId] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const [categoryNodes, setCategoryNodes] = useState<CategoryTreeNode[]>([])
  const [wildcardInput, setWildcardInput] = useState('')
  const [activeWildcard, setActiveWildcard] = useState('')
  const [tableRows, setTableRows] = useState<Symbol.SymbolListItem[]>([])
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [selectedRows, setSelectedRows] = useState<Symbol.SymbolListItem[]>([])

  const [batchEditOpen, setBatchEditOpen] = useState(false)
  const [excelModalMode, setExcelModalMode] = useState<'SYMBOL' | 'SWAP' | null>(null)
  const [moveModalOpen, setMoveModalOpen] = useState(false)
  const [targetMoveGroupId, setTargetMoveGroupId] = useState<string>('')

  useEffect(() => {
    const queryGroupId = searchParams.get('symbolGroupId')
    if (queryGroupId) {
      setSymbolGroupId(queryGroupId)
    }
  }, [searchParams])

  const reloadTable = () => {
    setSelectedRowKeys([])
    setSelectedRows([])
    instanceRef.current?.action?.reload()
  }

  const handleWildcardSearch = (val: string) => {
    const trimmed = val.trim()
    if (isInvalidSymbolWildcardQuery(trimmed)) {
      message.warning('仅包含 * 或 ! 的搜索关键字无效')
      return
    }
    setActiveWildcard(trimmed)
    instanceRef.current?.action?.reload()
  }

  const handleCopySymbol = async (record: Symbol.SymbolListItem) => {
    const existingCodes = tableRows.map((row) => buildFullSymbolCode(row.symbol || '', row.codeSuffix))
    const nextCode = buildCopiedSymbolCode(record.symbol || '', record.codeSuffix, existingCodes)
    const res = await copySymbol({
      id: String(record.id ?? ''),
      symbol: nextCode,
      codeSuffix: record.codeSuffix
    })
    if (res.success) {
      message.success(`已复制品种为 ${buildFullSymbolCode(nextCode, record.codeSuffix)}`)
      reloadTable()
    }
  }

  const handleMoveSymbols = async () => {
    if (!targetMoveGroupId) {
      message.warning('请选择目标目录')
      return
    }
    const ids = selectedRows.map((r) => String(r.id ?? '')).filter(Boolean)
    if (!ids.length) return
    const res = await moveSymbols({ ids, targetSymbolGroupId: targetMoveGroupId })
    if (res.success) {
      const failedCount = res.data?.failedCount ?? 0
      if (failedCount > 0) {
        message.warning(`移动完成：成功 ${res.data?.successCount ?? 0} 个，失败 ${failedCount} 个`)
      } else {
        message.success(`已移动 ${ids.length} 个品种至目标目录`)
      }
      setMoveModalOpen(false)
      setTargetMoveGroupId('')
      reloadTable()
    } else {
      message.error(res.msg || '移动品种失败')
    }
  }

  const selectedIndices = useMemo(() => {
    const idSet = new Set(selectedRowKeys.map(String))
    return tableRows.map((row, idx) => (idSet.has(String(row.id ?? '')) ? idx : -1)).filter((idx) => idx >= 0)
  }, [tableRows, selectedRowKeys])

  const canMoveUp = selectedIndices.length > 0 && selectedIndices[0] > 0
  const canMoveDown = selectedIndices.length > 0 && selectedIndices[selectedIndices.length - 1] < tableRows.length - 1

  const handleShiftSelected = async (direction: 'up' | 'down') => {
    if ((direction === 'up' && !canMoveUp) || (direction === 'down' && !canMoveDown)) return
    const nextRows = [...tableRows]
    const indices = direction === 'up' ? selectedIndices : [...selectedIndices].reverse()
    for (const idx of indices) {
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1
      const temp = nextRows[targetIdx]
      nextRows[targetIdx] = nextRows[idx]
      nextRows[idx] = temp
    }
    setTableRows(nextRows)
    const orderedIds = nextRows.map((r) => String(r.id ?? '')).filter(Boolean)
    saveLocalSymbolOrder(symbolGroupId, orderedIds)
    message.success(direction === 'up' ? '已上移选中品种（本地视图排序已保存）' : '已下移选中品种（本地视图排序已保存）')
  }

  const handleAlphaSort = async (order: 'asc' | 'desc') => {
    const sorted = [...tableRows].sort((a, b) => {
      const cmp = compareSymbolCodeAsciiPlus100(
        buildFullSymbolCode(a.symbol || '', a.codeSuffix),
        buildFullSymbolCode(b.symbol || '', b.codeSuffix)
      )
      return order === 'asc' ? cmp : -cmp
    })
    setTableRows(sorted)
    const orderedIds = sorted.map((r) => String(r.id ?? '')).filter(Boolean)
    saveLocalSymbolOrder(symbolGroupId, orderedIds)
    message.success(order === 'asc' ? '已按首字母升序排列（本地视图排序已保存）' : '已按首字母降序排列（本地视图排序已保存）')
  }

  const handleDeleteWithGuard = async (params: { id?: string | number }) => {
    const target = tableRows.find((r) => String(r.id) === String(params.id))
    if (target && Number(target.openPositionCount || 0) > 0) {
      message.error('该品种存在持仓订单，无法删除！')
      return { success: false }
    }
    return removeSymbol({ id: params.id })
  }

  const treeSelectOptions = useMemo(() => toTreeSelectOptions(categoryNodes, currentLocale), [categoryNodes, currentLocale])

  return (
    <PageContainer>
      <div className="flex justify-between gap-4">
        <div style={{ width: 270, flexShrink: 0 }} className="bg-white rounded-2xl py-4">
          <SymbolTree
            onTreeLoaded={setCategoryNodes}
            onChange={(key) => {
              setSymbolGroupId(key)
              setSearchParams({ symbolGroupId: key || '' })
            }}
            activeKeys={symbolGroupId ? [symbolGroupId] : []}
          />
        </div>
        <div style={{ width: 'calc(100% - 286px)', minWidth: 0 }}>
          <StandardTable<Symbol.SymbolListItem, SymbolQueryParams>
            columns={getColumns()}
            opColumnWidth={190}
            getInstance={(inst) => {
              instanceRef.current = inst
            }}
            rowSelection={{
              selectedRowKeys,
              onChange: (keys, rows) => {
                setSelectedRowKeys(keys)
                setSelectedRows(rows)
              }
            }}
            renderTableHeader={() => (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <Space wrap>
                  <Input.Search
                    style={{ width: 280 }}
                    allowClear
                    value={wildcardInput}
                    placeholder="通配符搜索：支持 * 和前置 !（如 EUR* / !*JPY）"
                    prefix={<SearchOutlined />}
                    onChange={(e) => {
                      setWildcardInput(e.target.value)
                      if (!e.target.value.trim()) {
                        setActiveWildcard('')
                        instanceRef.current?.action?.reload()
                      }
                    }}
                    onSearch={handleWildcardSearch}
                  />
                  <Button icon={<EditOutlined />} disabled={selectedRows.length === 0} onClick={() => setBatchEditOpen(true)}>
                    批量编辑{selectedRows.length > 0 ? ` (${selectedRows.length})` : ''}
                  </Button>
                  <Button icon={<SwapOutlined />} disabled={selectedRows.length === 0} onClick={() => setMoveModalOpen(true)}>
                    移动到...
                  </Button>
                  <Tooltip title="首位已选中时不可上移">
                    <Button icon={<ArrowUpOutlined />} disabled={!canMoveUp} onClick={() => void handleShiftSelected('up')}>
                      上移
                    </Button>
                  </Tooltip>
                  <Tooltip title="末位已选中时不可下移">
                    <Button icon={<ArrowDownOutlined />} disabled={!canMoveDown} onClick={() => void handleShiftSelected('down')}>
                      下移
                    </Button>
                  </Tooltip>
                  <Button icon={<SortAscendingOutlined />} onClick={() => void handleAlphaSort('asc')}>
                    首字母升序
                  </Button>
                  <Button icon={<SortDescendingOutlined />} onClick={() => void handleAlphaSort('desc')}>
                    首字母降序
                  </Button>
                </Space>
                <Space wrap>
                  <Button icon={<FileExcelOutlined />} onClick={() => setExcelModalMode('SYMBOL')}>
                    品种 Excel 导入/导出
                  </Button>
                  <Button icon={<FileExcelOutlined />} onClick={() => setExcelModalMode('SWAP')}>
                    隔夜利息导入/导出
                  </Button>
                </Space>
              </div>
            )}
            tableExtraRender={() => (
              <AddButton href="/symbol/add">
                <FormattedMessage id="mt.addSymbol" />
              </AddButton>
            )}
            getOpColumnBeforeItems={(record) => (
              <a
                onClick={() => void handleCopySymbol(record)}
                className="!text-primary text-sm font-medium mr-4 inline-flex items-center gap-1"
              >
                <CopyOutlined /> 复制
              </a>
            )}
            onEditItem={(record) => {
              push(`/symbol/edit/${record.id}?title=${record.symbol}&symbolGroupId=${record.symbolGroupId}`)
            }}
            showOptionColumn
            params={{ symbolGroupId }}
            action={{
              query: async (params) => {
                const res = await getSymbolPageList({ ...params })
                const rawRecords = applyLocalSymbolOrder(symbolGroupId, res?.data?.records || [])
                const filtered = activeWildcard
                  ? rawRecords.filter((item) => {
                      const codeFull = buildFullSymbolCode(item.symbol || '', item.codeSuffix)
                      const localizedName = resolveLocalizedName(item.localeNames, item.alias || '', currentLocale)
                      const enName = item.localeNames?.['en-US'] || ''
                      return (
                        matchSymbolWildcard(codeFull, activeWildcard).matched ||
                        matchSymbolWildcard(localizedName, activeWildcard).matched ||
                        matchSymbolWildcard(enName, activeWildcard).matched
                      )
                    })
                  : rawRecords
                setTableRows(filtered)
                return {
                  ...res,
                  data: {
                    ...res.data,
                    records: filtered,
                    total: activeWildcard ? filtered.length : res?.data?.total
                  }
                }
              },
              del: handleDeleteWithGuard
            }}
          />
        </div>
      </div>

      <BatchEditModal open={batchEditOpen} selectedRows={selectedRows} onClose={() => setBatchEditOpen(false)} onSuccess={reloadTable} />

      <ExcelImportExportModal
        open={excelModalMode !== null}
        mode={excelModalMode || 'SYMBOL'}
        onClose={() => setExcelModalMode(null)}
        onSuccess={reloadTable}
      />

      <Modal
        open={moveModalOpen}
        title={`移动 ${selectedRows.length} 个品种到目录`}
        onOk={handleMoveSymbols}
        onCancel={() => {
          setMoveModalOpen(false)
          setTargetMoveGroupId('')
        }}
        okText="确认移动"
        cancelText="取消"
      >
        <div className="py-2">
          <TreeSelect
            className="w-full"
            treeDefaultExpandAll
            placeholder="请选择目标目录"
            value={targetMoveGroupId || undefined}
            onChange={(val: string) => setTargetMoveGroupId(val)}
            treeData={treeSelectOptions}
          />
        </div>
      </Modal>
    </PageContainer>
  )
}
