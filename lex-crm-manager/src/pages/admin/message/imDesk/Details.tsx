import {
  ClockCircleOutlined,
  EditOutlined,
  FlagOutlined,
  LockOutlined,
  RobotOutlined,
  TagOutlined,
  TeamOutlined,
  UserOutlined
} from '@ant-design/icons'
import { useRequest } from 'ahooks'
import { Alert, Button, Empty, Input, Mentions, message, Modal, Rate, Select, Spin, Tag, Typography } from 'antd'
import React, { useRef, useState } from 'react'

import { accessDenied, requestId, type Session } from '../../../../../../packages/im/client'
import { ComposerIcon } from '../../../../../../packages/im/ComposerTools'
import { eventLabel, labels, statusLabel } from '../../../../../../packages/im/copy'
import { EmojiButton } from '../../../../../../packages/im/emoji'
import { ThreadPane } from '../../../../../../packages/im/Thread'
import { bareId, Face, LoadError, priorities, teamLabel, timestamp } from './common'
import Customer from './Customer'
import { localizedTag, tagLabels, useDeskText } from './language'
import { addNote, type Agent, assist, type Detail, getFaqs, getMentions, type Metadata, saveMetadata } from './service'
type Actions = { saved: () => void; revoked: () => void }
type Props = Actions & {
  data: Detail
  insert: (text: string) => boolean
  name: string
  locale: string
  writable: boolean
  follow: () => void
  note: () => void
  transfer?: () => void
  onHistory: (s?: Session) => void
  history?: Session
  agent: Agent
}

