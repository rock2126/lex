import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  FireOutlined,
  HolderOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  UserOutlined
} from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import { Alert, Button, Input, message, Modal, Select, Space, Table, Tabs, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { WildcardCascader, type WildcardTreeNode } from '@/components/Admin/WildcardCascader'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import {
  addHotSymbol,
  getGuestQuoteConfig,
  getHotSymbolList,
  type HotSymbolItem,
  removeHotSymbol,
  saveGuestQuoteConfig,
  sortHotSymbols
} from '@/services/api/tradeCore/hotSymbol'
import { getSymbolPageList } from '@/services/api/tradeCore/symbol'

import { DEFAULT_GUEST_GROUP_PATH, reorderHotSymbols, resolveEffectiveGuestGroup } from './model'

const { Text } = Typography

interface SymbolChoice {
  symbol: string
  alias?: string
  symbolGroupName?: string
}

export default function HotSymbolConfigPage() {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [backendNotice, setBackendNotice] = useState<string | null>(null)

  const [hotSymbols, setHotSymbols] = useState<HotSymbolItem[]>([])
  const [symbolChoices, setSymbolChoices] = useState<SymbolChoice[]>([])
  const [selectedSymbol, setSelectedSymbol] = useState<string | undefined>(undefined)
  const [dragIndex, setDragIndex] = useState<number | null>(null)

  const [guestGroupPath, setGuestGroupPath] = useState<string>(DEFAULT_GUEST_GROUP_PATH)
  const [guestGroupId, setGuestGroupId] = useState<string | undefined>(undefined)
  const [groupTreeData, setGroupTreeData] = useState<WildcardTreeNode[]>([])
  const [groupCodeToId, setGroupCodeToId] = useState<Record<string, string>>({})

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [hotRes, guestRes, symRes, groupRes] = await Promise.all([
        getHotSymbolList(),
        getGuestQuoteConfig(),
        getSymbolPageList({ current: 1, size: 500 }).catch(() => ({ success: false, data: undefined })),
        getAccountGroupPageList({ current: 1, size: 300 }).catch(() => ({ success: false, data: undefined }))
      ])

      const missing: string[] = []
      if (hotRes.success && Array.isArray(hotRes.data)) {
        setHotSymbols([...hotRes.data].sort((a, b) => a.sortOrder - b.sortOrder))
      } else {
        missing.push('/api/trade-core/coreApi/hotSymbol/list')
      }

      if (guestRes.success && guestRes.data) {
        const effective = resolveEffectiveGuestGroup(guestRes.data.accountGroupPath)
        setGuestGroupPath(effective.groupPath)
        setGuestGroupId(guestRes.data.accountGroupId)
      } else {
        setGuestGroupPath(DEFAULT_GUEST_GROUP_PATH)
        missing.push('/api/trade-core/coreApi/hotSymbol/guestConfig')
      }

      if (symRes?.success && Array.isArray(symRes.data?.records)) {
        setSymbolChoices(
          symRes.data.records.map((item) => ({
            symbol: String(item.symbol || ''),
            alias: item.alias ? String(item.alias) : undefined,
            symbolGroupName: item.classify ? String(item.classify) : undefined
          }))
        )
      }

      if (groupRes?.success && Array.isArray(groupRes.data?.records)) {
        const realChildren: WildcardTreeNode[] = []
        const demoChildren: WildcardTreeNode[] = []
        const idMap: Record<string, string> = {}

        for (const grp of groupRes.data.records) {
          const code = String(grp.groupCode || grp.groupName || grp.id || '')
          const id = String(grp.id || '')
          const prefix = grp.isSimulate ? 'Demo' : 'Real'
          const path = code.includes('/') ? code : `${prefix}/${code}`
          idMap[path] = id
          const node: WildcardTreeNode = { key: id || path, label: code, path, isLeaf: true }
          if (grp.isSimulate) {
            demoChildren.push(node)
          } else {
            realChildren.push(node)
          }
        }

        if (!idMap[DEFAULT_GUEST_GROUP_PATH]) {
          realChildren.unshift({
            key: 'default-free-quote',
            label: 'FREE_QUOTE (默认兼容组)',
            path: DEFAULT_GUEST_GROUP_PATH,
            isLeaf: true
          })
        }

        setGroupCodeToId(idMap)
        setGroupTreeData([
          { key: 'folder-real', label: 'Real', path: 'Real', children: realChildren },
          { key: 'folder-demo', label: 'Demo', path: 'Demo', children: demoChildren }
        ])
      } else {
        setGroupTreeData([
          {
            key: 'folder-real',
            label: 'Real',
            path: 'Real',
            children: [{ key: 'default-free-quote', label: 'FREE_QUOTE', path: DEFAULT_GUEST_GROUP_PATH, isLeaf: true }]
          }
        ])
      }

      if (missing.length > 0) {
        setBackendNotice(
          `热门品种/游客配置后端接口暂未部署（${missing.join(
            ', '
          )}）。已按兼容规则展示默认游客组 ${DEFAULT_GUEST_GROUP_PATH}，写操作将严格校验服务端响应。`
        )
      } else {
        setBackendNotice(null)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const existingSymbolSet = useMemo(() => new Set(hotSymbols.map((item) => item.symbol.trim().toUpperCase())), [hotSymbols])

  const handleAddHotSymbol = async () => {
    const chosen = (selectedSymbol || '').trim()
    if (!chosen) {
      message.warning('请先选择需要添加的品种')
      return
    }
    if (existingSymbolSet.has(chosen.toUpperCase())) {
      message.warning(`品种 ${chosen} 已在热门列表中`)
      return
    }
    const meta = symbolChoices.find((s) => s.symbol === chosen)
    setSaving(true)
    try {
      const res = await addHotSymbol({
        symbol: chosen,
        alias: meta?.alias,
        symbolGroupName: meta?.symbolGroupName
      })
      if (!res?.success) {
        message.error(res?.msg || '新增热门品种失败：后端接口未响应成功')
        return
      }
      setSelectedSymbol(undefined)
      message.success(`已添加热门品种 ${chosen}`)
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const handleReorder = async (fromIdx: number, toIdx: number) => {
    const nextList = reorderHotSymbols(hotSymbols, fromIdx, toIdx)
    const ids = nextList.map((i) => i.id)
    setSaving(true)
    try {
      const res = await sortHotSymbols({ ids })
      if (!res?.success) {
        message.error(res?.msg || '更新排序失败：后端接口未响应成功')
        return
      }
      setHotSymbols(nextList)
      message.success('热门品种排序已更新')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteHotSymbol = (record: HotSymbolItem) => {
    Modal.confirm({
      title: '确认删除选中的品种？',
      content: `即将从热门品种列表中移除 ${record.symbol}。`,
      okText: '确定',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await removeHotSymbol(record.id)
        if (!res?.success) {
          message.error(res?.msg || '删除热门品种失败：后端接口未响应成功')
          return Promise.reject(new Error(res?.msg || 'delete failed'))
        }
        setHotSymbols((prev) => prev.filter((item) => item.id !== record.id))
        message.success(`已删除热门品种 ${record.symbol}`)
      }
    })
  }

  const handleSaveGuestConfig = async () => {
    const trimmed = guestGroupPath.trim()
    if (!trimmed) {
      message.error('请选择有效的游客账户组')
      return
    }
    setSaving(true)
    try {
      const res = await saveGuestQuoteConfig({
        accountGroupPath: trimmed,
        accountGroupId: groupCodeToId[trimmed] || guestGroupId
      })
      if (!res?.success) {
        message.error(res?.msg || '保存游客账户组配置失败：后端接口未响应成功')
        return
      }
      message.success(`游客账户组已更新为 ${trimmed}`)
    } finally {
      setSaving(false)
    }
  }

  const columns: ColumnsType<HotSymbolItem> = [
    {
      title: '拖拽',
      key: 'drag',
      width: 64,
      align: 'center',
      render: () => <HolderOutlined style={{ cursor: 'grab', color: '#8c8c8c' }} />
    },
    {
      title: '排序',
      dataIndex: 'sortOrder',
      width: 80,
      render: (_val, _record, index) => <Tag color="blue">#{index + 1}</Tag>
    },
    {
      title: '品种代码',
      dataIndex: 'symbol',
      width: 180,
      render: (sym: string) => <Text strong>{sym}</Text>
    },
    {
      title: '品种别名 / 分类',
      key: 'meta',
      render: (_, record) => (
        <Space>
          <span>{record.alias || '-'}</span>
          {record.symbolGroupName && <Tag>{record.symbolGroupName}</Tag>}
        </Space>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 220,
      render: (_, record, index) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<ArrowUpOutlined />}
            disabled={index === 0 || saving}
            onClick={() => handleReorder(index, index - 1)}
          >
            上移
          </Button>
          <Button
            type="link"
            size="small"
            icon={<ArrowDownOutlined />}
            disabled={index === hotSymbols.length - 1 || saving}
            onClick={() => handleReorder(index, index + 1)}
          >
            下移
          </Button>
          <Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={() => handleDeleteHotSymbol(record)}>
            删除
          </Button>
        </Space>
      )
    }
  ]

  return (
    <PageContainer pageTitle="热门品种和游客配置" subTitle="配置交易端展示的热门品种顺序及 Web/APP 游客行情默认账户组">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {backendNotice && <Alert type="warning" showIcon message="后端 Wave-3 接口状态提示" description={backendNotice} />}

        <ProCard bordered>
          <Tabs
            items={[
              {
                key: 'hot-symbols',
                label: (
                  <Space size={6}>
                    <FireOutlined />
                    <span>热门品种 ({hotSymbols.length})</span>
                  </Space>
                ),
                children: (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    <Alert
                      type="info"
                      showIcon
                      message="运行时可见性过滤规则"
                      description="若热门品种配置的品种在当前交易账户所属账户组（含游客默认账户组）中不存在，客户端将自动过滤该品种不显示。支持拖拽行或点击上移/下移调整前端展示顺序。"
                    />

                    <Space wrap>
                      <Select
                        showSearch
                        allowClear
                        placeholder="选择或搜索品种代码"
                        value={selectedSymbol}
                        onChange={setSelectedSymbol}
                        style={{ width: 280 }}
                        options={symbolChoices.map((s) => ({
                          value: s.symbol,
                          label: s.alias ? `${s.symbol} (${s.alias})` : s.symbol,
                          disabled: existingSymbolSet.has(s.symbol.toUpperCase())
                        }))}
                      />
                      <Input
                        placeholder="或手动输入品种代码"
                        value={selectedSymbol || ''}
                        onChange={(e) => setSelectedSymbol(e.target.value)}
                        style={{ width: 200 }}
                      />
                      <Button type="primary" icon={<PlusOutlined />} loading={saving} onClick={handleAddHotSymbol}>
                        新增
                      </Button>
                      <Button icon={<ReloadOutlined />} loading={loading} onClick={loadData}>
                        刷新
                      </Button>
                    </Space>

                    <Table<HotSymbolItem>
                      rowKey="id"
                      loading={loading}
                      columns={columns}
                      dataSource={hotSymbols}
                      pagination={false}
                      onRow={(_record, index) => ({
                        draggable: true,
                        onDragStart: () => setDragIndex(index ?? null),
                        onDragOver: (e) => e.preventDefault(),
                        onDrop: () => {
                          if (dragIndex !== null && index !== undefined && dragIndex !== index) {
                            handleReorder(dragIndex, index)
                          }
                          setDragIndex(null)
                        }
                      })}
                    />
                  </Space>
                )
              },
              {
                key: 'guest-config',
                label: (
                  <Space size={6}>
                    <UserOutlined />
                    <span>游客配置</span>
                  </Space>
                ),
                children: (
                  <Space direction="vertical" size={16} style={{ width: '100%', maxWidth: 680 }}>
                    <Alert
                      type="info"
                      showIcon
                      message={`默认兼容账户组：${DEFAULT_GUEST_GROUP_PATH}`}
                      description="用于游客未登录访问 Web 或 APP 时获取行情报价。为兼容旧系统，未配置时默认回退至 Real/FREE_QUOTE；修改保存后以当前配置的账户组为准。"
                    />

                    <div>
                      <Text strong style={{ display: 'block', marginBottom: 8 }}>
                        游客行情账户组（单选）
                      </Text>
                      <WildcardCascader
                        treeData={groupTreeData}
                        value={guestGroupPath}
                        onChange={(val) => setGuestGroupPath(val)}
                        multiple={false}
                        showPreviewButton={false}
                        placeholder={DEFAULT_GUEST_GROUP_PATH}
                      />
                    </div>

                    <Space>
                      <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSaveGuestConfig}>
                        保存游客配置
                      </Button>
                      <Button onClick={() => setGuestGroupPath(DEFAULT_GUEST_GROUP_PATH)}>恢复默认 ({DEFAULT_GUEST_GROUP_PATH})</Button>
                    </Space>
                  </Space>
                )
              }
            ]}
          />
        </ProCard>
      </Space>
    </PageContainer>
  )
}
