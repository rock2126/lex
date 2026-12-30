import React, { useEffect, useRef, useState } from '@/im/runtime'
import { errorLabel, supportLabels } from './language'
import { voiceLabels } from './copy'
import { api, requestId, type Scope } from './client'

type Order = { id: string; orderNo: string; amount: string; currency: string; status: string; createdAt: number }

function Card({ order, locale, expanded = false }: { order: Order; locale: string; expanded?: boolean }) {
  const ui = supportLabels(locale)
  const status: Record<string, string> = { '1': ui.pending, '2': ui.paid, '3': ui.failed }
  return (
    <span className="im-deposit">
      <span className="im-currency" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 18V7l12-4v4H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16V7h-4M20 12h-5v4h5" />
        </svg>
      </span>
      <span>
        <strong>
          {order.amount} {order.currency}
        </strong>
        <small>
          {ui.deposit} · {order.orderNo}
        </small>
        {expanded && Number(order.createdAt) > 0 && <small>{new Date(Number(order.createdAt)).toLocaleString(locale)}</small>}
      </span>
      <span data-status={order.status}>{status[order.status] || '—'}</span>
    </span>
  )
}

export function SharedOrder({ scope, path, body, locale }: { scope: Scope; path: string; body: string; locale: string }) {
  const ui = supportLabels(locale)
  const [order, setOrder] = useState<Order>()
  const [error, setError] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [attempt, retry] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let live = true
    const load = () =>
      api<Order>(scope, path)
        .then((row) => {
          if (live) {
            setOrder(row)
            setError(false)
          }
        })
        .catch(() => {
          if (live) {
            setOrder(undefined)
            setError(true)
          }
        })
    if (!button.current || !('IntersectionObserver' in window) || attempt) {
      void load()
      return () => {
        live = false
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect()
        void load()
      }
    })
    observer.observe(button.current)
    return () => {
      live = false
      observer.disconnect()
    }
  }, [scope, path, attempt])
  return (
    <button
      type="button"
      ref={button}
      className="im-share"
      aria-expanded={expanded}
      onClick={() => {
        if (!expanded || error) retry((n) => n + 1)
        setExpanded(!expanded)
      }}
    >
      {order ? (
        <Card order={order} locale={locale} expanded={expanded} />
      ) : (
        <span>
          {ui.order} {body} ›
        </span>
      )}
      {error && <small>{ui.noAccess}</small>}
    </button>
  )
}

export function ShareDeposit({
  prefix,
  locale,
  onSent,
  prompt = false
}: {
  prefix: string
  locale: string
  onSent: () => void
  prompt?: boolean
}) {
  const ui = supportLabels(locale)
  const [items, setItems] = useState<Order[]>()
  const [selected, setSelected] = useState<Order>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<{ id: string; clientId: string }>()
  async function run(order?: Order) {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      if (!order) setItems(await api<Order[]>('user', prefix + '/deposits'))
      else {
        if (pending.current?.id !== order.id) pending.current = { id: order.id, clientId: requestId() }
        await api('user', prefix + '/deposits', 'POST', pending.current)
        pending.current = undefined
        setItems(undefined)
        setSelected(undefined)
        onSent()
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={prompt ? 'im-deposit-prompt' : 'im-deposit-picker'}>
      <button
        type="button"
        aria-expanded={!!items}
        disabled={busy}
        onClick={() => {
          setSelected(undefined)
          if (items) {
            setItems(undefined)
            setError('')
          } else void run()
        }}
      >
        {prompt ? ui.chooseOrder : ui.order}
      </button>
      {items && (
        <div className="im-deposits">
          {!items.length ? <small>{ui.noOrders}</small> : <p>{ui.shareNotice}</p>}
          {selected ? (
            <div className="im-confirm-share">
              <Card order={selected} locale={locale} expanded />
              <button type="button" disabled={busy} onClick={() => setSelected(undefined)}>
                {voiceLabels(locale).cancel}
              </button>
              <button type="button" disabled={busy} onClick={() => run(selected)}>
                {ui.confirmShare}
              </button>
            </div>
          ) : (
            items.map((order) => (
              <button className="im-share" key={order.id} type="button" disabled={busy} onClick={() => setSelected(order)}>
                <Card order={order} locale={locale} expanded />
              </button>
            ))
          )}
        </div>
      )}
      {error && (
        <div role="alert" className="im-error">
          {errorLabel(error, locale)}
        </div>
      )}
    </div>
  )
}
