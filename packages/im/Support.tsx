import React, { useEffect, useRef, useState } from '@/im/runtime'
import { api, guestKey, visitor, visitHints, type Session } from './client'
import { centerLabels, labels, statusLabel, widgetLabels } from './copy'
import { ThreadPane } from './Thread'
import { Survey } from './Survey'
import { ShareDeposit } from './Deposit'
import { errorLabel, supportLabels } from './language'
import { publicAgentName } from './publicAgentName'
import { DisplaySettings, type DisplayOptions } from './DisplaySettings'

type View = 'home' | 'history' | 'help' | 'article' | 'chat' | 'confirm-end'
type Self = { id: string; online: boolean; unread?: number; recent?: Session; preview?: string }
type Policy = { title: string; greeting: string; hours: string; csat: boolean }
type Article = { id: string; question: string; answer: string }
type Props = {
  locale: string
  scope: 'user' | 'guest'
  onClose: () => void
  visible?: boolean
  brand: string
  onSession?: (s: Session) => void
  display?: DisplayOptions
}

const iconPaths = {
  home: 'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',
  history: 'M4 4h16v13H9l-5 4z M8 9h8 M8 13h5',
  help: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12 M18 6 6 18',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6'
}
function Icon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={iconPaths[name]} />
    </svg>
  )
}

export function SupportBanner({
  brand,
  locale,
  policy,
  online,
  display,
  onClose
}: {
  brand: string
  locale: string
  policy?: Partial<Policy>
  online?: boolean
  display?: DisplayOptions
  onClose: () => void
}) {
  const t = labels(locale)
  const w = widgetLabels(locale)
  const ui = supportLabels(locale)
  return (
    <div className="im-hero">
      <div>
        <span className="im-hero-logo" aria-hidden="true">
          {!/^lex(?: markets)?$/i.test(brand.trim()) && <img src="/platform/img/logo-small.png" alt="" />}
        </span>
        <strong>{ui.title.replace('{brand}', () => policy?.title || brand)}</strong>
        <span className="im-portrait im-portrait-1" aria-hidden="true" />
        <span className="im-portrait im-portrait-2" aria-hidden="true" />
        {display && <DisplaySettings locale={locale} options={display} />}
        <button type="button" className="im-icon-btn" aria-label={t.close} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <h2>{policy?.greeting || w.greeting}</h2>
      <div className="im-hours">
        <span className={'im-online' + (online ? ' available' : '')} />
        {online === undefined ? '…' : online ? ui.online : ui.leave}
        {policy?.hours && ' · ' + ui.hours + ' ' + policy.hours}
      </div>
    </div>
  )
}

