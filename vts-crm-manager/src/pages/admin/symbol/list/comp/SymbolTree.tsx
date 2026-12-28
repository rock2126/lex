import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EditOutlined,
  FolderOutlined,
  MoreOutlined,
  PlusOutlined,
  SearchOutlined
} from '@ant-design/icons'
import { useEmotionCss } from '@ant-design/use-emotion-css'
import { FormattedMessage, useIntl } from '@umijs/max'
import type { MenuProps } from 'antd'
import { Button, Dropdown, Input, message, Modal as AntModal, Skeleton, Tag, Tooltip, Tree } from 'antd'
import type { DataNode, TreeProps } from 'antd/es/tree'
import { useCallback, useEffect, useMemo, useState } from 'react'

import Empty from '@/components/Base/Empty'
import SelectSuffixIcon from '@/components/Base/SelectSuffixIcon'
import {
  CategoryTreeNode,
  checkCategoryPositionGuard,
  findCategoryNode,
  getSiblingNodes,
  INTERNAL_BROKERS_CATEGORY,
  MAX_CATEGORY_DEPTH,
  moveCategoryTreeNode,
  reorderTreeSiblings,
  resolveLocalizedName,
  validateCategoryCreateDepth
} from '@/pages/admin/symbol/rules'
import { getSymbolGroupTree, removeSymbolGroup, submitSymbol } from '@/services/api/tradeCore/symbolGroup'

import ModalForm, { CategoryModalFormValues } from './ModalForm'

type SymbolTreeProps = {
  onChange: (key: string, path: string) => void
  activeKeys?: string[]
  onTreeLoaded?: (nodes: CategoryTreeNode[]) => void
}

type AntdCategoryDataNode = DataNode & {
  raw: CategoryTreeNode
}

function normalizeTreeNodes(items: SymbolGroup.SymbolGroupTreeItem[], parentId = '0'): CategoryTreeNode[] {
  return (items || []).map((item, idx) => ({
    id: String(item.id ?? ''),
    parentId: item.parentId !== undefined ? String(item.parentId) : parentId,
    title: item.title || '',
    localeNames: item.localeNames,
    iconUrl: item.iconUrl,
    status: item.status === 'DISABLED' ? 'DISABLED' : 'ENABLE',
    sortOrder: item.sortOrder ?? idx,
    symbolCount: item.symbolCount,
    openPositionCount: item.openPositionCount,
    children: item.children?.length ? normalizeTreeNodes(item.children, String(item.id ?? '')) : []
  }))
}

const CATEGORY_ORDER_STORAGE_KEY = 'vts_crm_symbol_category_order_v1'

function loadSavedOrderMap(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(CATEGORY_ORDER_STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as Record<string, number>
  } catch {
    return {}
  }
}

function applySavedOrder(nodes: CategoryTreeNode[], orderMap: Record<string, number>): CategoryTreeNode[] {
  return [...nodes]
    .sort((a, b) => {
      const oa = orderMap[a.id] ?? a.sortOrder ?? 0
      const ob = orderMap[b.id] ?? b.sortOrder ?? 0
      return oa - ob
    })
    .map((node) => ({
      ...node,
      children: node.children?.length ? applySavedOrder(node.children, orderMap) : []
    }))
}

function flattenSortPayload(
  nodes: readonly CategoryTreeNode[],
  parentId = '0'
): Array<{ id: string; parentId: string; sortOrder: number }> {
  const result: Array<{ id: string; parentId: string; sortOrder: number }> = []
  nodes.forEach((node, idx) => {
    result.push({ id: node.id, parentId, sortOrder: idx })
    if (node.children?.length) {
      result.push(...flattenSortPayload(node.children, node.id))
    }
  })
  return result
}

function getTreePathTitles(tree: readonly CategoryTreeNode[], targetId: string, locale: string): string[] {
  const walk = (nodes: readonly CategoryTreeNode[], acc: string[]): string[] | null => {
    for (const node of nodes) {
      const label = resolveLocalizedName(node.localeNames, node.title, locale)
      const next = [...acc, label]
      if (node.id === targetId) return next
      if (node.children?.length) {
        const found = walk(node.children, next)
        if (found) return found
      }
    }
    return null
  }
  return walk(tree, []) || []
}

