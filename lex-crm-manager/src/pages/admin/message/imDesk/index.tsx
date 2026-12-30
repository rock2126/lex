import './index.less'

import { DownOutlined, MobileOutlined, ReloadOutlined } from '@ant-design/icons'
import { history, useIntl, useLocation } from '@umijs/max'
import { useRequest, useSize } from 'ahooks'
import { Button, ConfigProvider, Dropdown, message, Spin } from 'antd'
import React, { useContext, useEffect, useRef, useState } from 'react'

import { SupportCountsContext } from '@/components/Admin/SupportMenu'
import { deskLabel, deskUrl, type DeskView, isFolder, readDeskTarget } from '@/utils/supportNavigation'

import { accessDenied, guestKey } from '../../../../../../packages/im/client'
import { bareId, Face, LoadError, polling, presenceLabels, teamLabel } from './common'
import Contacts from './Contacts'
import CustomerView from './CustomerView'
import Inbox from './Inbox'
import { useDeskText } from './language'
import { Knowledge, Monitor, Settings } from './Management'
import { type Agent, getAgent, getDetail, getOverview, type InboxItem, type Presence, setPresence } from './service'

const deskText = { fontSize: 13 }
const deskTheme = {
  components: {
    Badge: { indicatorHeightSM: 18, textFontSizeSM: 12 },
    Button: { ...deskText, fontWeight: 400 },
    Dropdown: deskText,
    Form: deskText,
    Input: deskText,
    InputNumber: deskText,
    Mentions: deskText,
    Modal: deskText,
    Select: deskText,
    Tabs: { titleFontSize: 13, titleFontSizeSM: 13 },
    Tag: { fontSizeSM: 12 }
  }
}

export default function ImDesk() {
  const locale = useIntl().locale
  const publish = useContext(SupportCountsContext)
  const me = useRequest(getAgent, {
    ...polling,
    pollingInterval: 30000,
    onError(e) {
      if (accessDenied(e)) publish()
    }
  })
  if (me.error && (!me.data || accessDenied(me.error))) return <LoadError retry={me.refresh} />
  if (!me.data) return <Spin />
  return (
    <ConfigProvider theme={deskTheme}>
      <Desk key={me.data.id + String(me.data.supervisor)} agent={me.data} locale={locale} verify={me.refresh} />
    </ConfigProvider>
  )
}

type Navigation = { conversation?: string; assignment?: { brand: string; agentId?: string } }

