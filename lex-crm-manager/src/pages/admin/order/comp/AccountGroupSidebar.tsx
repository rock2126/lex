import { FolderOutlined, ReloadOutlined, TeamOutlined } from '@ant-design/icons'
import { useIntl } from '@umijs/max'
import { Input, Spin, Tree } from 'antd'
import type { DataNode } from 'antd/es/tree'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'

export type AccountGroupSelection = {
  groupId?: string
  groupCode?: string
  isSimulate?: 'true' | 'false'
  label: string
}

type AccountGroupSidebarProps = {
  selectedGroupId?: string
  onSelectGroup: (selection: AccountGroupSelection) => void
  countsByGroupId?: Record<string, number>
  totalCount?: number
}

export default function AccountGroupSidebar({ selectedGroupId, onSelectGroup, countsByGroupId, totalCount }: AccountGroupSidebarProps) {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [groups, setGroups] = useState<AccountGroup.AccountGroupPageListItem[]>([])

  const fetchGroups = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getAccountGroupPageList({ current: 1, size: 500 })
      if (res?.success) {
        setGroups(res.data?.records || [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchGroups()
  }, [fetchGroups])

  const treeData: DataNode[] = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const filtered = q
      ? groups.filter((g) => {
          const name = String(g.groupName || '').toLowerCase()
          const code = String(g.groupCode || '').toLowerCase()
          return name.includes(q) || code.includes(q)
        })
      : groups

    const realGroups = filtered.filter((g) => !g.isSimulate)
    const demoGroups = filtered.filter((g) => Boolean(g.isSimulate))

    const toLeaf = (g: AccountGroup.AccountGroupPageListItem): DataNode => {
      const id = String(g.id ?? '')
      const count = countsByGroupId?.[id]
      const titleText = g.groupName || g.groupCode || id
      return {
        key: `group:${id}`,
        icon: <TeamOutlined />,
        title: (
          <span className="text-xs">
            {titleText}
            {typeof count === 'number' ? <span className="text-gray-400 ml-1">({count})</span> : null}
          </span>
        )
      }
    }

    return [
      {
        key: 'all',
        icon: <FolderOutlined />,
        title: (
          <span className="font-medium text-xs">
            {t('全部账户组', 'All Account Groups')}
            {typeof totalCount === 'number' ? <span className="text-gray-400 ml-1">({totalCount})</span> : null}
          </span>
        ),
        children: [
          {
            key: 'root:real',
            icon: <FolderOutlined />,
            title: (
              <span className="text-xs font-medium">
                {t('实盘 (Real)', 'Real')} ({realGroups.length})
              </span>
            ),
            children: realGroups.map(toLeaf)
          },
          {
            key: 'root:demo',
            icon: <FolderOutlined />,
            title: (
              <span className="text-xs font-medium">
                {t('模拟 (Demo)', 'Demo')} ({demoGroups.length})
              </span>
            ),
            children: demoGroups.map(toLeaf)
          }
        ]
      }
    ]
  }, [groups, keyword, countsByGroupId, totalCount, t])

  const selectedKeys = useMemo(() => {
    if (!selectedGroupId) return ['all']
    if (selectedGroupId === 'root:real' || selectedGroupId === 'root:demo') return [selectedGroupId]
    return [`group:${selectedGroupId}`]
  }, [selectedGroupId])

  const handleSelect = (keys: React.Key[]) => {
    const key = String(keys[0] || 'all')
    if (key === 'all') {
      onSelectGroup({ label: t('全部账户组', 'All Account Groups') })
      return
    }
    if (key === 'root:real') {
      onSelectGroup({ groupId: 'root:real', isSimulate: 'false', label: t('实盘 (Real)', 'Real') })
      return
    }
    if (key === 'root:demo') {
      onSelectGroup({ groupId: 'root:demo', isSimulate: 'true', label: t('模拟 (Demo)', 'Demo') })
      return
    }
    if (key.startsWith('group:')) {
      const id = key.slice('group:'.length)
      const matched = groups.find((g) => String(g.id) === id)
      onSelectGroup({
        groupId: id,
        groupCode: matched?.groupCode,
        isSimulate: matched?.isSimulate ? 'true' : 'false',
        label: matched?.groupName || matched?.groupCode || id
      })
    }
  }

  return (
    <div className="w-[230px] shrink-0 bg-white rounded-xl border border-gray-200/80 p-3 flex flex-col gap-2 self-start">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-primary">{t('账户组筛选', 'Account Groups')}</span>
        <ReloadOutlined
          className="cursor-pointer text-gray-400 hover:text-primary text-xs"
          onClick={fetchGroups}
          title={t('刷新账户组', 'Refresh groups')}
        />
      </div>
      <Input.Search
        size="small"
        allowClear
        placeholder={t('搜索账户组', 'Search group')}
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
      />
      <Spin spinning={loading} size="small">
        <div className="max-h-[calc(100vh-280px)] overflow-y-auto">
          <Tree showIcon blockNode defaultExpandAll selectedKeys={selectedKeys} treeData={treeData} onSelect={handleSelect} />
        </div>
      </Spin>
    </div>
  )
}