function collectMatchingExpandedKeys(tree: readonly CategoryTreeNode[], query: string, locale: string): string[] {
  if (!query.trim()) return []
  const q = query.trim().toLowerCase()
  const expanded = new Set<string>()
  const walk = (nodes: readonly CategoryTreeNode[], ancestors: string[]) => {
    for (const node of nodes) {
      const display = resolveLocalizedName(node.localeNames, node.title, locale).toLowerCase()
      const hit =
        display.includes(q) ||
        node.title.toLowerCase().includes(q) ||
        Object.values(node.localeNames || {}).some((v) => (v || '').toLowerCase().includes(q))
      if (hit) {
        ancestors.forEach((a) => expanded.add(a))
      }
      if (node.children?.length) {
        walk(node.children, [...ancestors, node.id])
      }
    }
  }
  walk(tree, [])
  return Array.from(expanded)
}

const SymbolTree = ({ onChange, activeKeys, onTreeLoaded }: SymbolTreeProps) => {
  const intl = useIntl()
  const currentLocale = intl.locale || 'zh-CN'
  const [treeData, setTreeData] = useState<CategoryTreeNode[]>([])
  const [autoExpandParent, setAutoExpandParent] = useState(true)
  const [searchValue, setSearchValue] = useState('')
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([])
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([])
  const [currentSelectItem, setCurrentSelectItem] = useState<CategoryTreeNode | undefined>(undefined)
  const [currentSelectParentId, setCurrentSelectParentId] = useState<string>('0')
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [currentMenuKey, setCurrentMenuKey] = useState<string>('')

  const initData = useCallback(async () => {
    const res = await getSymbolGroupTree()
    const normalized = applySavedOrder(normalizeTreeNodes(res?.data || []), loadSavedOrderMap())
    setTreeData(normalized)
    onTreeLoaded?.(normalized)
    setLoading(false)
  }, [onTreeLoaded])

  useEffect(() => {
    if (activeKeys?.length) {
      setSelectedKeys(activeKeys)
    }
  }, [activeKeys])

  useEffect(() => {
    setLoading(true)
    initData()
  }, [initData])

  const persistSortOrder = async (nextTree: CategoryTreeNode[], movedNode?: CategoryTreeNode) => {
    setTreeData(nextTree)
    onTreeLoaded?.(nextTree)
    const orderMap: Record<string, number> = {}
    flattenSortPayload(nextTree).forEach((item) => {
      orderMap[item.id] = item.sortOrder
    })
    try {
      window.localStorage.setItem(CATEGORY_ORDER_STORAGE_KEY, JSON.stringify(orderMap))
    } catch {
      // ignore storage errors
    }
    if (movedNode) {
      await submitSymbol({
        id: movedNode.id,
        groupName: movedNode.title,
        parentId: movedNode.parentId || '0',
        localeNames: movedNode.localeNames as Record<string, string> | undefined,
        iconUrl: movedNode.iconUrl,
        status: movedNode.status
      })
    }
  }

  const handleDeleteNode = (item: CategoryTreeNode) => {
    const guard = checkCategoryPositionGuard(item, 'delete')
    if (!guard.valid) {
      message.error(guard.error || '无法删除该目录')
      return
    }
    const displayName = resolveLocalizedName(item.localeNames, item.title, currentLocale)
    AntModal.confirm({
      title: '删除目录',
      content: `确定要删除目录 "${displayName}" 吗？删除后该目录下的品种也将被移除。`,
      okText: '确定',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        const siblings = getSiblingNodes(treeData, item.parentId)
        const idx = siblings.findIndex((s) => s.id === item.id)
        const nextSibling = siblings[idx + 1] || siblings[0]
        const res = await removeSymbolGroup({ id: item.id })
        if (res.success) {
          message.success('删除成功！')
          await initData()
          if (selectedKeys.includes(item.id)) {
            if (nextSibling && nextSibling.id !== item.id) {
              setSelectedKeys([nextSibling.id])
              onChange(nextSibling.id, getTreePathTitles(treeData, nextSibling.id, currentLocale).join('_'))
            } else {
              setSelectedKeys([])
              onChange('', '')
            }
          }
        }
      }
    })
  }

  const handleMoveSibling = async (item: CategoryTreeNode, direction: 'up' | 'down') => {
    const { tree: nextTree, moved } = reorderTreeSiblings(treeData, item.id, direction)
    if (!moved) {
      message.info(direction === 'up' ? '已在当前同级最顶部' : '已在当前同级最底部')
      return
    }
    await persistSortOrder(nextTree)
    message.success(direction === 'up' ? '已上移' : '已下移')
  }

  const buildDropdownMenu = (item: CategoryTreeNode): MenuProps => {
    const isProtected = item.id === 'default' || item.title === INTERNAL_BROKERS_CATEGORY
    const siblings = getSiblingNodes(treeData, item.parentId)
    const idx = siblings.findIndex((s) => s.id === item.id)
    const items: MenuProps['items'] = [
      !isProtected
        ? {
            key: 'rename',
            icon: <EditOutlined />,
            label: '编辑类别 (13语言)'
          }
        : null,
      {
        key: 'sameLevel',
        icon: <PlusOutlined />,
        label: <FormattedMessage id="mt.newSameLevel" />
      },
      {
        key: 'subLevel',
        icon: <PlusOutlined />,
        label: <FormattedMessage id="mt.newSubLevel" />
      },
      !isProtected
        ? {
            key: 'moveUp',
            icon: <ArrowUpOutlined />,
            disabled: idx <= 0,
            label: '上移'
          }
        : null,
      !isProtected
        ? {
            key: 'moveDown',
            icon: <ArrowDownOutlined />,
            disabled: idx < 0 || idx >= siblings.length - 1,
            label: '下移'
          }
        : null,
      !isProtected ? { type: 'divider' as const, key: 'divider' } : null,
      !isProtected
        ? {
            key: 'delete',
            icon: <DeleteOutlined />,
            danger: true,
            label: <FormattedMessage id="common.delete" />
          }
        : null
    ].filter(Boolean) as MenuProps['items']

    const onClick: MenuProps['onClick'] = (event) => {
      event.domEvent.stopPropagation()
      const { key } = event
      setCurrentMenuKey(key)
      if (key === 'rename') {
        setCurrentSelectItem(item)
        setCurrentSelectParentId(item.parentId || '0')
        setOpen(true)
      } else if (key === 'sameLevel') {
        const parentId = item.parentId || '0'
        const depthCheck = validateCategoryCreateDepth(treeData, parentId)
        if (!depthCheck.valid) {
          message.error(depthCheck.error || `已达到最大支持层级（${MAX_CATEGORY_DEPTH}级）`)
          return
        }
        setCurrentSelectItem(undefined)
        setCurrentSelectParentId(parentId)
        setOpen(true)
      } else if (key === 'subLevel') {
        const depthCheck = validateCategoryCreateDepth(treeData, item.id)
        if (!depthCheck.valid) {
          message.error(depthCheck.error || `已达到最大支持层级（${MAX_CATEGORY_DEPTH}级）`)
          return
        }
        setCurrentSelectItem(undefined)
        setCurrentSelectParentId(item.id)
        setOpen(true)
      } else if (key === 'moveUp') {
        void handleMoveSibling(item, 'up')
      } else if (key === 'moveDown') {
        void handleMoveSibling(item, 'down')
      } else if (key === 'delete') {
        handleDeleteNode(item)
      }
    }

    return { items, onClick }
  }

  const onCreateRootOrChild = () => {
    const selectedId = selectedKeys[0] ? String(selectedKeys[0]) : ''
    if (selectedId) {
      const depthCheck = validateCategoryCreateDepth(treeData, selectedId)
      if (!depthCheck.valid) {
        message.error(depthCheck.error || `已达到最大支持层级（${MAX_CATEGORY_DEPTH}级）`)
        return
      }
      setCurrentMenuKey('subLevel')
      setCurrentSelectParentId(selectedId)
    } else {
      setCurrentMenuKey('oneLevel')
      setCurrentSelectParentId('0')
    }
    setCurrentSelectItem(undefined)
    setOpen(true)
  }

  const handleModalFinish = async (values: CategoryModalFormValues) => {
    const isEdit = currentMenuKey === 'rename'
    const res = await submitSymbol({
      groupName: values.title,
      id: isEdit ? currentSelectItem?.id : '',
      parentId: currentSelectParentId || '0',
      localeNames: values.localeNames as Record<string, string>,
      iconUrl: values.iconUrl,
      status: values.status
    })
    if (res.success) {
      await initData()
      setOpen(false)
      setCurrentSelectItem(undefined)
    }
  }

  const handleDrop: TreeProps['onDrop'] = async (info) => {
    const dragId = String(info.dragNode.key)
    const dropId = String(info.node.key)
    const dropPos = info.node.pos.split('-')
    const relativePos = info.dropPosition - Number(dropPos[dropPos.length - 1])
    const dropPosition: 'inside' | 'before' | 'after' = info.dropToGap ? (relativePos < 0 ? 'before' : 'after') : 'inside'

    const { tree: nextTree, error } = moveCategoryTreeNode(treeData, dragId, dropId, dropPosition)
    if (error) {
      message.error(error)
      return
    }
    const movedNode = findCategoryNode(nextTree, dragId)
    await persistSortOrder(nextTree, movedNode)
    message.success('目录排序已更新')
  }

  const onSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setSearchValue(val)
    const newExpanded = collectMatchingExpandedKeys(treeData, val, currentLocale)
    setExpandedKeys(newExpanded)
    setAutoExpandParent(true)
  }

  const antdTreeData = useMemo<AntdCategoryDataNode[]>(() => {
    const convert = (nodes: readonly CategoryTreeNode[]): AntdCategoryDataNode[] =>
      nodes.map((node) => ({
        key: node.id,
        title: resolveLocalizedName(node.localeNames, node.title, currentLocale),
        raw: node,
        children: node.children?.length ? convert(node.children) : []
      }))
    return convert(treeData)
  }, [treeData, currentLocale])

  const modalSiblings = useMemo(() => getSiblingNodes(treeData, currentSelectParentId), [treeData, currentSelectParentId])

  const className = useEmotionCss(() => ({
    '&': {
      '.ant-tree-treenode': {
        marginTop: 1,
        marginBottom: 1,
        padding: '6px 8px !important',
        borderRadius: 8,
        overflow: 'hidden',
        '&.ant-tree-treenode-selected': {
          backgroundColor: 'var(--crm-surface-subtle, #f6f6f6) !important',
          '.dropDown': {
            display: 'block'
          }
        },
        '&:hover': {
          backgroundColor: 'var(--crm-surface-subtle, #f6f6f6)',
          '.dropDown': {
            display: 'block'
          }
        }
      },
      '.ant-tree-node-content-wrapper:hover': {
        background: 'none !important'
      },
      '.ant-tree-switcher': {
        position: 'relative',
        top: -1,
        width: '18px !important',
        height: '18px !important',
        '&:hover': {
          background: 'none !important'
        }
      }
    }
  }))

  const modalTitleMap: Record<string, React.ReactNode> = {
    oneLevel: <FormattedMessage id="mt.xinjianfenzu" />,
    rename: '编辑类别',
    sameLevel: <FormattedMessage id="mt.newSameLevel" />,
    subLevel: <FormattedMessage id="mt.newSubLevel" />
  }

  const renderHighlightedTitle = (text: string) => {
    const q = searchValue.trim()
    if (!q) return text
    const idx = text.toLowerCase().indexOf(q.toLowerCase())
    if (idx === -1) return text
    return (
      <span>
        {text.slice(0, idx)}
        <span className="text-brand font-semibold">{text.slice(idx, idx + q.length)}</span>
        {text.slice(idx + q.length)}
      </span>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between pb-4 px-[14px]">
        <span className="text-base text-primary font-medium">
          <FormattedMessage id="mt.fileList" />
        </span>
        <Tooltip title={`最多支持 ${MAX_CATEGORY_DEPTH} 级目录，支持拖拽排序`}>
          <Button style={{ height: 30 }} onClick={onCreateRootOrChild} disabled={loading}>
            + 新增类别
          </Button>
        </Tooltip>
      </div>
      {!loading && treeData.length > 0 && (
        <div className="mx-[14px] mb-3">
          <Input
            placeholder={intl.formatMessage({ id: 'common.search' })}
            suffix={<SearchOutlined style={{ color: 'var(--color-text-weak, #94a3b8)' }} />}
            allowClear
            value={searchValue}
            onChange={onSearch}
          />
        </div>
      )}
      <div style={{ height: 'calc(100vh - 410px)', overflowY: 'auto', paddingRight: 10, marginLeft: 10 }}>
        <Skeleton loading={loading} />
        {!loading && (
          <Tree<AntdCategoryDataNode>
            className={className}
            draggable
            blockNode
            onDrop={handleDrop}
            onExpand={(keys) => {
              setExpandedKeys(keys)
              setAutoExpandParent(false)
            }}
            expandedKeys={expandedKeys}
            autoExpandParent={autoExpandParent}
            treeData={antdTreeData}
            switcherIcon={({ expanded }) => (
              <SelectSuffixIcon style={{ opacity: 0.5, transform: `rotate(${expanded ? 0 : 270}deg)`, width: 18, height: 18 }} />
            )}
            selectedKeys={selectedKeys}
            onSelect={(keys) => {
              const key = keys[0] ? String(keys[0]) : ''
              setSelectedKeys(keys)
              const pathName = key ? getTreePathTitles(treeData, key, currentLocale).join('_') : ''
              onChange(key, pathName)
            }}
            titleRender={(nodeData) => {
              const item = nodeData.raw
              const display = resolveLocalizedName(item.localeNames, item.title, currentLocale)
              const countLabel = typeof item.symbolCount === 'number' ? `（${item.symbolCount}）` : ''
              const isDisabled = item.status === 'DISABLED'
              return (
                <div className="flex items-center justify-between custom-title-wrapper relative pr-5">
                  <div className="flex-1 flex items-center min-w-0">
                    <FolderOutlined style={{ fontSize: 16, opacity: isDisabled ? 0.45 : 1 }} />
                    <span
                      className={`text-sm pl-1 truncate ${isDisabled ? 'text-gray-400 line-through' : 'text-primary'}`}
                      title={`${display}${countLabel}`}
                    >
                      {renderHighlightedTitle(display)}
                      {countLabel}
                    </span>
                    {isDisabled && (
                      <Tag className="ml-1 text-[10px] leading-4 px-1" color="default">
                        禁
                      </Tag>
                    )}
                  </div>
                  <div className="dropDown hidden absolute right-0">
                    <Dropdown menu={buildDropdownMenu(item)} placement="bottomRight">
                      <span onClick={(e) => e.stopPropagation()} className="cursor-pointer">
                        <MoreOutlined style={{ fontSize: 16, transform: 'rotate(90deg)' }} />
                      </span>
                    </Dropdown>
                  </div>
                </div>
              )
            }}
          />
        )}
        {!loading && treeData.length === 0 && <Empty />}
      </div>
      <ModalForm
        title={modalTitleMap[currentMenuKey] || '编辑类别'}
        info={currentSelectItem}
        siblings={modalSiblings}
        open={open}
        onFinish={handleModalFinish}
        onClose={() => {
          setOpen(false)
          setCurrentSelectItem(undefined)
        }}
      />
    </div>
  )
}

export default SymbolTree
