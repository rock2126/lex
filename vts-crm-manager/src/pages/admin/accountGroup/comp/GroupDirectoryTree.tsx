import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  FolderOutlined,
  MoreOutlined,
  PlusOutlined
} from '@ant-design/icons'
import type { MenuProps } from 'antd'
import { Button, Dropdown, Form, Input, message, Modal, Tag, Tree } from 'antd'
import type { DataNode } from 'antd/es/tree'
import { useEffect, useMemo, useState } from 'react'

import {
  AccountGroupRootType,
  canDeleteGroupDirectory,
  createDefaultGroupDirectories,
  GroupDirectoryNode,
  validateGroupDirectoryName
} from '@/pages/admin/accountGroup/rules'

type GroupDirectoryTreeProps = {
  defaultRootType: AccountGroupRootType
  selectedDirectoryId?: string
  onSelectDirectory: (node: GroupDirectoryNode | null) => void
}

type AntdDirDataNode = DataNode & {
  raw: GroupDirectoryNode
}

const STORAGE_KEY = 'vts_crm_account_group_directories_v1'

function loadPersistedDirectories(): GroupDirectoryNode[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultGroupDirectories()
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as GroupDirectoryNode[]
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultGroupDirectories()
}

function savePersistedDirectories(nodes: readonly GroupDirectoryNode[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nodes))
  } catch {
    // ignore storage errors
  }
}

function findSiblings(tree: readonly GroupDirectoryNode[], parentId?: string): GroupDirectoryNode[] {
  if (!parentId || parentId === '0') return [...tree]
  const walk = (nodes: readonly GroupDirectoryNode[]): GroupDirectoryNode[] | null => {
    for (const node of nodes) {
      if (node.id === parentId) return node.children ? [...node.children] : []
      if (node.children?.length) {
        const res = walk(node.children)
        if (res) return res
      }
    }
    return null
  }
  return walk(tree) || []
}

function reorderDirectorySiblings(
  tree: readonly GroupDirectoryNode[],
  id: string,
  direction: 'up' | 'down'
): { next: GroupDirectoryNode[]; moved: boolean } {
  let moved = false
  const walk = (nodes: readonly GroupDirectoryNode[]): GroupDirectoryNode[] => {
    const idx = nodes.findIndex((n) => n.id === id)
    if (idx !== -1) {
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1
      if (targetIdx < 0 || targetIdx >= nodes.length) return nodes.map((n) => ({ ...n }))
      const copy = nodes.map((n) => ({ ...n }))
      const [item] = copy.splice(idx, 1)
      copy.splice(targetIdx, 0, item)
      moved = true
      return copy.map((n, order) => ({ ...n, sortOrder: order }))
    }
    return nodes.map((n) => ({
      ...n,
      children: n.children ? walk(n.children) : undefined
    }))
  }
  return { next: walk(tree), moved }
}

function appendChildNode(tree: readonly GroupDirectoryNode[], parentId: string, child: GroupDirectoryNode): GroupDirectoryNode[] {
  return tree.map((node) => {
    if (node.id === parentId) {
      return {
        ...node,
        children: [...(node.children || []), child]
      }
    }
    return {
      ...node,
      children: node.children ? appendChildNode(node.children, parentId, child) : undefined
    }
  })
}

function renameNodeInTree(tree: readonly GroupDirectoryNode[], id: string, newName: string): GroupDirectoryNode[] {
  return tree.map((node) => ({
    ...node,
    name: node.id === id ? newName : node.name,
    children: node.children ? renameNodeInTree(node.children, id, newName) : undefined
  }))
}

function deleteNodeInTree(tree: readonly GroupDirectoryNode[], id: string): GroupDirectoryNode[] {
  return tree
    .filter((node) => node.id !== id)
    .map((node) => ({
      ...node,
      children: node.children ? deleteNodeInTree(node.children, id) : undefined
    }))
}

