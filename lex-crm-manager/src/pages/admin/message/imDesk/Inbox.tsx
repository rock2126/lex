import {
  ArrowLeftOutlined,
  ClockCircleOutlined,
  CloseOutlined,
  FilterOutlined,
  FlagFilled,
  IdcardOutlined,
  MoreOutlined,
  SearchOutlined
} from '@ant-design/icons'
import { useDebounce, useRequest } from 'ahooks'
import { Badge, Button, Dropdown, Empty, Input, message, Spin, Tag } from 'antd'
import React, { useEffect, useRef, useState } from 'react'

import { accessDenied, type Session } from '../../../../../../packages/im/client'
import { eventLabel, labels } from '../../../../../../packages/im/copy'
import { ThreadPane, waitingForAgent } from '../../../../../../packages/im/Thread'
import { bareId, Face, LoadError, polling, portrait, priorities, stateText, teamLabel, timestamp } from './common'
import Details, { NoteEditor, ReplyTools } from './Details'
import { KnowledgeDraft } from './KnowledgeDraft'
import { localizedTag, useDeskText } from './language'
import { type Agent, type Folder, getDetail, type InboxItem, loadInbox, type Priority, saveMetadata } from './service'
import TransferButton from './TransferButton'

type Props = {
  drafts: Map<string, string>
  agent: Agent
  locale: string
  folder: Folder
  team?: string
  initial?: InboxItem
  title: string
  count?: number
  narrow: boolean
  overlay: boolean
  revision: number
  follow: (id?: string) => void
  refreshCounts: () => void
  verify: () => void
}

function customer(item: InboxItem, locale: string) {
  if (item.session.customer.startsWith('g:'))
    return [labels(locale).guest, item.customerName || item.session.customer.slice(2, 10)].join(' · ')
  return item.customerName || bareId(item.session.customer)
}

export default function Inbox(props: Props) {
  const tr = useDeskText()

  const { locale, title, count, folder, narrow, revision, refreshCounts, verify } = props
  const t = labels(locale)
  const firstLoad = useRef(!props.initial)
  const [selected, select] = useState<InboxItem | undefined>(props.initial)
  const [search, setSearch] = useState('')
  const keyword = useDebounce(search.trim(), { wait: 300 })
  const [priority, setPriority] = useState<Priority>()
  const [pages, setPages] = useState(1)
  const list = useRequest(() => loadInbox(folder, keyword, priority, pages, props.team), {
    ...polling,
    pollingInterval: 5000,
    refreshDeps: [keyword, priority, pages, revision],
    onError(e) {
      if (accessDenied(e)) {
        select(undefined)
        verify()
      }
    }
  })
  useEffect(() => {
    if (!firstLoad.current || !list.data || narrow) return
    firstLoad.current = false
    if (!selected) select(list.data.rows[0])
  }, [narrow, list.data, selected])
  const denied = accessDenied(list.error)
  const options = priorities(tr)
  function reload() {
    list.refresh()
    refreshCounts()
  }
  return (
    <div className="desk-workspace">
      {(!selected || !narrow) && (
        <aside className="desk-inbox">
          <header className="desk-heading">
            <h2>{title}</h2>
            <span className="desk-total">{count ?? '–'}</span>
            <Dropdown
              trigger={['click']}
              menu={{
                selectable: true,
                selectedKeys: [priority || ''],
                items: [{ key: '', label: tr('allPriorities') }, ...options.map((o) => ({ key: o.value, label: o.label }))],
                onClick: ({ key }) => {
                  setPriority(options.find((o) => o.value === key)?.value)
                  setPages(1)
                }
              }}
            >
              <Button type={priority ? 'primary' : 'text'} aria-label={tr('filterPriority')} icon={<FilterOutlined />} />
            </Dropdown>
          </header>
          <div className="desk-search">
            <Input
              allowClear
              variant="filled"
              maxLength={128}
              prefix={<SearchOutlined />}
              placeholder={tr('searchInbox')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPages(1)
              }}
            />
            {priority && (
              <Tag
                closable
                onClose={() => {
                  setPriority(undefined)
                  setPages(1)
                }}
              >
                {tr('priority')} · {options.find((o) => o.value === priority)?.label}
              </Tag>
            )}
          </div>
          {list.error && <LoadError retry={reload} />}
          <div className="desk-results">
            {!list.data && list.loading && <Spin />}
            {!denied &&
              list.data?.rows.map((row) => {
                const s = row.session
                const name = customer(row, locale)
                const waiting = Number(row.waitingSince) > 0
                const paused = Number(row.snoozedUntil) > Date.now()
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="desk-item"
                    aria-pressed={selected?.session.id === s.id}
                    onClick={() => select(row)}
                  >
                    <Face name={name} />
                    <span className="desk-lines">
                      <span>
                        <b>{name}</b>
                        <time>{timestamp(s.updatedAt, locale, true)}</time>
                      </span>
                      <span>
                        <span className="desk-preview">
                          {row.preview || (s.reason ? eventLabel(s.reason, t, locale) : stateText(s.state, tr))}
                        </span>
                        <Badge count={Number(row.unread)} size="small" color="var(--desk-primary)" />
                      </span>
                      <span>
                        <span className={'desk-tag ' + (paused ? 'pause' : waiting ? 'wait' : '')}>
                          {paused ? tr('snoozed') : (row.labels[0] && localizedTag(row.labels[0], tr)) || stateText(s.state, tr)}
                        </span>
                        {(row.priority === 'urgent' || row.priority === 'high') && (
                          <FlagFilled style={{ color: row.priority === 'urgent' ? 'var(--desk-danger)' : 'var(--desk-amber)' }} />
                        )}
                        <small>{row.agentName || (s.agent ? bareId(s.agent) : s.state === 'AI' ? t.AI : stateText(s.state, tr))}</small>
                      </span>
                    </span>
                  </button>
                )
              })}
            {!denied && list.data?.more && (
              <Button type="link" loading={list.loading} onClick={() => setPages((p) => p + 1)}>
                {t.more}
              </Button>
            )}
            {!list.error && list.data?.rows.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tr('emptyResults')} />}
          </div>
        </aside>
      )}
      {selected && !denied ? (
        <Conversation
          key={selected.session.id}
          {...props}
          initial={selected}
          close={() => select((current) => (current?.session.id === selected.session.id ? undefined : current))}
          reload={reload}
        />
      ) : (
        !narrow && (
          <div className="desk-placeholder">
            <Empty description={tr('chooseConversation')} />
          </div>
        )
      )}
    </div>
  )
}

