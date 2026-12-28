import type { MenuDataItem } from '@ant-design/pro-components'

type WorkspaceMenuItem = MenuDataItem & {
  code?: string
  routes?: WorkspaceMenuItem[]
}

type WorkspaceDefinition = { id: string; codes: string[] } | { standaloneCode: string }

const workspaces: WorkspaceDefinition[] = [
  {
    id: 'clients',
    codes: [
      'customer:overview',
      'customer:list',
      'client-groups',
      'customer:distribution',
      'customer:position',
      'customer:pending',
      'operations:customer'
    ]
  },
  {
    id: 'accounts',
    codes: [
      'account-group:overview',
      'customer:account',
      'account-group:distribution',
      'account-group:real',
      'account-group:demo',
      'account-group:open-account-setting'
    ]
  },
  { id: 'orders', codes: ['order:overview', 'order:list', 'order:pending', 'order:position', 'order:close', 'order:analysis'] },
  {
    id: 'markets',
    codes: [
      'sym',
      'corporate-action',
      'quote-sources:list',
      'quote-sources:history-price',
      'quote-sources:history-kline',
      'quote-sources:price-stats',
      'quote-sources:sync-history'
    ]
  },
  { id: 'rules', codes: ['sys:time', 'sys:holiday', 'sys:leverage', 'sys:holding-fee'] },
  { id: 'routing', codes: ['sys:gateway', 'sys:routing', 'sys:automation'] },
  { id: 'risk', codes: ['operations:position-order', 'operations:close-position', 'customer:delay-user'] },
  { id: 'copy', codes: ['copy-trading:project', 'copy-trading:take', 'copy-trading:list'] },
  {
    id: 'agents',
    codes: [
      'agent:agent-user-list',
      'agent:agent-users',
      'agent:agent-commission-record',
      'agent:agent-withdrawal-record',
      'agent:agent-system-setting'
    ]
  },
  {
    id: 'cashier',
    codes: [
      'payment:deposit-order',
      'receive-payment:deposit-approve',
      'payment:deposit-supplement',
      'payment:withdrawal-order',
      'payment:withdrawal-approve'
    ]
  },
  {
    id: 'channels',
    codes: ['payment:deposit-channel', 'payment:withdrawal-channel', 'receive-payment:resource-manage', 'payment:exchange-rate']
  },
  {
    id: 'reports',
    codes: [
      'operations:deposit',
      'operations:withdraw',
      'payment:customer-report',
      'payment:channel-deposit-report',
      'payment:channel-withdrawal-report',
      'receive-payment:resource-report',
      'payment:platform-report'
    ]
  },
  {
    id: 'analytics',
    codes: [
      'operations:dashboard',
      'operations:statistics',
      'operations:user-rank',
      'operations:product-rank',
      'operations:active-user',
      'operations:retention',
      'operations:channel',
      'operations:channels',
      'activity:first-charge-activity'
    ]
  },
  { standaloneCode: 'msg:im-desk' },
  { id: 'messages', codes: ['msg:email', 'msg:sms', 'msg:station-msg', 'msg:notification', 'msg:feedback'] },
  { id: 'platform', codes: ['settings:brand', 'hot-symbol', 'version', 'prop-config'] },
  { id: 'access', codes: ['system-user', 'role', 'settings:api-keys', 'sys:firewall'] },
  { id: 'audit', codes: ['logs:admin', 'logs:personal', 'logs:client', 'logs:system-error', 'logs:sms', 'logs:email', 'download-center'] }
]

export const groupWorkspaceMenus = (menus: WorkspaceMenuItem[], lng: string): MenuDataItem[] => {
  const pages = new Map<string, MenuDataItem>()
  const collect = (items: WorkspaceMenuItem[], parentLocale = 'menu') => {
    for (const { children, routes, ...item } of items) {
      if (item.hideInMenu || item.disabled) continue
      const locale = item.locale ?? `${parentLocale}.${item.name}`
      const nested = children?.length ? children : routes
      if (nested?.length && !item.hideChildrenInMenu) {
        collect(nested, locale || parentLocale)
      } else if (item.code && item.path && item.name) {
        pages.set(item.code, { ...item, locale, key: item.path })
      }
    }
  }
  collect(menus)

  const result: MenuDataItem[] = []
  const addGroup = (id: string, children: MenuDataItem[]) => {
    if (!children.length) return
    const path = `/${lng}/workspace/${id}`
    result.push({ key: path, path, name: id, locale: `menu.workspace.${id}`, children })
  }

  for (const workspace of workspaces) {
    if ('standaloneCode' in workspace) {
      const page = pages.get(workspace.standaloneCode)
      if (page) result.push(page)
      pages.delete(workspace.standaloneCode)
      continue
    }
    const children: MenuDataItem[] = []
    for (const code of workspace.codes) {
      const page = pages.get(code)
      if (page) children.push(page)
      pages.delete(code)
    }
    addGroup(workspace.id, children)
  }
  addGroup('more', Array.from(pages.values()))
  return result
}