export default function GroupDirectoryTree({ defaultRootType, selectedDirectoryId, onSelectDirectory }: GroupDirectoryTreeProps) {
  const [treeData, setTreeData] = useState<GroupDirectoryNode[]>(() => loadPersistedDirectories())
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>(['root-demo', 'root-real', 'root-contest', 'root-prop'])
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([`root-${defaultRootType.toLowerCase()}`])
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create')
  const [activeParent, setActiveParent] = useState<GroupDirectoryNode | null>(null)
  const [editingNode, setEditingNode] = useState<GroupDirectoryNode | null>(null)
  const [form] = Form.useForm<{ name: string }>()

  const updateTree = (updater: (prev: GroupDirectoryNode[]) => GroupDirectoryNode[]) => {
    setTreeData((prev) => {
      const next = updater(prev)
      savePersistedDirectories(next)
      return next
    })
  }

  useEffect(() => {
    if (selectedDirectoryId) {
      setSelectedKeys([selectedDirectoryId])
    }
  }, [selectedDirectoryId])

  const openCreateModal = (parent: GroupDirectoryNode) => {
    setModalMode('create')
    setActiveParent(parent)
    setEditingNode(null)
    form.setFieldsValue({ name: '' })
    setModalOpen(true)
  }

  const openEditModal = (node: GroupDirectoryNode) => {
    setModalMode('edit')
    setEditingNode(node)
    setActiveParent(null)
    form.setFieldsValue({ name: node.name })
    setModalOpen(true)
  }

  const handleCopyDirectory = (node: GroupDirectoryNode) => {
    if (node.isRoot) {
      message.warning('根目录不可复制')
      return
    }
    const parentId = node.parentId || `root-${node.rootType.toLowerCase()}`
    const newNode: GroupDirectoryNode = {
      id: `dir-${Date.now()}`,
      parentId,
      name: `${node.name} (Copy)`,
      rootType: node.rootType,
      isRoot: false,
      groupCount: 0,
      accountCount: 0,
      children: []
    }
    updateTree((prev) => appendChildNode(prev, parentId, newNode))
    message.success(`已复制组目录：${newNode.name}（本地目录已保存）`)
  }

  const handleDeleteDirectory = (node: GroupDirectoryNode) => {
    const check = canDeleteGroupDirectory(node)
    if (!check.valid) {
      message.error(check.error)
      return
    }
    Modal.confirm({
      title: '删除组目录',
      content: `确定要删除组目录 "${node.name}" 吗？`,
      okText: '确定',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: () => {
        updateTree((prev) => deleteNodeInTree(prev, node.id))
        message.success('组目录已删除')
      }
    })
  }

  const handleMove = (node: GroupDirectoryNode, direction: 'up' | 'down') => {
    if (node.isRoot) return
    const { next, moved } = reorderDirectorySiblings(treeData, node.id, direction)
    if (!moved) {
      message.info(direction === 'up' ? '已在当前同级最顶部' : '已在当前同级最底部')
      return
    }
    setTreeData(next)
    savePersistedDirectories(next)
    message.success(direction === 'up' ? '已上移' : '已下移')
  }

  const handleModalOk = async () => {
    const values = await form.validateFields()
    const targetParentId = modalMode === 'create' ? activeParent?.id || `root-${defaultRootType.toLowerCase()}` : editingNode?.parentId
    const siblings = findSiblings(treeData, targetParentId)
    const validation = validateGroupDirectoryName(values.name, siblings, editingNode?.id)
    if (!validation.valid) {
      message.error(validation.error)
      return
    }

    const trimmed = values.name.trim()
    if (modalMode === 'create') {
      const rootType = activeParent?.rootType || defaultRootType
      const newDir: GroupDirectoryNode = {
        id: `dir-${Date.now()}`,
        parentId: targetParentId,
        name: trimmed,
        rootType,
        isRoot: false,
        groupCount: 0,
        accountCount: 0,
        children: []
      }
      updateTree((prev) => appendChildNode(prev, targetParentId || `root-${rootType.toLowerCase()}`, newDir))
      setExpandedKeys((prev) => Array.from(new Set([...prev, targetParentId || ''])))
      message.success('组目录已创建（已持久化至本地目录树）')
    } else if (editingNode) {
      updateTree((prev) => renameNodeInTree(prev, editingNode.id, trimmed))
      message.success('组目录已更新')
    }
    setModalOpen(false)
  }

  const buildMenu = (node: GroupDirectoryNode): MenuProps => {
    const items: MenuProps['items'] = [
      {
        key: 'addChild',
        icon: <PlusOutlined />,
        label: '新增子目录'
      },
      !node.isRoot
        ? {
            key: 'edit',
            icon: <EditOutlined />,
            label: '编辑目录'
          }
        : null,
      !node.isRoot
        ? {
            key: 'copy',
            icon: <CopyOutlined />,
            label: '复制目录'
          }
        : null,
      !node.isRoot
        ? {
            key: 'up',
            icon: <ArrowUpOutlined />,
            label: '上移'
          }
        : null,
      !node.isRoot
        ? {
            key: 'down',
            icon: <ArrowDownOutlined />,
            label: '下移'
          }
        : null,
      !node.isRoot ? { type: 'divider' as const, key: 'div' } : null,
      !node.isRoot
        ? {
            key: 'delete',
            icon: <DeleteOutlined />,
            danger: true,
            label: '删除目录'
          }
        : null
    ].filter(Boolean) as MenuProps['items']

    return {
      items,
      onClick: ({ key, domEvent }) => {
        domEvent.stopPropagation()
        if (key === 'addChild') openCreateModal(node)
        else if (key === 'edit') openEditModal(node)
        else if (key === 'copy') handleCopyDirectory(node)
        else if (key === 'up') handleMove(node, 'up')
        else if (key === 'down') handleMove(node, 'down')
        else if (key === 'delete') handleDeleteDirectory(node)
      }
    }
  }

  const antdTreeData = useMemo<AntdDirDataNode[]>(() => {
    const mapNodes = (nodes: readonly GroupDirectoryNode[]): AntdDirDataNode[] =>
      nodes.map((node) => ({
        key: node.id,
        title: node.name,
        raw: node,
        children: node.children?.length ? mapNodes(node.children) : []
      }))
    return mapNodes(treeData)
  }, [treeData])

  const activeRootNode = useMemo(() => treeData.find((n) => n.rootType === defaultRootType) || treeData[0], [treeData, defaultRootType])

  return (
    <div className="bg-white rounded-2xl p-4 h-full border border-gray-100">
      <div className="flex items-center justify-between pb-3 mb-2 border-b border-gray-100">
        <span className="text-base font-semibold text-primary">组目录</span>
        <Button
          size="small"
          icon={<PlusOutlined />}
          onClick={() => {
            if (activeRootNode) openCreateModal(activeRootNode)
          }}
        >
          新增组目录
        </Button>
      </div>

      <Tree<AntdDirDataNode>
        blockNode
        expandedKeys={expandedKeys}
        onExpand={setExpandedKeys}
        selectedKeys={selectedKeys}
        treeData={antdTreeData}
        onSelect={(keys, info) => {
          setSelectedKeys(keys)
          if (keys.length === 0) {
            onSelectDirectory(null)
          } else {
            const node = (info.node as AntdDirDataNode).raw
            onSelectDirectory(node)
          }
        }}
        titleRender={(nodeData) => {
          const item = nodeData.raw
          const childCount = item.children?.length || item.groupCount || 0
          return (
            <div className="flex items-center justify-between group py-0.5 pr-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <FolderOutlined />
                <span className="truncate text-sm">{item.name}</span>
                {item.isRoot && (
                  <Tag className="text-[10px] leading-4 px-1 m-0" color="blue">
                    {item.rootType}
                  </Tag>
                )}
                {childCount > 0 && <span className="text-xs text-gray-400">({childCount})</span>}
              </div>
              <Dropdown menu={buildMenu(item)} trigger={['click']} placement="bottomRight">
                <span onClick={(e) => e.stopPropagation()} className="opacity-60 hover:opacity-100 cursor-pointer px-1">
                  <MoreOutlined />
                </span>
              </Dropdown>
            </div>
          )
        }}
      />

      <Modal
        open={modalOpen}
        title={modalMode === 'create' ? `新增组目录（所属：${activeParent?.name || defaultRootType}）` : '编辑组目录'}
        onOk={handleModalOk}
        onCancel={() => setModalOpen(false)}
        okText="确定"
        cancelText="取消"
        destroyOnClose
      >
        <div className="text-xs text-gray-500 mb-3">
          仅允许在 Demo / Real / Contest / Prop 目录下新增子目录；名称不超过 256 字符且不含 !/\?,*。
        </div>
        <Form form={form} layout="vertical">
          <Form.Item
            label="目录名称"
            name="name"
            rules={[
              { required: true, message: '请输入目录名称' },
              { max: 256, message: '目录名称不可超过 256 个字符' }
            ]}
          >
            <Input placeholder="例如 Asia / VIP / Standard" maxLength={256} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
