import React, { useEffect, useRef, useState } from '@/im/runtime'
import { accessDenied, api, attachmentLimit, requestId, type Scope, type Session, type Thread, type Message } from './client'
import { attachmentLabels, labels, statusLabel, eventLabel, widgetLabels, voiceLabels } from './copy'
import { publicAgentName } from './publicAgentName'
import { deskLabels, errorLabel, supportLabels } from './language'
import { VoicePreview, VoiceRecorder, type VoiceError } from './VoiceRecorder'
import { AttachmentView } from './Attachment'
import { ShareDeposit, SharedOrder } from './Deposit'
import { ComposerIcon, ToolButton } from './ComposerTools'
import { EmojiButton } from './emoji'
import { DeskAssignment, type DeskPresence } from './DeskAssignment'
import './im.css'

function BotAvatar() {
  return (
    <span className="im-avatar" aria-hidden="true">
      <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinejoin="round">
        <path d="m10 3 2.5 7L20 13l-7.5 2.5L10 23l-2.5-7.5L1 13l6.5-3L10 3zM19 1v7M15.5 4.5h7" />
      </svg>
    </span>
  )
}

const automaticQueueReasons = new Set(['NO_KNOWLEDGE', 'AI_UNAVAILABLE', 'AI_DISABLED', 'AI_BUSY', 'ATTACHMENT_REVIEW'])

export function waitingForAgent(session: Session) {
  return session.state === 'WAITING' && Boolean(session.reason && !automaticQueueReasons.has(session.reason))
}