function Desk({ agent, locale, verify }: { agent: Agent; locale: string; verify: () => void }) {
  const tr = useDeskText()

  const location = useLocation()
  const { pathname, search } = location
  const navigation = location.state as Navigation | null
  const { view, team, preview } = readDeskTarget(search, agent.supervisor)
  const publish = useContext(SupportCountsContext)
  const [start, setStart] = useState<InboxItem>()
  const initial = start?.session.id === navigation?.conversation ? start : undefined
  const [revision, refresh] = useState(0)
  const drafts = useRef(new Map<string, string>())
  const root = useRef<HTMLElement>(null)
  const width = useSize(root)?.width ?? 0
  const stats = useRequest(getOverview, {
    ...polling,
    pollingInterval: 10000,
    onSuccess: publish,
    onError(e) {
      publish()
      if (accessDenied(e)) verify()
    }
  })
  const presence = useRequest(setPresence, {
    manual: true,
    onSuccess: () => verify(),
    onError() {
      verify()
      message.error(tr('statusError'))
    }
  })
  const statuses = presenceLabels(tr)
  const jump = useRequest(
    async (id: string) => {
      const key = history.location.key
      const { item } = await getDetail(id)
      return { key, item }
    },
    {
      manual: true,
      onSuccess({ key, item }) {
        if (history.location.key !== key) return
        const next = item.session.state === 'CLOSED' ? 'history' : Number(item.snoozedUntil) ? 'snoozed' : 'all'
        setStart(item)
        history.push(deskUrl(pathname, { view: next }), { conversation: item.session.id })
      },
      onError() {
        message.error(tr('openError'))
        verify()
      }
    }
  )

  function open(next: DeskView, assignment?: Navigation['assignment']) {
    history.push(deskUrl(pathname, { view: next }), { assignment })
  }

  function reload() {
    verify()
    stats.refresh()
    refresh((n) => n + 1)
  }
  const name = agent.name || bareId(agent.id)
  const brand = document.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.content
  return (
    <main ref={root} className="im-desk crm-im-desk">
      <header className="desk-toolbar">
        <Face name={name} size={28} />
        <b title={name}>{name}</b>
        <small>{tr(agent.supervisor ? 'supervisor' : 'agent')}</small>
        <Dropdown
          trigger={['click']}
          menu={{
            selectable: true,
            selectedKeys: [agent.status],
            items: Object.entries(statuses).map(([key, label]) => ({
              key,
              label: (
                <span className="desk-presence" data-status={key}>
                  {label}
                </span>
              )
            })),
            onClick: ({ key }) => presence.run(key as Presence)
          }}
        >
          <Button type="text" size="small" loading={presence.loading}>
            <span className="desk-presence" data-status={agent.status}>
              {statuses[agent.status]}
            </span>
            <DownOutlined />
          </Button>
        </Dropdown>
        <Button
          className="desk-preview-button"
          type="text"
          icon={<MobileOutlined />}
          aria-label={deskLabel('preview', locale)}
          onClick={() => history.push(deskUrl(pathname, { view, team, preview: true }), navigation)}
        >
          {deskLabel('preview', locale)}
        </Button>
        <Button type="text" aria-label={tr('refresh')} icon={<ReloadOutlined />} onClick={reload} />
      </header>
      {preview && (
        <Preview
          owner={agent.id}
          locale={locale}
          brand={brand || 'LEX'}
          onClose={(active) => {
            history.replace(deskUrl(pathname, { view, team }), navigation)
            reload()
            if (active && (agent.supervisor || active.state === 'WAITING' || active.agent === agent.id)) jump.run(active.id)
          }}
        />
      )}
      <div className="desk-main">
        {stats.error && <LoadError retry={reload} />}
        {!accessDenied(stats.error) && (
          <>
            {isFolder(view) && (
              <Inbox
                key={JSON.stringify([view, team, initial?.session.id])}
                team={team}
                initial={initial}
                drafts={drafts.current}
                agent={agent}
                locale={locale}
                folder={view}
                title={team ? teamLabel(team, locale) : deskLabel(view, locale)}
                count={
                  team
                    ? stats.data?.teams.find((row) => row.name === team)?.active ?? (stats.data ? 0 : undefined)
                    : stats.data?.[view === 'rated' ? 'ratings' : view]
                }
                narrow={width < 680}
                overlay={width < 950}
                revision={revision}
                follow={(id) => (id ? jump.run(id) : open('all'))}
                refreshCounts={stats.refresh}
                verify={verify}
              />
            )}
            {view === 'contacts' && <Contacts locale={locale} inspect={jump.run} revision={revision} verify={verify} />}
            {view === 'monitor' && agent.supervisor && (
              <Monitor
                locale={locale}
                inspect={jump.run}
                verify={verify}
                stats={stats.data}
                open={open}
                configure={(brand = 'default', agentId) => open('settings', { brand, agentId })}
                revision={revision}
              />
            )}
            {view === 'knowledge' && (
              <Knowledge
                resolved={() => open('history')}
                supervisor={agent.supervisor}
                locale={locale}
                revision={revision}
                verify={verify}
              />
            )}
            {view === 'settings' && agent.supervisor && (
              <Settings
                key={JSON.stringify(navigation?.assignment)}
                assignment={navigation?.assignment}
                locale={locale}
                revision={revision}
                verify={verify}
              />
            )}
          </>
        )}
      </div>
    </main>
  )
}

function Preview({ owner, ...props }: React.ComponentProps<typeof CustomerView> & { owner: string }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const key = 'lex.im.desk.owner'
    if (sessionStorage.getItem(key) !== owner) {
      sessionStorage.removeItem(guestKey)
      sessionStorage.setItem(key, owner)
    }
    setReady(true)
  }, [owner])
  return ready ? <CustomerView {...props} /> : null
}