type ConversationProps = Props & { initial: InboxItem; close: () => void; reload: () => void }

function Conversation({
  drafts,
  agent,
  locale,
  narrow,
  overlay,
  initial,
  close,
  reload,
  revision,
  verify,
  follow,
  team,
  folder
}: ConversationProps) {
  const tr = useDeskText()

  const [open, setOpen] = useState<boolean>()
  const showDetails = open ?? !overlay
  const insertRef = useRef<(text: string) => boolean>()
  const [draft, setDraft] = useState<{ question: string; answer: string }>()
  const [note, setNote] = useState<'note' | 'mention' | 'detail'>()
  const [transferring, setTransferring] = useState(false)
  const [snoozedUntil, setSnoozedUntil] = useState(Number(initial.snoozedUntil))
  const [quick, setQuick] = useState(false)
  const [session, setSession] = useState(initial.session)
  const [history, setHistory] = useState<Session>()
  const id = initial.session.id
  const privateKey = id + ':note'
  function saveDraft(key: string, text: string, sent?: string) {
    if (sent !== undefined && drafts.get(key) !== sent) return
    if (text) drafts.set(key, text)
    else drafts.delete(key)
  }
  const noteDraft = {
    locale,
    agentId: agent.id,
    initialDraft: drafts.get(privateKey),
    onDraft: (text: string, sent?: string) => saveDraft(privateKey, text, sent)
  }
  function revoked() {
    drafts.delete(id)
    drafts.delete(privateKey)
    close()
    reload()
    verify()
    message.warning(tr('revoked'))
  }
  const detail = useRequest(() => getDetail(id), {
    ...polling,
    pollingInterval: 10000,
    refreshDeps: [revision],
    onSuccess: ({ item }) => setSnoozedUntil(Number(item.snoozedUntil)),
    onError(e) {
      if (accessDenied(e)) revoked()
    }
  })
  const item = detail.data?.item ?? initial
  const latest = Number(item.session.version) > Number(session.version) ? item.session : session
  const writable = agent.supervisor || latest.agent === agent.id
  const paused = snoozedUntil > Date.now()
  const canTransfer =
    writable &&
    (latest.state === 'HUMAN' || (agent.supervisor && (waitingForAgent(latest) || (latest.state === 'AI' && Number(latest.seq) > 0))))
  const name = customer(item, locale)
  const minutes = Math.max(0, Math.floor((Date.now() - Number(item.waitingSince)) / 60000))
  const overdue = minutes >= Number(item.slaMinutes)
  function changed(next: Session, _name?: string, _team?: string, until?: number) {
    const sleepChanged = until !== undefined && until !== snoozedUntil
    if (sleepChanged) setSnoozedUntil(until)
    if (!sleepChanged && Number(next.version) <= Number(session.version) && Number(next.seq) <= Number(session.seq)) return
    if (next.reason === 'TRANSFERRED' && next.agent !== agent.id && !agent.supervisor) {
      revoked()
      return
    }
    setSession(next)
    saved()
  }
  function applied(next: Session) {
    setTransferring(false)
    if (!agent.supervisor && next.agent !== agent.id && next.state !== 'WAITING') {
      drafts.delete(id)
      drafts.delete(privateKey)
      close()
      reload()
      follow()
      return
    }
    setSession(next)
    saved()
    const target = next.state === 'CLOSED' ? 'history' : 'all'
    if (team || folder !== target) follow(id)
  }
  function saved() {
    detail.refresh()
    reload()
  }
  const snooze = useRequest(
    async (minutes: number) => {
      const until = minutes ? Date.now() + minutes * 60000 : 0
      await saveMetadata(id, { snoozedUntil: until })
      return until
    },
    {
      manual: true,
      onSuccess(until) {
        setSnoozedUntil(until)
        saved()
        follow(id)
      },
      onError(e) {
        if (accessDenied(e)) revoked()
        else message.error(tr('snoozeFailed'))
      }
    }
  )
  const visible = !(overlay && showDetails) && !history
  return (
    <>
      <section
        className="desk-chat"
        lang={locale}
        style={
          {
            display: overlay && showDetails ? 'none' : undefined,
            '--desk-customer-avatar': 'var(--im-portrait-' + portrait(name) + ')',
            '--desk-agent-avatar': 'var(--im-portrait-' + portrait(agent.name || bareId(agent.id)) + ')'
          } as React.CSSProperties
        }
      >
        <header className="desk-heading">
          {narrow && <Button type="text" aria-label={tr('backInbox')} icon={<ArrowLeftOutlined />} onClick={close} />}
          <h2>{name}</h2>
          <span className="desk-tag">{paused ? tr('snoozed') : stateText(latest.state, tr)}</span>
          {!showDetails && (
            <Button type="default" icon={<IdcardOutlined />} aria-label={tr('details')} onClick={() => setOpen(!showDetails)}>
              {!narrow ? tr('showDetails') : null}
            </Button>
          )}
        </header>
        {detail.error && <LoadError retry={detail.refresh} />}
        <ThreadPane
          initial={initial.session}
          scope="desk"
          identity={agent.id}
          deskId={agent.id}
          deskPresence={agent.status}
          refreshDeskPresence={verify}
          onDeskConflict={(reason) => message.warning(reason)}
          supervisor={agent.supervisor}
          locale={locale}
          visible={visible && note !== 'detail' && !draft}
          initialDraft={drafts.get(id)}
          onDraft={(text, sent) => saveDraft(id, text, sent)}
          privateEditor={!!note}
          deskSnoozedUntil={snoozedUntil}
          deskStatus={
            <>
              {latest.state !== 'CLOSED' &&
                (paused ? (
                  <div className="desk-wait">
                    <ClockCircleOutlined /> {tr('snoozedUntil')} {timestamp(snoozedUntil, locale, true)}
                    {writable && (
                      <Button size="small" type="primary" loading={snooze.loading} onClick={() => snooze.run(0)}>
                        {tr('resume')}
                      </Button>
                    )}
                  </div>
                ) : (
                  Number(item.waitingSince) > 0 && (
                    <div className={'desk-wait ' + (overdue ? 'late' : '')}>
                      <ClockCircleOutlined />
                      {overdue ? tr('overdueBy', { minutes: minutes - item.slaMinutes }) : tr('waitingFor', { minutes })}
                      <span>
                        {[item.agentName || stateText(latest.state, tr), teamLabel(item.team, locale)].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  )
                ))}
            </>
          }
          onQuickReply={() => setQuick(true)}
          onMention={() => setNote('mention')}
          deskCustomerName={name}
          deskNotes={detail.error ? undefined : detail.data?.notes}
          deskAgentName={item.session.agent === latest.agent ? item.agentName : undefined}
          deskInsertRef={insertRef}
          onKnowledgeDraft={agent.supervisor ? (question, answer) => setDraft({ question, answer }) : undefined}
          onChange={changed}
          onDeskAction={applied}
          onDenied={revoked}
          renderTransfer={(s, busy, transfer, action) => (
            <>
              {s.state === 'HUMAN' && (
                <Dropdown
                  disabled={busy || snooze.loading}
                  trigger={['click']}
                  menu={{
                    items: [
                      { key: 'queue', label: tr('requeue') },
                      { key: 'ai', label: tr('resumeAi') }
                    ],
                    onClick: ({ key }) => action(key === 'queue' ? 'queue' : 'ai')
                  }}
                >
                  <button type="button" aria-label={tr('more')}>
                    <MoreOutlined />
                  </button>
                </Dropdown>
              )}
              <TransferButton
                key={s.version}
                sessionId={s.id}
                locale={locale}
                busy={busy}
                transfer={transfer}
                currentTeam={item.team}
                teams={detail.data?.teams ?? []}
                open={transferring}
                setOpen={setTransferring}
              />
              <Dropdown
                disabled={busy || snooze.loading}
                trigger={['click']}
                menu={{
                  items: [
                    ...(paused ? [{ key: '0', label: tr('resumeNow') }] : []),
                    ...[1, 15, 60, 1440].map((n) => ({
                      key: String(n),
                      label: n === 1440 ? tr('tomorrow') : n + tr('minuteSuffix')
                    }))
                  ],
                  onClick: ({ key }) => snooze.run(Number(key))
                }}
              >
                <button type="button" title={tr('snoozeChat')} aria-label={tr('snoozeChat')}>
                  <ClockCircleOutlined />
                </button>
              </Dropdown>
            </>
          )}
          renderDeskTools={(s, insert, question, busy) => (
            <>
              <ReplyTools
                quick={quick}
                closeQuick={() => setQuick(false)}
                editing={!!note}
                reply={() => setNote(undefined)}
                session={s}
                insert={insert}
                question={question}
                busy={busy}
                note={() => setNote('note')}
                verify={verify}
              />
              {note && note !== 'detail' && (
                <NoteEditor
                  {...noteDraft}
                  inline
                  mention={note === 'mention'}
                  brand={latest.brand}
                  name={name}
                  id={id}
                  close={() => setNote(undefined)}
                  saved={saved}
                  revoked={revoked}
                />
              )}
            </>
          )}
        />
      </section>
      {showDetails && (
        <aside className="desk-detail">
          <header className="desk-heading">
            <h2>{tr('details')}</h2>
            <Button
              type="text"
              aria-label={tr('hideDetails')}
              icon={overlay ? <ArrowLeftOutlined /> : <CloseOutlined />}
              onClick={() => setOpen(false)}
            />
          </header>
          {detail.error && <LoadError retry={detail.refresh} />}
          {detail.data && !accessDenied(detail.error) ? (
            <Details
              follow={() => follow(id)}
              data={{ ...detail.data, item: { ...item, session: latest, snoozedUntil } }}
              insert={(text) => {
                if (insertRef.current?.(text)) {
                  if (overlay) setOpen(false)
                  return true
                }
                return false
              }}
              name={name}
              locale={locale}
              writable={writable}
              transfer={canTransfer ? () => setTransferring(true) : undefined}
              note={() => setNote('detail')}
              onHistory={setHistory}
              history={history}
              agent={agent}
              saved={saved}
              revoked={revoked}
            />
          ) : (
            detail.loading && <Spin />
          )}
        </aside>
      )}
      {draft && agent.supervisor && (
        <KnowledgeDraft {...draft} brand={latest.brand} language={latest.language} close={() => setDraft(undefined)} verify={verify} />
      )}
      {note === 'detail' && writable && (
        <NoteEditor
          {...noteDraft}
          brand={latest.brand}
          name={name}
          id={id}
          close={() => setNote(undefined)}
          saved={saved}
          revoked={revoked}
        />
      )}
    </>
  )
}