export default function Details({
  data,
  insert,
  name,
  locale,
  writable,
  follow,
  note,
  transfer,
  onHistory,
  history,
  agent,
  saved,
  revoked
}: Props) {
  const tr = useDeskText()

  const t = labels(locale)
  const { item, notes, rating } = data
  const { session, priority, labels: tags, snoozedUntil } = item
  const canEdit = writable && session.state !== 'CLOSED'
  const paused = Number(snoozedUntil) > Date.now()
  const choices = Array.from(new Set([item.team, ...(data.teams || [])].filter(Boolean)))
  const presets = tagLabels
  const [editing, edit] = useState<string[]>()
  const [busy, setBusy] = useState(false)
  const options = priorities(tr)
  const solved = { yes: tr('resolved'), no: tr('unresolved'), soon: tr('undecided') }
  async function save(changes: Partial<Metadata>) {
    if (busy || !canEdit) return
    setBusy(true)
    try {
      await saveMetadata(session.id, changes)
      edit(undefined)
      saved()
      if (changes.snoozedUntil !== undefined || changes.team !== undefined) follow()
      message.success(tr('updated'))
    } catch (e) {
      if (accessDenied(e)) revoked()
      else message.error(tr('updateFailed'))
    } finally {
      setBusy(false)
    }
  }
  const normalized = Array.from(new Set(editing?.map((s) => s.trim()).filter(Boolean)))
  const invalid = normalized.length > 12 || normalized.some((s) => s.length > 32 || /[\p{Cc}]/u.test(s))
  return (
    <div className="desk-detail-scroll">
      <div className="desk-profile">
        <Face name={name} size={54} />
        <b>{name}</b>
        {session.customer.startsWith('g:') ? (
          <small>{t.guest}</small>
        ) : (
          <Typography.Text type="secondary" copyable={{ text: bareId(session.customer) }}>
            ID {bareId(session.customer)}
          </Typography.Text>
        )}
      </div>
      <div className="desk-section">
        <div className="desk-field">
          <UserOutlined />
          {tr('owner')}
          <Button
            type="text"
            size="small"
            className="desk-assignee"
            disabled={!transfer}
            onClick={transfer}
            aria-label={transfer ? tr('changeOwner') : undefined}
          >
            {item.agentName && <Face size={22} name={item.agentName} />}
            {item.agentName || (session.agent ? bareId(session.agent) : statusLabel(session.state, t))}
            {transfer && ' ▾'}
          </Button>
        </div>
        <div className="desk-field">
          <TeamOutlined />
          {tr('team')}
          {transfer ? (
            <Button type="text" size="small" className="desk-assignee" disabled={busy} onClick={transfer} aria-label={tr('receivingTeam')}>
              {teamLabel(item.team, locale)} ▾
            </Button>
          ) : canEdit && choices.length ? (
            <Select
              aria-label={tr('team')}
              variant="borderless"
              size="small"
              value={item.team || undefined}
              disabled={busy}
              options={choices.map((value) => ({ value, label: teamLabel(value, locale) }))}
              onChange={(team) => save({ team })}
            />
          ) : (
            <b>{teamLabel(item.team, locale) || '–'}</b>
          )}
        </div>
        <div className="desk-field">
          <FlagOutlined />
          {tr('priority')}
          {canEdit ? (
            <Select
              className={'desk-priority-' + priority}
              aria-label={tr('priority')}
              variant="borderless"
              size="small"
              disabled={busy}
              value={priority}
              options={options}
              onChange={(value) => save({ priority: value })}
            />
          ) : (
            <b>{options.find((o) => o.value === priority)?.label}</b>
          )}
        </div>
        {(paused || (canEdit && (session.state === 'HUMAN' || session.state === 'WAITING'))) && (
          <>
            <div className="desk-field">
              <ClockCircleOutlined />
              {tr('snooze')}
              {canEdit && (
                <Select
                  aria-label={tr('snooze')}
                  variant="borderless"
                  size="small"
                  disabled={busy}
                  value={undefined}
                  placeholder={paused ? tr('adjust') : tr('duration')}
                  options={[
                    ...(paused ? [{ value: 0, label: tr('resumeNow') }] : []),
                    { value: 1, label: tr('oneMinute') },
                    { value: 15, label: tr('fifteenMinutes') },
                    { value: 60, label: tr('oneHour') },
                    { value: 240, label: tr('fourHours') },
                    { value: 1440, label: tr('oneDay') }
                  ]}
                  onChange={(minutes: number) => save({ snoozedUntil: minutes ? Date.now() + minutes * 60000 : 0 })}
                />
              )}
            </div>
            {paused && (
              <small>
                {tr('resumeTime')} · {timestamp(snoozedUntil, locale)}
              </small>
            )}
          </>
        )}
        <div className="desk-field">
          <TagOutlined />
          {tr('tags')}
          {canEdit && (
            <Button type="text" size="small" icon={<EditOutlined />} disabled={busy} onClick={() => edit(tags)}>
              {tr('edit')}
            </Button>
          )}
        </div>
        <div className="desk-tags">
          {tags.map((tag) => (
            <Tag key={tag} bordered={false} color={tag.includes('VIP') ? 'orange' : 'blue'}>
              {localizedTag(tag, tr)}
            </Tag>
          ))}
          {!tags.length && <small>{tr('noTags')}</small>}
        </div>
      </div>
      <Customer
        locale={locale}
        session={session}
        canReply={!paused && session.state === 'HUMAN' && session.agent === agent.id}
        insert={insert}
        revoked={revoked}
      />
      <details className="desk-section">
        <summary>{tr('conversationLog')}</summary>
        <div className="desk-field">
          <TeamOutlined />
          {tr('brandQueue')}
          <b>{session.brand}</b>
        </div>

        <div className="desk-field">
          {tr('identity')}
          <b>{session.customer.startsWith('g:') ? t.guest : tr('signedIn')}</b>
        </div>
        {session.reason && (
          <div className="desk-field">
            {tr('conversationLog')}
            <b>{eventLabel(session.reason, t, locale)}</b>
          </div>
        )}
        <div className="desk-field">
          {tr('conversationId')}
          <Typography.Text ellipsis copyable={{ text: session.id }}>
            {session.id}
          </Typography.Text>
        </div>
      </details>
      <details open className="desk-section">
        <summary>
          <LockOutlined /> {tr('privateNote')} · {notes.length}
        </summary>
        {writable && (
          <Button type="link" size="small" onClick={note}>
            {tr('addNote')}
          </Button>
        )}
        {notes.map((n) => (
          <article className="desk-note" key={n.id}>
            <small>
              {bareId(n.author)} · {timestamp(n.createdAt, locale, true)}
            </small>
            <p>{n.body}</p>
          </article>
        ))}
      </details>
      {!!data.previousResolutions?.length && (
        <details className="desk-section">
          <summary>
            {tr('pastResolutions')} · {data.previousResolutions.length}
          </summary>
          {data.previousResolutions.map((round) => (
            <article key={round.version}>
              <small>
                {timestamp(round.closedAt, locale)} {round.agent && ' · ' + bareId(round.agent)}
              </small>
              {round.resolution && <p>{round.resolution}</p>}
              {round.rating?.score ? (
                <>
                  <Rate disabled value={Number(round.rating.score)} />
                  <p>
                    {solved[round.rating.solved]} {round.rating.comment}
                  </p>
                </>
              ) : null}
            </article>
          ))}
        </details>
      )}
      {session.state === 'CLOSED' && (
        <details open className="desk-section">
          <summary>{tr('serviceRating')}</summary>
          {data.resolution && (
            <p>
              {tr('resolution')} · {data.resolution}
            </p>
          )}
          {rating && Number(rating.score) > 0 ? (
            <>
              <Rate disabled value={Number(rating.score)} />
              <p>{solved[rating.solved]}</p>
              <p>{rating.comment}</p>
            </>
          ) : (
            <small>{tr('notRated')}</small>
          )}
        </details>
      )}
      <details className="desk-section">
        <summary>
          {tr('pastChats')} · {data.history.length}
        </summary>
        {data.history.map((s) => (
          <Button key={s.id} type="link" size="small" onClick={() => onHistory(s)}>
            {timestamp(s.updatedAt, locale)} · {statusLabel(s.state, t)}
          </Button>
        ))}
      </details>
      {canEdit && (
        <Modal
          title={tr('editTags')}
          open={!!editing}
          onCancel={() => edit(undefined)}
          onOk={() => save({ labels: normalized })}
          confirmLoading={busy}
          okButtonProps={{ disabled: invalid }}
          destroyOnHidden
        >
          <div className="desk-tags" style={{ marginBottom: 12 }}>
            {Array.from(new Set([...tags, ...presets])).map((tag) => {
              const active = normalized.includes(tag)
              return (
                <Button
                  key={tag}
                  size="small"
                  type={active ? 'primary' : 'default'}
                  aria-pressed={active}
                  disabled={!active && normalized.length >= 12}
                  onClick={() => edit(active ? normalized.filter((s) => s !== tag) : [...normalized, tag])}
                >
                  {localizedTag(tag, tr)}
                </Button>
              )
            })}
          </div>
          <Select
            mode="tags"
            open={false}
            style={{ width: '100%' }}
            value={editing}
            labelRender={({ value }) => localizedTag(String(value), tr)}
            maxCount={12}
            status={invalid ? 'error' : undefined}
            tokenSeparators={[',', '，']}
            onChange={edit}
            placeholder={tr('enterTags')}
          />
          <Typography.Text type={invalid ? 'danger' : 'secondary'}>{tr('tagLimit')}</Typography.Text>
        </Modal>
      )}
      {history && (
        <Modal title={tr('pastChats')} width={720} footer={null} open onCancel={() => onHistory()}>
          <div className="im-desk desk-history">
            <ThreadPane
              key={history.id}
              initial={history}
              scope="desk"
              identity={agent.id}
              locale={locale}
              onChange={() => {}}
              onDenied={() => onHistory()}
            />
          </div>
        </Modal>
      )}
    </div>
  )
}