export function ThreadPane({
  initial,
  scope,
  locale,
  identity,
  onChange,
  questions = [],
  deskId,
  deskPresence,
  refreshDeskPresence,
  onDeskConflict,
  renderTransfer,
  onDeskAction,
  deskNotes,
  renderDeskTools,
  onQuickReply,
  onMention,
  privateEditor = false,
  deskInsertRef,
  deskCustomerName,
  deskAgentName,
  customerSupportName,
  onKnowledgeDraft,
  onDenied,
  visible = true,
  renderInlineRating,
  renderDepositPrompt,
  deskStatus,
  deskSnoozedUntil,
  initialDraft,
  onDraft,
  supervisor = false
}: {
  initial: Session
  scope: Scope
  locale: string
  identity: string
  onChange: (s: Session, agentName?: string, team?: string, snoozedUntil?: number) => void
  questions?: string[]
  deskId?: string
  deskPresence?: DeskPresence
  refreshDeskPresence?: () => void
  onDeskConflict?: (reason: string) => void
  onDeskAction?: (session: Session) => void
  renderTransfer?: (
    session: Session,
    busy: boolean,
    transfer: (target: { agent?: string; team: string }) => Promise<void>,
    action: (value: 'queue' | 'ai') => void
  ) => JSX.Element
  deskNotes?: { id: string; author: string; body: string; createdAt: number }[]
  deskCustomerName?: string
  deskAgentName?: string
  customerSupportName?: string
  onQuickReply?: () => void
  onMention?: () => void
  privateEditor?: boolean
  deskInsertRef?: { current?: (text: string) => boolean }
  onKnowledgeDraft?: (question: string, answer: string) => void
  supervisor?: boolean
  renderDeskTools?: (session: Session, insert: (text: string) => boolean, latestQuestion?: string, busy?: boolean) => JSX.Element
  visible?: boolean
  onDenied?: () => void
  renderInlineRating?: () => JSX.Element
  renderDepositPrompt?: () => JSX.Element | null
  deskStatus?: JSX.Element
  deskSnoozedUntil?: number
  initialDraft?: string
  onDraft?: (text: string, sent?: string) => void
}) {
  const t = labels(locale)
  const w = widgetLabels(locale)
  const tools = attachmentLabels(locale)
  const [closing, setClosing] = useState(false)
  const desk = deskLabels(locale)
  const [resolutionChoice, setResolutionChoice] = useState<number | string>(0)
  const resolution = typeof resolutionChoice === 'number' ? desk.options[resolutionChoice] : resolutionChoice
  const [attachmentsOpen, setAttachmentsOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [file, setFile] = useState<File>()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const imagePicker = useRef<HTMLInputElement>(null)
  const filePicker = useRef<HTMLInputElement>(null)
  const [session, setSession] = useState(initial)
  const [messages, setMessages] = useState<Message[]>([])
  const [denied, setDenied] = useState(false)
  const [seen, setSeen] = useState(0)
  const [draft, setText] = useState(initialDraft || '')
  function setDraft(text: string, sent?: string) {
    setText(text)
    onDraft?.(text, sent)
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | { voice: VoiceError } | { file: 'limit' | 'empty' }>('')
  const errorText = !error
    ? ''
    : typeof error === 'string'
    ? errorLabel(error, locale)
    : 'voice' in error
    ? voiceLabels(locale)[error.voice]
    : tools[error.file]
  const [refresh, setRefresh] = useState(0)
  const pending = useRef<{ body: string; id: string; file?: File }>()
  const cursor = useRef(0)
  const end = useRef<HTMLDivElement>(null)
  const notify = useRef(onChange)
  notify.current = onChange
  const deniedCallback = useRef(onDenied)
  deniedCallback.current = onDenied
  const shown = useRef(visible)
  shown.current = visible
  const prefix = 'sessions/' + initial.id
  const isDesk = scope === 'desk',
    ownDesk = !!deskId && session.agent === deskId
  const manager = !!deskId && (ownDesk || supervisor)
  const [customerSnooze, setCustomerSnooze] = useState(0)
  const paused = Number(isDesk ? deskSnoozedUntil : customerSnooze) > Date.now()
  const writable = session.state !== 'CLOSED' && (!isDesk || (session.state === 'HUMAN' && ownDesk && !paused))
  const pausePolling = !visible || busy
  useEffect(() => {
    if (pausePolling) return
    let cancelled = false,
      running = false,
      timer: ReturnType<typeof setTimeout>
    let failures = 0
    async function sync() {
      if (cancelled || running) return
      clearTimeout(timer)
      if (document.visibilityState === 'hidden') return
      running = true
      try {
        let data: Thread
        do {
          data = await api<Thread>(scope, prefix + '?after=' + cursor.current)
          if (cancelled) return
          setDenied(false)
          if (data.messages.length) {
            cursor.current = data.messages[data.messages.length - 1].seq
            const batch = data.messages
            setMessages((old) => old.concat(batch))
          }
          setSession(data.session)
          setSeen(Number(data.otherReadSeq))
          if (!isDesk) setCustomerSnooze(Number(data.snoozedUntil || 0))
          notify.current(data.session, data.agentName, data.team, Number(data.snoozedUntil || 0))
        } while (data.messages.length === 100)
        if (
          (!isDesk || (deskId && data.session.agent === deskId)) &&
          shown.current &&
          document.visibilityState === 'visible' &&
          Number(data.readSeq) < cursor.current
        )
          await api(scope, prefix + '/read', 'PUT', { seq: cursor.current })
        failures = 0
      } catch (e) {
        if (cancelled) return
        failures = Math.min(failures + 1, 4)
        if (accessDenied(e)) {
          deniedCallback.current?.()
          setDenied(true)
          setMessages([])
          setDraft('')
          setFile(undefined)
          pending.current = undefined
          cursor.current = 0
        }
        setError(String((e as Error).message))
      } finally {
        running = false
        if (!cancelled && document.visibilityState === 'visible') timer = setTimeout(sync, 2500 * 2 ** failures + Math.random() * 300)
      }
    }
    sync()
    window.addEventListener('im.updated', sync)
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelled = true
      clearTimeout(timer)
      window.removeEventListener('im.updated', sync)
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [prefix, scope, refresh, pausePolling, deskId, isDesk, deskSnoozedUntil])
  useEffect(() => {
    if (visible) end.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length, visible, deskNotes?.length])
  async function perform(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } finally {
      setBusy(false)
      setRefresh((n) => n + 1)
    }
  }
  function run(fn: () => Promise<void>) {
    return perform(fn).catch((e: Error) => setError(e.message))
  }
  function selectFile(selected?: File) {
    if (!selected) return
    if (!selected.size || selected.size > attachmentLimit) {
      setError({ file: selected.size ? 'limit' : 'empty' })
      return
    }
    setError('')
    setFile(selected)
    setAttachmentsOpen(false)
  }
  function insertText(text: string) {
    const input = textarea.current
    if (!input || busy || privateEditor) return false
    const start = input.selectionStart
    const value = draft.slice(0, start) + text + draft.slice(input.selectionEnd)
    if (value.length > 4000) return false
    setDraft(value)
    requestAnimationFrame(() => {
      input.focus()
      input.setSelectionRange(start + text.length, start + text.length)
    })
    return true
  }
  useEffect(() => {
    if (!deskInsertRef || !writable || denied) return
    deskInsertRef.current = insertText
    return () => {
      deskInsertRef.current = undefined
    }
  })
  function send(body = draft, attachment = file) {
    if (!writable || privateEditor || recording || (!body.trim() && !attachment)) return
    void run(async () => {
      if (!pending.current || pending.current.body !== body || pending.current.file !== attachment)
        pending.current = { id: requestId(), body, file: attachment }
      const language = !isDesk && session.kind === 'SUPPORT' ? locale : undefined
      if (attachment) {
        const data = new FormData()
        data.append('clientId', pending.current.id)
        data.append('body', body)
        if (language) data.append('language', language)
        data.append('file', attachment)
        await api(scope, prefix + '/attachments', 'POST', data)
      } else await api(scope, prefix + '/messages', 'POST', { clientId: pending.current.id, body, ...(language ? { language } : {}) })
      setFile(undefined)
      setAttachmentsOpen(false)
      pending.current = undefined
      setDraft('', body)
    })
  }
  async function change(name: string, target?: string, team?: string) {
    const s = await api<Session>(scope, prefix + '/actions', 'POST', {
      action: name,
      version: session.version,
      target,
      ...(team ? { team } : {})
    })
    setClosing(false)
    setResolutionChoice(0)
    setSession(s)
    if (onDeskAction) onDeskAction(s)
    else notify.current(s)
  }
  function action(name: string) {
    void run(() => change(name))
  }
  const emojiButton = (
    <EmojiButton
      locale={locale}
      identity={identity && `${scope}:${session.brand}:${identity}`}
      getInput={() => textarea.current}
      onChange={setDraft}
      visible={visible && !privateEditor}
      disabled={busy || recording}
      onOpen={() => setAttachmentsOpen(false)}
    />
  )
  const attachmentButton = (
    <ToolButton
      name="attachment"
      label={tools.file}
      open={attachmentsOpen}
      disabled={busy || recording}
      onClick={() => setAttachmentsOpen(!attachmentsOpen)}
    />
  )
  if (denied)
    return (
      <div role="alert" className="im-error">
        {errorText}{' '}
        <button type="button" onClick={() => setRefresh((n) => n + 1)}>
          {t.retry}
        </button>
      </div>
    )
  const exchange = isDesk && session.state === 'CLOSED' ? messages.filter((m) => m.kind !== 'SYSTEM') : []
  const replyIndex = exchange.reduce(
    (last, m, i) =>
      m.kind === 'AGENT' &&
      m.body &&
      !m.attachment?.mediaType &&
      exchange[i - 1]?.kind === 'USER' &&
      exchange[i - 1]?.body &&
      !exchange[i - 1]?.attachment?.mediaType
        ? i
        : last,
    -1
  )
  const lastHandoff = messages
    .filter(
      (m) =>
        m.kind === 'SYSTEM' &&
        ['ATTACHMENT_REVIEW', 'USER_REQUEST', 'NO_KNOWLEDGE', 'AI_UNAVAILABLE', 'AI_BUSY', 'AI_DISABLED'].includes(m.body)
    )
    .slice(-1)[0]
  const recap = lastHandoff
    ? messages.filter((m) => Number(m.seq) < Number(lastHandoff.seq) && (m.kind === 'USER' || m.kind === 'AI')).slice(-3)
    : []

  const startTimeMs = messages.length ? Number(messages[0].createdAt) : Number(session.updatedAt) || Date.now()
  const formatTime = (ms: number) => new Date(ms).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })
  const showWelcome = !isDesk && session.kind === 'SUPPORT'

  const timeline =
    isDesk && deskNotes?.length ? [...messages, ...deskNotes].sort((a, b) => Number(a.createdAt) - Number(b.createdAt)) : messages
  const latestCustomer = renderDepositPrompt && [...messages].reverse().find((m) => m.kind === 'USER' || m.kind === 'DEPOSIT')
  const canClaim = !!deskId && !paused && waitingForAgent(session)
  const canTakeover =
    supervisor && !ownDesk && !paused && (session.state === 'HUMAN' || (session.state === 'AI' && Number(session.seq) > 0))
  const canManage =
    isDesk &&
    manager &&
    (session.state === 'HUMAN' || (supervisor && (waitingForAgent(session) || (session.state === 'AI' && Number(session.seq) > 0))))

  return (
    <section className="im-thread" lang={locale}>
      {isDesk && deskId ? (
        <header className="im-bar">
          <strong>{statusLabel(session.state, t)}</strong>
          {session.agent && session.state === 'HUMAN' && <small>{deskAgentName || session.agent.slice(2)}</small>}
          {(canClaim || canTakeover) && (
            <DeskAssignment
              key={session.version + ':' + deskPresence}
              kind={canClaim ? 'claim' : 'takeover'}
              presence={deskPresence}
              locale={locale}
              busy={busy}
              submit={(name) => perform(() => change(name))}
              refresh={refreshDeskPresence}
              onConflict={onDeskConflict}
            />
          )}
          {session.state === 'CLOSED' && (supervisor || ownDesk) && (
            <button type="button" disabled={busy} onClick={() => action('reopen')}>
              {desk.reopen}
            </button>
          )}
          {supervisor && onKnowledgeDraft && replyIndex > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onKnowledgeDraft(exchange[replyIndex - 1].body, exchange[replyIndex].body)}
            >
              {desk.draft}
            </button>
          )}
        </header>
      ) : null}
      {canManage && (
        <div className="im-tools">
          {renderTransfer?.(
            session,
            busy,
            (target) => perform(() => (target.agent ? change('transfer', target.agent, target.team) : change('queue', target.team))),
            action
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setResolutionChoice(0)
              setClosing(!closing)
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 12l5 5L20 6" />
            </svg>
            {desk.resolve}
          </button>
        </div>
      )}
      {closing && canManage && (
        <form
          className="im-tools"
          onSubmit={(e) => {
            e.preventDefault()
            void run(() => change('close', resolution.trim()))
          }}
        >
          <select
            aria-label={desk.resolution}
            disabled={busy}
            value={typeof resolutionChoice === 'number' ? resolutionChoice : ''}
            onChange={(e) => setResolutionChoice(e.target.value ? Number(e.target.value) : '')}
          >
            {desk.options.map((reason, index) => (
              <option key={index} value={index}>
                {reason}
              </option>
            ))}
            <option value="">{desk.other}</option>
          </select>
          {typeof resolutionChoice === 'string' && (
            <input
              required
              disabled={busy}
              style={{ flex: 1, minWidth: 0 }}
              maxLength={128}
              placeholder={desk.internal}
              value={resolution}
              onChange={(e) => setResolutionChoice(e.target.value)}
            />
          )}
          <button type="button" onClick={() => setClosing(false)}>
            {voiceLabels(locale).cancel}
          </button>
          <button type="submit" disabled={busy || !resolution.trim()}>
            {desk.confirm}
          </button>
        </form>
      )}
      {isDesk && recap.length > 0 && (
        <details className="im-recap">
          <summary>{desk.recap}</summary>
          {recap.map((m) => (
            <p key={m.seq}>
              <strong>{m.kind === 'AI' ? t.AI : desk.user}</strong> · {(m.body || m.attachment?.name || '').slice(0, 180)}
            </p>
          ))}
        </details>
      )}
      <div className="im-log" role="log" aria-live="polite">
        {!isDesk && (
          <div className="im-chat-divider">
            <span>
              {w.startedAt} {formatTime(startTimeMs)}
            </span>
          </div>
        )}
        {showWelcome && (
          <div className="im-msg-row">
            <BotAvatar />
            <article>
              <div>{w.welcome}</div>
              <small>{formatTime(startTimeMs)}</small>
            </article>
          </div>
        )}
        {isDesk && !messages.length && <p>{t.empty}</p>}
        {timeline.map((m) => {
          if (!('seq' in m))
            return (
              <aside className="im-internal" key={'note-' + m.id}>
                <small>
                  <ComposerIcon name="note" size={14} /> {desk.note} · {m.author.slice(2)} · {formatTime(Number(m.createdAt))}
                </small>
                <div>{m.body}</div>
              </aside>
            )
          if (m.kind === 'SYSTEM') {
            return (
              <p className="im-event" key={m.seq}>
                {eventLabel(m.body, t, isDesk ? locale : undefined)}
              </p>
            )
          }
          const mine = isDesk
            ? m.kind === 'AGENT' && m.author === identity
            : session.kind === 'SUPPORT'
            ? m.kind === 'USER' || m.kind === 'DEPOSIT'
            : m.author === identity
          const sender = mine
            ? (isDesk && (m.authorName || (session.agent === m.author && deskAgentName))) || t.me
            : m.kind === 'AI'
            ? t.AI
            : m.kind === 'AGENT'
            ? isDesk
              ? m.authorName || (session.agent === m.author && deskAgentName) || t.HUMAN
              : publicAgentName(m.authorName) || customerSupportName || t.title
            : deskCustomerName || (m.author.startsWith('g:') ? t.guest : m.author.slice(2))
          const avatar = mine ? 0 : 1 + (m.author.charCodeAt(m.author.length - 1) % 3 || 0)
          const msgTime = formatTime(Number(m.createdAt))
          const bodyNode = (
            <article data-kind={m.kind} className={mine ? 'im-mine' : ''} key={m.seq}>
              <small>
                {sender} · {msgTime}
                {!isDesk && mine && (seen >= Number(m.seq) ? ' ✓✓' : ' ✓')}
              </small>
              <div className={m.kind === 'DEPOSIT' ? 'im-order-body' : undefined}>
                {m.kind === 'DEPOSIT' ? (
                  <SharedOrder scope={scope} path={prefix + '/deposits/' + m.seq} body={m.body} locale={locale} />
                ) : (
                  m.body
                )}
                {/* Blade can serialize a missing attachment as an empty object. */}
                {typeof m.attachment?.mediaType === 'string' && m.attachment.mediaType.length > 0 && (
                  <AttachmentView
                    received={!mine}
                    scope={scope}
                    locale={locale}
                    path={prefix + '/attachments/' + m.seq}
                    file={m.attachment}
                  />
                )}
              </div>
              {isDesk && writable && !privateEditor && !mine && m.body && m.kind === 'USER' && (
                <button type="button" className="im-quote" disabled={busy} onClick={() => insertText('「' + m.body.slice(0, 180) + '」\n')}>
                  {desk.quote}
                </button>
              )}
              {isDesk && mine && <small>{seen >= Number(m.seq) ? t.read : t.saved}</small>}
            </article>
          )
          if (!isDesk) {
            return (
              <div className={'im-msg-row' + (mine ? ' im-mine-row' : '')} key={m.seq}>
                {m.kind === 'AI' ? <BotAvatar /> : <span className={'im-portrait im-portrait-' + avatar} aria-hidden="true" />}
                {bodyNode}
              </div>
            )
          }
          return bodyNode
        })}
        {!messages.length && !file && session.state === 'AI' && questions.length > 0 && (
          <div className="im-quick-questions">
            {questions.map((q) => (
              <button type="button" disabled={busy} key={q} onClick={() => send(q)}>
                {q}
              </button>
            ))}
          </div>
        )}
        {scope === 'user' &&
          identity.startsWith('u:') &&
          session.kind === 'SUPPORT' &&
          writable &&
          visible &&
          latestCustomer?.kind === 'USER' &&
          /deposit|入金|充值|儲值|USDT|nạp tiền|setoran|ฝากเงิน/i.test(latestCustomer.body) &&
          renderDepositPrompt?.()}
        <div ref={end} />
      </div>
      {errorText && (
        <div role="alert" className="im-error">
          {errorText}{' '}
          <button
            type="button"
            onClick={() => {
              setError('')
              setRefresh((n) => n + 1)
            }}
          >
            {t.retry}
          </button>
        </div>
      )}
      {isDesk && deskStatus}
      {!isDesk && paused && session.state !== 'CLOSED' && <div className="im-event">{supportLabels(locale).resume}</div>}
      {isDesk &&
        writable &&
        renderDeskTools?.(session, insertText, [...messages].reverse().find((m) => m.kind === 'USER' && m.body)?.body, busy || recording)}
      {writable && (
        <form
          hidden={privateEditor}
          className="im-compose"
          onSubmit={(e) => {
            e.preventDefault()
            if (!privateEditor) send()
          }}
        >
          <div className="im-attach-tools" hidden={!attachmentsOpen}>
            {scope === 'user' && identity.startsWith('u:') && session.kind === 'SUPPORT' && (
              <ShareDeposit
                prefix={prefix}
                locale={locale}
                onSent={() => {
                  setAttachmentsOpen(false)
                  setRefresh((n) => n + 1)
                }}
              />
            )}
            <input
              hidden
              type="file"
              accept="image/*"
              ref={imagePicker}
              onChange={(e) => {
                selectFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <input
              hidden
              type="file"
              ref={filePicker}
              onChange={(e) => {
                selectFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <button type="button" disabled={busy || recording} onClick={() => imagePicker.current?.click()}>
              {tools.image}
            </button>
            <button type="button" disabled={busy || recording} onClick={() => filePicker.current?.click()}>
              {tools.file}
            </button>
            {visible && (
              <VoiceRecorder
                locale={locale}
                busy={busy}
                onActive={setRecording}
                onError={(voice) => setError(voice ? { voice } : '')}
                onFile={selectFile}
              />
            )}
            <small>{tools.limit}</small>
          </div>
          {file && (
            <div className="im-selected">
              {file.type.startsWith('audio/') && <VoicePreview file={file} />}
              <span>
                {file.name} · {Math.ceil(file.size / 1024)} KB
              </span>
              <button type="button" disabled={busy} onClick={() => setFile(undefined)}>
                {tools.remove}
              </button>
            </div>
          )}
          <div className="im-input-row">
            {!isDesk && attachmentButton}
            <textarea
              ref={textarea}
              rows={2}
              value={draft}
              disabled={busy}
              maxLength={4000}
              aria-label={t.input}
              placeholder={isDesk ? desk.input : t.input}
              onKeyDown={(e) => {
                if (onQuickReply && e.key === '/' && !draft && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  onQuickReply()
                  return
                }
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  send()
                }
              }}
              onChange={(e) => setDraft(e.target.value)}
            />
            {!isDesk && emojiButton}
            {isDesk && (
              <div className="im-desk-actions">
                {emojiButton}
                {attachmentButton}
                {onQuickReply && <ToolButton name="quick" label={desk.quick} disabled={busy || recording} onClick={onQuickReply} />}
                {onMention && <ToolButton name="mention" label={desk.mention} disabled={busy || recording} onClick={onMention} />}
                <small>{desk.enter}</small>
              </div>
            )}
            <button type="submit" aria-label={t.send} className="im-send-btn" disabled={busy || recording || (!draft.trim() && !file)}>
              {isDesk ? (
                <>
                  {t.send}
                  <ComposerIcon name="send" size={15} />
                </>
              ) : (
                <ComposerIcon name="up" />
              )}
            </button>
          </div>
        </form>
      )}
      {!isDesk && session.kind === 'SUPPORT' && session.state === 'CLOSED' && renderInlineRating?.()}
      {session.kind === 'DIRECT' && (
        <div className="im-tools">
          {[true, false].map((blocked) => (
            <button
              type="button"
              key={String(blocked)}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api('user', prefix + '/block', 'POST', { blocked })
                })
              }
            >
              {blocked ? t.block : t.unblock}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