export function Support({ locale, scope, brand, onClose, onSession, display, visible = true }: Props) {
  const t = labels(locale)
  const w = widgetLabels(locale)
  const c = centerLabels(locale)
  const [active, setActive] = useState<Session>()
  const [agentName, setAgentName] = useState('')
  useEffect(() => {
    if (active) onSession?.(active)
  }, [active, onSession])
  const [policy, setPolicy] = useState<Policy>()
  const [self, setSelf] = useState<Self>()
  const [identity, setIdentity] = useState('')
  const [history, setHistory] = useState<Session[]>([])
  const [view, setView] = useState<View>('home')
  const [more, setMore] = useState(false)
  const [help, setHelp] = useState<{ locale: string; articles: Article[] }>()
  const articles = help?.locale === locale ? help.articles : []
  const [article, setArticle] = useState<Article>()
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [helpError, setHelpError] = useState('')
  const [code, setCode] = useState('')
  const [invite, setInvite] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [snoozedUntil, setSnoozedUntil] = useState(0)
  const drafts = useRef(new Map<string, string>())
  const browsing = view === 'home' || view === 'history' || view === 'help'
  const current =
    self?.recent?.id && self.recent.state !== 'CLOSED' ? self.recent : history.find((s) => s.kind === 'SUPPORT' && s.state !== 'CLOSED')
  const recent = self?.recent?.id ? self.recent : current || history.find((s) => s.kind === 'SUPPORT')
  const ui = supportLabels(locale)
  const supportName = ui.title.replace('{brand}', () => policy?.title || brand)
  const [next, setNext] = useState(false)

  useEffect(() => {
    if (!visible || !browsing) return
    let live = true
    const load = async () => {
      if (scope === 'guest') await visitor()
      let me: Self
      try {
        me = await api(scope, 'me')
      } catch (e) {
        if (scope !== 'guest' || (e as Error).message !== 'GUEST_EXPIRED') throw e
        sessionStorage.removeItem(guestKey)
        await visitor()
        me = await api(scope, 'me')
      }
      if (!live) return
      setSelf(me)
      setIdentity(me.id)
      const rows = await api<Session[]>(scope, 'sessions')
      if (!live) return
      setHistory(rows)
      setMore(rows.length === 50)
    }
    const refresh = () =>
      load().catch((e) => {
        if (live) setError(e.message)
      })
    refresh()
    const update = () => {
      if (document.visibilityState === 'visible')
        api<Self>(scope, 'me')
          .then((me) => {
            if (!live) return
            setSelf(me)
          })
          .catch((e: Error) => {
            if (live && e.message === 'GUEST_EXPIRED') setAttempt((n) => n + 1)
          })
    }
    window.addEventListener('im.updated', update)
    const timer = setInterval(update, 30000)
    return () => {
      live = false
      clearInterval(timer)
      window.removeEventListener('im.updated', update)
    }
  }, [scope, attempt, visible, browsing])

  useEffect(() => {
    setArticle(undefined)
    setQuery('')
    setView((currentView) => (currentView === 'article' ? 'help' : currentView))
  }, [locale])

  useEffect(() => {
    if (!visible || !identity) return
    setHelpError('')
    let live = true
    Promise.all([
      api<Policy>(scope, 'policy').then((item) => {
        if (live) setPolicy(item)
      }),
      api<Article[]>(scope, 'articles?language=' + encodeURIComponent(locale)).then((items) => {
        if (live) setHelp({ locale, articles: items })
      })
    ]).catch((e) => {
      if (live) setHelpError(e.message)
    })
    return () => {
      live = false
    }
  }, [scope, identity, locale, attempt, visible])

  async function run(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      if (view === 'confirm-end') {
        setNext(false)
        setView('chat')
      }
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  function select(s: Session) {
    setSnoozedUntil(0)
    setAgentName('')
    setActive(s)
    setView('chat')
    setError('')
  }
  function openSession() {
    return api<Session>(scope, 'sessions', 'POST', { language: locale, device: visitHints() })
  }
  function start(human = false, fresh = false) {
    if (fresh && current && Number(current.seq) > 0) {
      setNext(true)
      setActive(current)
      setView('confirm-end')
      return
    }
    void run(async () => {
      if (scope === 'guest') await visitor()
      const s = human && view === 'chat' && active ? active : await openSession()
      setIdentity(s.customer)
      if (view !== 'chat' || s.id !== active?.id) select(s)
      if (human && s.state === 'AI') {
        select(await api<Session>(scope, 'sessions/' + s.id + '/actions', 'POST', { action: 'handoff', version: s.version }))
      }
    })
  }
  function loadMore() {
    void run(async () => {
      const last = history[history.length - 1]
      const rows = await api<Session[]>(scope, 'sessions?before=' + last.updatedAt + '&cursor=' + last.id)
      setHistory([...history, ...rows.filter((s) => !history.some((prev) => prev.id === s.id))])
      setMore(rows.length === 50)
    })
  }
  function finish() {
    if (!active) return
    void run(async () => {
      const closed = await api<Session>(scope, 'sessions/' + active.id + '/actions', 'POST', { action: 'close', version: active.version })
      drafts.current.delete(active.id)
      setActive(closed)
      if (next) {
        setNext(false)
        select(await openSession())
      } else setView('chat')
    })
  }
  function back() {
    setNext(false)
    setError('')
    if (view === 'article') setView('help')
    else if (view === 'confirm-end') setView('chat')
    else setView('home')
  }
  const articlesShown =
    view === 'home'
      ? articles.slice(0, 4)
      : articles.filter((a) => (a.question + ' ' + a.answer).toLowerCase().includes(query.trim().toLowerCase()))
  const titles = {
    history: t.history,
    help: c.help,
    article: c.help,
    chat: active?.kind === 'DIRECT' ? t.DIRECT : t.title,
    'confirm-end': w.endChatTitle,

    home: t.title
  }
  const actions = (
    <div className="im-center-actions">
      <button type="button" className="im-btn-primary" disabled={busy} onClick={() => start(false, view === 'home')}>
        <Icon name="history" />
        {view === 'home' ? w.entry : current ? w.continueChat : t.new}
      </button>
      {view !== 'home' && (!current || current.state === 'AI') && (
        <button type="button" className="im-btn-secondary" disabled={busy} onClick={() => start(true)}>
          {t.human}
        </button>
      )}
    </div>
  )
  return (
    <section className="im-shell" lang={locale} aria-label={t.title} aria-busy={busy}>
      {view !== 'home' && (
        <header className="im-title">
          <button type="button" className="im-icon-btn" aria-label={t.back} disabled={busy} onClick={back}>
            <Icon name="back" />
          </button>
          <div className="im-header-status">
            <h2>
              {view === 'chat' && active?.state === 'HUMAN'
                ? agentName || supportName
                : view === 'chat' && active?.state === 'AI'
                ? (policy?.title || brand) + ' ' + t.AI
                : titles[view]}
            </h2>
            {view === 'chat' && active && <small>{snoozedUntil > Date.now() ? ui.followUp : statusLabel(active.state, t)}</small>}
          </div>
          {view === 'chat' && active?.state === 'AI' && (
            <button className="im-handoff" type="button" disabled={busy} onClick={() => start(true)}>
              {t.human}
            </button>
          )}
          {view === 'chat' && active?.kind === 'SUPPORT' && active.state !== 'CLOSED' && (
            <button type="button" className="im-pill-btn" disabled={busy} onClick={() => setView('confirm-end')}>
              {t.end}
            </button>
          )}
          {display && <DisplaySettings locale={locale} options={display} />}
          <button type="button" className="im-icon-btn" aria-label={t.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
      )}
      {(error || helpError) && (
        <div role="alert" className="im-error">
          {errorLabel(error || helpError, locale)}{' '}
          <button
            type="button"
            onClick={() => {
              setError('')
              if (view === 'chat' && error) setView('home')
              setAttempt((n) => n + 1)
            }}
          >
            {t.retry}
          </button>
        </div>
      )}
      {(view === 'home' || view === 'help') && (
        <div className="im-center">
          {view === 'home' && (
            <SupportBanner brand={brand} locale={locale} policy={policy} online={self?.online} display={display} onClose={onClose} />
          )}
          <div className="im-center-inner">
            {view === 'home' ? (
              <>
                {recent && (
                  <button type="button" className="im-recent" onClick={() => (recent.state === 'CLOSED' ? select(recent) : start())}>
                    <span className="im-portrait im-portrait-0" aria-hidden="true" />
                    <span>
                      {recent.state === 'CLOSED' ? c.recent : w.resume}
                      <small>{self?.preview || statusLabel(recent.state, t)}</small>
                    </span>
                    {Number(self?.unread) > 0 && <b className="im-unread">{self?.unread}</b>}
                    <Icon name="next" />
                  </button>
                )}
                {actions}
                <h3>{c.questions}</h3>
              </>
            ) : (
              <label className="im-search">
                <Icon name="search" />
                <input
                  type="search"
                  aria-label={c.search}
                  placeholder={c.search}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            )}
            <div className="im-articles">
              {articlesShown.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setArticle(a)
                    setView('article')
                  }}
                >
                  {a.question}
                  <Icon name="next" />
                </button>
              ))}
              {!articlesShown.length && <small>{help?.locale !== locale && !error && !helpError ? '…' : c.empty}</small>}
            </div>
            {view === 'home' ? (
              <button type="button" className="im-search-link" onClick={() => setView('help')}>
                <Icon name="search" />
                {c.search}
              </button>
            ) : (
              actions
            )}
          </div>
        </div>
      )}
      {view === 'article' && help?.locale === locale && article && (
        <div className="im-center im-center-inner">
          <h2>{article.question}</h2>
          <p>{article.answer}</p>
          <h3>{c.contact}</h3>
          {actions}
        </div>
      )}
      {view === 'confirm-end' && (
        <div className="im-panel-center">
          <h3>{next ? w.entry : w.endChatPrompt}</h3>
          <p className="im-panel-desc">{next ? ui.newNotice : w.endChatDesc}</p>
          <div className="im-panel-actions">
            <button type="button" className="im-btn-secondary" disabled={busy} onClick={back}>
              {w.continueChat}
            </button>
            <button type="button" className="im-btn-primary" disabled={busy} onClick={finish}>
              {next ? ui.endAndStart : w.endChatTitle}
            </button>
          </div>
        </div>
      )}

      {view === 'history' && (
        <div className="im-history">
          <button type="button" className="im-btn-primary im-history-new" disabled={busy} onClick={() => start(false, true)}>
            {w.entry}
          </button>
          {history.map((s) => (
            <button
              type="button"
              className="im-row"
              key={s.id}
              onClick={() => {
                select(s)
              }}
            >
              <span className={'im-portrait im-portrait-' + (s.kind === 'DIRECT' ? 3 : 0)} aria-hidden="true" />
              <span className="im-history-title">
                <strong>
                  {s.kind === 'DIRECT'
                    ? t.DIRECT + ' · ' + (s.customer === identity ? s.peer : s.customer)?.slice(2)
                    : s.subject || t.title}
                </strong>
                <small>{s.preview || statusLabel(s.state, t)}</small>
              </span>
              <span className="im-history-meta">
                <small>{new Date(Number(s.updatedAt)).toLocaleDateString(locale)}</small>
                {Number(s.unread) > 0 ? <b className="im-unread">{s.unread}</b> : <small>{statusLabel(s.state, t)}</small>}
              </span>
            </button>
          ))}
          {more && (
            <button type="button" className="im-btn-secondary" onClick={() => loadMore()}>
              {t.more}
            </button>
          )}
          {scope === 'user' && (
            <fieldset>
              <legend>{t.contacts}</legend>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(async () => setInvite(await api<string>('user', 'invites', 'POST')))}
              >
                {t.invite}
              </button>
              {invite && <input aria-label={t.code} readOnly value={invite} onFocus={(e) => e.target.select()} />}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void run(async () => {
                    setActive(await api<Session>('user', 'contacts', 'POST', { code: code.trim(), language: locale }))
                    setCode('')
                    setView('chat')
                  })
                }}
              >
                <input aria-label={t.code} placeholder={t.code} value={code} onChange={(e) => setCode(e.target.value)} />
                <button type="submit" disabled={busy || !code.trim()}>
                  {t.accept}
                </button>
              </form>
              {sessionStorage.getItem(guestKey) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api('user', 'claim-guest', 'POST')
                      sessionStorage.removeItem(guestKey)
                      setAttempt((n) => n + 1)
                    })
                  }
                >
                  {t.link}
                </button>
              )}
            </fieldset>
          )}
        </div>
      )}

      {view === 'chat' && active && (
        <ThreadPane
          key={active.id}
          initial={active}
          scope={scope}
          locale={locale}
          identity={identity}
          customerSupportName={supportName}
          visible={visible}
          questions={articles.slice(0, 4).map((a) => a.question)}
          initialDraft={drafts.current.get(active.id)}
          onDraft={(text, sent) => {
            if (sent !== undefined && drafts.current.get(active.id) !== sent) return
            if (text) drafts.current.set(active.id, text)
            else drafts.current.delete(active.id)
          }}
          onChange={(updated, name, _team, until) => {
            setSnoozedUntil(Number(until || 0))
            setAgentName(publicAgentName(name))
            setActive((previous) => (previous?.id === updated.id && previous.version <= updated.version ? updated : previous))
          }}
          renderDepositPrompt={() => (
            <ShareDeposit
              prompt
              prefix={'sessions/' + active.id}
              locale={locale}
              onSent={() => window.dispatchEvent(new Event('im.updated'))}
            />
          )}
          renderInlineRating={() => (
            <div className="im-survey">
              {policy?.csat !== false ? (
                <Survey
                  key={active.id + '-' + active.version}
                  locale={locale}
                  scope={scope}
                  sessionId={active.id}
                  version={active.version}
                />
              ) : (
                <p>{w.endedNotice}</p>
              )}
              <button className="im-btn-secondary" disabled={busy} type="button" onClick={() => start()}>
                {w.entry}
              </button>
            </div>
          )}
        />
      )}
      {browsing && (
        <nav className="im-bottom" aria-label={t.title}>
          {(['home', 'history', 'help'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              disabled={busy}
              aria-current={view === tab ? 'page' : undefined}
              onClick={() => {
                setView(tab)
                setQuery('')
              }}
            >
              <Icon name={tab} />
              {tab === 'home' ? c.home : tab === 'history' ? c.messages : c.help}
            </button>
          ))}
        </nav>
      )}
    </section>
  )
}