export function NoteEditor({
  brand,
  locale,
  agentId,
  id,
  name,
  inline,
  mention,
  initialDraft,
  onDraft,
  close,
  saved,
  revoked
}: Actions & {
  brand: string
  locale: string
  agentId: string
  id: string
  name: string
  inline?: boolean
  mention?: boolean
  initialDraft?: string
  onDraft: (text: string, sent?: string) => void
  close: () => void
}) {
  const tr = useDeskText()

  const input = useRef<React.ComponentRef<typeof Mentions>>(null)
  const members = useRequest(() => getMentions(brand, id), {
    onError(e) {
      if (accessDenied(e)) revoked()
    }
  })
  const [body, setBody] = useState(initialDraft || '')
  function changeBody(value: string) {
    setBody(value)
    onDraft(value)
  }
  const mentions = body.match(/@u:[1-9][0-9]{0,18}(?![0-9])/g) || []
  const invalid = mentions.some((token) => !members.data?.some((member) => token.slice(1) === member.id))
  const disabled = !body.trim() || body.trim() === '@' || invalid || body.length > 4000
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef<{ body: string; id: string }>()
  async function submit() {
    if (busy || disabled) return
    setBusy(true)
    if (pending.current?.body !== body) pending.current = { body, id: requestId() }
    try {
      await addNote(id, body.trim(), pending.current.id)
      onDraft('', body)
      close()
      saved()
      message.success(tr('noteSaved'))
    } catch (e) {
      if (accessDenied(e)) revoked()
      else setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const emoji = (
    <span className="desk-note-emoji">
      <EmojiButton
        locale={locale}
        identity={'desk-note:' + brand + ':' + agentId}
        disabled={busy}
        getInput={() => input.current?.nativeElement.querySelector('textarea')}
        onChange={changeBody}
      />
    </span>
  )
  const editor = (
    <>
      {!inline && <p>{tr('notePrivacy')}</p>}
      <Mentions
        ref={input}
        autoFocus
        rows={inline ? 2 : 6}
        maxLength={4000}
        disabled={busy}
        value={body}
        onChange={changeBody}
        placeholder={tr('mentionHint')}
        options={members.data?.map((m) => ({ value: m.id, label: m.name + ' · ' + m.id + ' ' + teamLabel(m.team, locale) }))}
        filterOption={(input, option) =>
          String(members.data?.find((m) => m.id === option.value)?.name + ' ' + option.value)
            .toLowerCase()
            .includes(input.toLowerCase())
        }
      />

      {mention && !members.error && (
        <div className="desk-tags" style={{ margin: '6px 0', maxHeight: 90, overflowY: 'auto' }}>
          {members.loading ? (
            <Spin size="small" />
          ) : members.data?.length ? (
            members.data.map((m) => (
              <Button
                key={m.id}
                size="small"
                disabled={busy || body.length + m.id.length + 3 > 4000}
                title={m.id + ' · ' + teamLabel(m.team, locale)}
                onClick={() => changeBody(body.trimEnd() + (body.trimEnd() ? ' ' : '') + '@' + m.id + ' ')}
              >
                @{m.name || bareId(m.id)}
              </Button>
            ))
          ) : (
            <small>{tr('noColleagues')}</small>
          )}
        </div>
      )}
      {invalid && !members.loading && <Alert type="warning" message={tr('mentionRestricted')} />}
      {members.error && <LoadError retry={members.refresh} />}
      {failed && <Alert type="error" message={tr('saveFailed')} />}
    </>
  )
  if (inline)
    return (
      <div className="desk-note-editor">
        {editor}
        <div className="desk-note-actions">
          {emoji}
          <LockOutlined /> {tr('teamOnly')}
          <button type="button" disabled={busy} onClick={close}>
            {tr('cancel')}
          </button>
          <Button type="primary" loading={busy} disabled={disabled} onClick={submit}>
            {tr('saveNote')}
          </Button>
        </div>
      </div>
    )
  return (
    <Modal
      title={
        <>
          <LockOutlined /> {tr('privateNote')} · {name}
        </>
      }
      open
      onCancel={close}
      onOk={submit}
      confirmLoading={busy}
      maskClosable={!busy}
      closable={!busy}
      keyboard={!busy}
      cancelButtonProps={{ disabled: busy }}
      okText={tr('saveNote')}
      okButtonProps={{ disabled }}
    >
      {editor}
      {emoji}
    </Modal>
  )
}

type ToolsProps = {
  quick: boolean
  closeQuick: () => void
  editing: boolean
  reply: () => void
  session: Session
  question?: string
  insert: (text: string) => boolean
  busy?: boolean
  note: () => void
  verify: () => void
}
export function ReplyTools(props: ToolsProps) {
  const tr = useDeskText()

  const { busy, note } = props
  const [tool, setTool] = useState<'assist'>()
  const suggestion = useRequest(() => assist(props.session.id), {
    manual: true,
    onError(e) {
      if (accessDenied(e)) props.verify()
    }
  })
  return (
    <>
      <div className="desk-replies">
        <button type="button" aria-pressed={!props.editing} onClick={props.reply}>
          <ComposerIcon name="reply" />
          {tr('reply')}
        </button>
        <button type="button" aria-pressed={props.editing} disabled={busy} onClick={note}>
          <ComposerIcon name="note" />
          {tr('privateNote')}
        </button>
        <button
          type="button"
          className="desk-assist"
          disabled={busy || props.editing}
          onClick={() => {
            setTool('assist')
            suggestion.run()
          }}
        >
          <ComposerIcon name="assistant" size={15} /> {tr('assistant')}
        </button>
      </div>
      {props.quick && <QuickReplies {...props} close={props.closeQuick} />}
      {tool === 'assist' && (
        <Assistant
          {...props}
          suggestion={suggestion}
          close={() => {
            suggestion.cancel()
            setTool(undefined)
          }}
        />
      )}
    </>
  )
}

type Suggestion = { data?: Awaited<ReturnType<typeof assist>>; error?: Error; loading: boolean; refresh: () => void }
function Assistant({ suggestion, insert, busy, close }: ToolsProps & { suggestion: Suggestion; close: () => void }) {
  const tr = useDeskText()

  const source = {
    faq: tr('publishedAnswers'),
    model: tr('generated'),
    template: tr('localExcerpt')
  }
  const result = suggestion.data
  function accept() {
    if (!result?.reply || busy || suggestion.loading) return
    if (insert(result.reply)) close()
    else message.warning(tr('tooLong'))
  }
  return (
    <Modal
      open
      title={tr('assistant')}
      onCancel={close}
      onOk={accept}
      okText={tr('useDraft')}
      okButtonProps={{ disabled: !result?.reply || busy || suggestion.loading || !!suggestion.error }}
    >
      {suggestion.error ? (
        <LoadError retry={suggestion.refresh} />
      ) : !result || suggestion.loading ? (
        <Spin />
      ) : (
        <>
          <Tag color="purple">{source[result.source]}</Tag>
          <h4>{tr('summary')}</h4>
          <Typography.Paragraph>{result.summary}</Typography.Paragraph>
          <h4>{tr('suggestion')}</h4>
          <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{result.reply || tr('noSuggestion')}</Typography.Paragraph>
          <Alert showIcon type="warning" message={tr('verifyAnswer')} />
        </>
      )}
    </Modal>
  )
}

function grams(value: string) {
  const text = value.toLowerCase().replace(/[\s?？。.!！]+/g, '')
  return new Set(Array.from({ length: Math.max(0, text.length - 1) }, (_, i) => text.slice(i, i + 2)))
}
function QuickReplies({ session, question, insert, busy, verify, close }: ToolsProps & { close: () => void }) {
  const tr = useDeskText()

  const [keyword, setKeyword] = useState('')
  const faqs = useRequest(getFaqs, {
    onError(e) {
      if (accessDenied(e)) verify()
    }
  })
  const query = grams(question || '')
  const rows = faqs.data
    ?.filter(
      (f) =>
        f.published &&
        f.brand === session.brand &&
        f.language === session.language &&
        (f.question + ' ' + f.answer).toLowerCase().includes(keyword.trim().toLowerCase())
    )
    .map((f) => {
      const candidate = grams(f.question)
      const matches = Array.from(candidate).filter((pair) => query.has(pair)).length
      return { f, score: (2 * matches) / Math.max(1, candidate.size + query.size) }
    })
    .sort((a, b) => b.score - a.score)
  return (
    <Modal
      title={
        <>
          <RobotOutlined /> {tr('cannedReplies')} · {session.brand} · {session.language}
        </>
      }
      open
      onCancel={close}
      footer={null}
    >
      <Input autoFocus allowClear placeholder={tr('searchAnswers')} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
      {question && (
        <p>
          {tr('latestQuestion')} · {question.slice(0, 300)}
        </p>
      )}
      <div className="desk-suggestions">
        {faqs.error ? (
          <LoadError retry={faqs.refresh} />
        ) : faqs.loading ? (
          <Spin />
        ) : rows?.length ? (
          rows.map(({ f, score }, i) => (
            <article key={f.id}>
              <b>
                {!i && score >= 0.72 && <Tag color="purple">{tr('similar')}</Tag>}
                {f.question}
              </b>
              <p>{f.answer}</p>
              <Button
                size="small"
                disabled={busy}
                onClick={() => {
                  if (insert(f.answer)) close()
                  else message.warning(tr('tooLong'))
                }}
              >
                {tr('insertDraft')}
              </Button>
            </article>
          ))
        ) : (
          <Empty description={tr('noAnswers')} />
        )}
      </div>
    </Modal>
  )
}
