import './index.less'

import {
  BarChartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ContactsOutlined,
  InboxOutlined,
  MessageOutlined,
  MobileOutlined,
  PauseCircleOutlined,
  RobotOutlined,
  SettingOutlined,
  UserAddOutlined,
  UserOutlined
} from '@ant-design/icons'
import type { MenuDataItem } from '@ant-design/pro-components'
import { Link, useLocation } from '@umijs/max'
import React, { createContext, useCallback, useEffect, useState } from 'react'

import type { Overview } from '@/pages/admin/message/imDesk/service'
import { readDeskTarget, selectedDeskKey, type SupportCounts, type SupportLink, supportMenu } from '@/utils/supportNavigation'

export const SupportCountsContext = createContext<(stats?: Overview) => void>(() => undefined)

export function useSupportMenu(locale: string, user?: User.UserInfo) {
  const { pathname, search } = useLocation()
  const active = pathname === '/' + locale + '/msg/im-desk'
  const scope = user?.user_id && [user.tenant_id, user.user_id, user.role_id, user.role_name].join(':')
  const [expanded, setExpanded] = useState(false)
  const [snapshot, setSnapshot] = useState<{ scope: string; counts: SupportCounts }>()
  const counts = snapshot && snapshot.scope === scope ? snapshot.counts : undefined
  const supervisor = counts?.supervisor ?? !!user?.role_name?.split(',').includes('administrator')
  const target = active ? readDeskTarget(search, supervisor) : undefined
  const publish = useCallback(
    (data?: Overview) => {
      if (!scope || !data) return setSnapshot(undefined)
      const { all, mine, waiting, unanswered, mentions, snoozed, history, teams, supervisor } = data
      setSnapshot({ scope, counts: { all, mine, waiting, unanswered, mentions, snoozed, history, teams, supervisor } })
    },
    [scope]
  )

  useEffect(() => {
    if (!scope || active || !expanded) return
    let live = true
    import('@/pages/admin/message/imDesk/service')
      .then(({ getOverview }) => (live ? getOverview() : undefined))
      .then((stats) => {
        if (live) publish(stats)
      })
      .catch(() => {
        if (live) publish()
      })
    return () => {
      live = false
    }
  }, [scope, active, expanded, publish])

  return {
    publish,
    onOpenChange: (keys: string[] | false) => setExpanded(!!keys && keys.includes('/' + locale + '/workspace/support')),
    selection: target ? { selectedKeys: [selectedDeskKey(pathname, target)] } : {},
    postMenuData: (items: MenuDataItem[] = []) => supportMenu(items, locale, supervisor, counts, target)
  }
}

const icons: Partial<Record<SupportLink['kind'], React.ReactNode>> = {
  all: <MessageOutlined />,
  mine: <UserOutlined />,
  waiting: <UserAddOutlined />,
  unanswered: <ClockCircleOutlined />,
  mentions: <span className="crm-support-at">@</span>,
  snoozed: <PauseCircleOutlined />,
  history: <CheckCircleOutlined />,
  contacts: <ContactsOutlined />,
  monitor: <BarChartOutlined />,
  knowledge: <RobotOutlined />,
  settings: <SettingOutlined />,
  preview: <MobileOutlined />
}

export function SupportMenuLabel({ item }: { item: MenuDataItem }) {
  const { kind, color, count } = item.supportLink as SupportLink
  if (kind === 'inbox' || kind === 'teams') {
    return (
      <span className="crm-support-section">
        {kind === 'inbox' && <InboxOutlined />}
        {item.name}
      </span>
    )
  }
  return (
    <Link className="crm-support-row" data-kind={kind} to={item.path!}>
      <span className="crm-support-symbol" aria-hidden="true">
        {kind === 'team' ? <i className={'crm-support-dot ' + color} /> : icons[kind]}
      </span>
      <span className="crm-support-title" title={item.name}>
        {item.name}
      </span>
      {(kind === 'team' || count !== undefined) && <span className="crm-support-count">{count ?? '–'}</span>}
    </Link>
  )
}
