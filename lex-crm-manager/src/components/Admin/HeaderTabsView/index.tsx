import { UnorderedListOutlined } from '@ant-design/icons'
import { useIntl, useLocation } from '@umijs/max'
import { Button, Dropdown, Tabs, Tooltip } from 'antd'
import { observer } from 'mobx-react'
import { useEffect, useRef } from 'react'

import { useStores } from '@/context/mobxProvider'
import { getPathname, replace } from '@/utils/navigator'
import { supportPath, supportTabUrl } from '@/utils/supportNavigation'

import { rememberDealTab } from './dealSelection'
import styles from './index.less'

function HeaderTabsView() {
  const { global } = useStores()
  const intl = useIntl()
  const paths = global.openMenuList || []
  const activeKey = global.currentOpenMenuPath
  const { pathname, search } = useLocation()
  const destinations = useRef(new Map<string, string>())
  useEffect(() => {
    const path = getPathname(pathname)
    rememberDealTab(destinations.current, paths, path, search)
    if (path === supportPath && paths.includes(path)) destinations.current.set(path, supportTabUrl(search))
  }, [pathname, search, paths, activeKey])

  const labelFor = (path: string) => {
    const parts = path.split('/').filter((part) => part && !['zh-CN', 'zh-TW', 'en-US'].includes(part))
    while (parts.length) {
      const id = `menu.${parts.join('.')}`
      if (intl.messages[id]) return intl.formatMessage({ id })
      parts.pop()
    }
    return path
  }
  const activate = (path: string) => {
    global.setActiveMenuPath(path)
    replace(destinations.current.get(path) ?? path)
  }
  const moreItems = [
    ...paths.map((path) => ({ key: path, label: labelFor(path) })),
    { type: 'divider' as const },
    { key: 'other', label: intl.formatMessage({ id: 'common.guanbiqita' }) },
    { key: 'all', label: intl.formatMessage({ id: 'common.guanbisuoyou' }) }
  ]
  return (
    <div className={styles.header_view_tabs}>
      <Tabs
        type="editable-card"
        hideAdd
        activeKey={activeKey}
        onChange={activate}
        onEdit={(key, action) => {
          if (action !== 'remove') return
          const index = paths.indexOf(String(key))
          if (index >= 0 && paths.length > 1) global.removeOpenMenuList(String(key), index)
        }}
        items={paths.map((path) => ({
          key: path,
          closable: paths.length > 1,
          label: (
            <Tooltip title={labelFor(path)}>
              <span className="crm-page-tab-label">{labelFor(path)}</span>
            </Tooltip>
          )
        }))}
      />
      {paths.length > 1 && (
        <Dropdown
          trigger={['click']}
          menu={{
            selectedKeys: [activeKey],
            items: moreItems,
            style: {
              maxHeight: 'calc(100dvh - var(--crm-header-height) - var(--crm-workspace-bar-height) - 12px)',
              overflowY: 'auto',
              overscrollBehavior: 'contain'
            },
            onClick: ({ key }) => (key === 'all' || key === 'other' ? global.closeOpenMenuPath(key) : activate(key))
          }}
        >
          <Button
            className="crm-tabs-more"
            type="text"
            icon={<UnorderedListOutlined />}
            aria-label={intl.formatMessage({ id: 'menu.workspace.pages' })}
          />
        </Dropdown>
      )}
    </div>
  )
}

export default observer(HeaderTabsView)
