import { DeleteOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { getLocale, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import type { FormInstance } from 'antd'
import { Alert, Button, Empty, Form, Input, Space, Spin, Tag, Tree, Typography } from 'antd'
import type { DataNode } from 'antd/es/tree'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react'

import { getSymbolTree } from '@/services/api/quoteSource'

import { parseHolidaySymbols } from '../../../model'

export const parseSymbolPaths = parseHolidaySymbols

const isCryptoPath = (value: string) => value.split('/')[0]?.trim().toLowerCase() === 'crypto'

type RawSymbolTreeNode = {
  id?: string | number
  path?: string
  title?: string
  isSymbol?: boolean
  children?: RawSymbolTreeNode[]
}

type SymbolFormValues = {
  symbolPaths?: string[]
}

type IProps = {
  style?: React.CSSProperties
  initialValues?: SymbolFormValues & { symbols?: string }
}

const COPY = {
  'zh-CN': {
    searchPlaceholder: '搜索品种组或品种代码（模糊搜索）',
    allSymbols: '全部品种 (*)',
    clearAll: '清空',
    treeTitle: '交易品种树（勾选批量添加，自动去重）',
    selectedTitle: '已选生效范围',
    manualPlaceholder: '手动添加通配符，如 Forex/* 或 Metals/XAUUSD',
    addManual: '添加',
    emptySelected: '请从左侧树勾选品种组/品种，或手动输入通配符'
  },
  'zh-TW': {
    searchPlaceholder: '搜尋品種組或品種代碼（模糊搜尋）',
    allSymbols: '全部品種 (*)',
    clearAll: '清空',
    treeTitle: '交易品種樹（勾選批量新增，自動去重）',
    selectedTitle: '已選生效範圍',
    manualPlaceholder: '手動新增萬用字元，如 Forex/* 或 Metals/XAUUSD',
    addManual: '新增',
    emptySelected: '請從左側樹勾選品種組/品種，或手動輸入萬用字元'
  },
  'en-US': {
    searchPlaceholder: 'Search symbol groups or symbols...',
    allSymbols: 'All Symbols (*)',
    clearAll: 'Clear',
    treeTitle: 'Symbol Tree (Batch Check, Auto-Dedup)',
    selectedTitle: 'Selected Targets',
    manualPlaceholder: 'Add wildcard manually e.g. Forex/* or Metals/XAUUSD',
    addManual: 'Add',
    emptySelected: 'Check groups/symbols on the left or add wildcards manually'
  }
} as const

function buildTreeNodes(
  nodes: readonly RawSymbolTreeNode[],
  keyword: string
): { treeData: DataNode[]; cryptoSymbols: Set<string>; allKeys: string[] } {
  const kw = keyword.trim().toLowerCase()
  const cryptoSymbols = new Set<string>()
  const allKeys: string[] = []

  const walk = (items: readonly RawSymbolTreeNode[]): DataNode[] => {
    const result: DataNode[] = []
    for (const node of items) {
      const normalizedPath = String(node.path || '')
        .replace(/^\/+/, '')
        .trim()
      const key = normalizedPath ? (node.isSymbol ? normalizedPath : `${normalizedPath}/*`) : String(node.title || '')
      const label = String(node.title || normalizedPath || key)

      if (normalizedPath && isCryptoPath(normalizedPath) && node.isSymbol) {
        const leaf = String(node.title || normalizedPath.split('/').pop() || '')
          .trim()
          .toUpperCase()
        if (leaf) cryptoSymbols.add(leaf)
      }

      const childNodes = Array.isArray(node.children) && node.children.length > 0 ? walk(node.children) : []
      const selfMatches = !kw || label.toLowerCase().includes(kw) || key.toLowerCase().includes(kw)

      if (selfMatches || childNodes.length > 0) {
        if (key) allKeys.push(key)
        result.push({
          key,
          title: node.isSymbol ? `${label} (${normalizedPath})` : `${label} (${key})`,
          children: childNodes.length > 0 ? childNodes : undefined
        })
      }
    }
    return result
  }

  return {
    treeData: walk(nodes),
    cryptoSymbols,
    allKeys
  }
}

const SymbolPicker = forwardRef<FormInstance, IProps>(({ style, initialValues }, ref) => {
  const intl = useIntl()
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const [form] = Form.useForm<SymbolFormValues>()
  const [searchText, setSearchText] = useState<string>('')
  const [manualInput, setManualInput] = useState<string>('')

  const selectedPaths = (Form.useWatch('symbolPaths', form) as string[] | undefined) || []

  useImperativeHandle(ref, () => form)

  const { data: treeDataRes, loading: treeLoading } = useRequest(() => getSymbolTree({ symbol: '' }))

  const { treeData, cryptoSymbols } = useMemo(() => {
    const rawNodes = (Array.isArray(treeDataRes?.data) ? treeDataRes.data : []) as RawSymbolTreeNode[]
    return buildTreeNodes(rawNodes, searchText)
  }, [treeDataRes, searchText])

  const hasCryptoSelected = useMemo(() => {
    const current = parseHolidaySymbols(selectedPaths)
    return current.some((item) => isCryptoPath(item) || cryptoSymbols.has(item.trim().toUpperCase()))
  }, [selectedPaths, cryptoSymbols])

  useEffect(() => {
    form.setFieldsValue({
      symbolPaths: parseHolidaySymbols(initialValues?.symbolPaths ?? initialValues?.symbols)
    })
  }, [initialValues, form])

  const setPaths = (next: string[]) => {
    form.setFieldsValue({ symbolPaths: parseHolidaySymbols(next) })
  }

  const handleTreeCheck = (checked: React.Key[] | { checked: React.Key[]; halfChecked: React.Key[] }) => {
    const rawKeys = Array.isArray(checked) ? checked : checked.checked
    const checkedStrings = rawKeys.map((k) => String(k))
    // Preserve any manual wildcards (like '*') not present in the tree
    const manualOnly = selectedPaths.filter(
      (item) => item === '*' || (item.includes('*') && !checkedStrings.includes(item) && !treeData.some((n) => n.key === item))
    )
    setPaths([...manualOnly, ...checkedStrings])
  }

  const handleAddManual = () => {
    const additions = parseHolidaySymbols(manualInput)
    if (additions.length === 0) return
    setPaths([...selectedPaths, ...additions])
    setManualInput('')
  }

  const handleRemoveOne = (target: string) => {
    setPaths(selectedPaths.filter((item) => item !== target))
  }

  return (
    <Form form={form} initialValues={initialValues} layout="vertical" style={style}>
      <Form.Item
        name="symbolPaths"
        label={intl.formatMessage({ id: 'mt.symbol' })}
        extra={intl.formatMessage({ id: 'mt.holiday.symbolPathTip' })}
        rules={[
          {
            required: true,
            validator: async (_, value: string[]) => {
              if (!parseHolidaySymbols(value).length) {
                return Promise.reject(new Error(intl.formatMessage({ id: 'mt.xuanzepinzhong' })))
              }
              return Promise.resolve()
            }
          }
        ]}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-gray-200 rounded-md p-3">
            <div className="flex items-center justify-between mb-2">
              <Typography.Text strong className="text-xs">
                {t.treeTitle}
              </Typography.Text>
              <Space size={4}>
                <Button size="small" onClick={() => setPaths(['*'])}>
                  {t.allSymbols}
                </Button>
                <Button size="small" onClick={() => setPaths([])}>
                  {t.clearAll}
                </Button>
              </Space>
            </div>
            <Input
              size="small"
              allowClear
              prefix={<SearchOutlined />}
              placeholder={t.searchPlaceholder}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="mb-2"
            />
            <div className="h-[240px] overflow-y-auto">
              <Spin spinning={treeLoading}>
                {treeData.length > 0 ? (
                  <Tree
                    checkable
                    checkStrictly
                    defaultExpandAll={Boolean(searchText)}
                    checkedKeys={selectedPaths}
                    onCheck={handleTreeCheck}
                    treeData={treeData}
                  />
                ) : (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
                )}
              </Spin>
            </div>
          </div>

          <div className="border border-gray-200 rounded-md p-3 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <Typography.Text strong className="text-xs">
                {t.selectedTitle}
              </Typography.Text>
              <Tag color="blue">{selectedPaths.length}</Tag>
            </div>
            <Space.Compact className="w-full mb-2">
              <Input
                size="small"
                placeholder={t.manualPlaceholder}
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                onPressEnter={(e) => {
                  e.preventDefault()
                  handleAddManual()
                }}
              />
              <Button size="small" type="primary" icon={<PlusOutlined />} onClick={handleAddManual}>
                {t.addManual}
              </Button>
            </Space.Compact>

            <div className="flex-1 h-[240px] overflow-y-auto space-y-1">
              {selectedPaths.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.emptySelected} />
              ) : (
                selectedPaths.map((path) => (
                  <div key={path} className="flex items-center justify-between px-2 py-1 rounded bg-gray-50 border border-gray-100">
                    <Typography.Text className="text-xs font-mono">{path}</Typography.Text>
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => handleRemoveOne(path)} />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </Form.Item>

      {hasCryptoSelected && <Alert type="warning" showIcon message={intl.formatMessage({ id: 'mt.holiday.cryptoWarning' })} />}
    </Form>
  )
})

export default SymbolPicker
