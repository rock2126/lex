import React, { useState } from '@/im/runtime'
import { accessDenied } from './client'
import { deskLabels, supportLabels } from './language'

export type DeskPresence = 'online' | 'offline' | 'busy' | 'away'

const reportedPresence = new Map<string, DeskPresence>([
  ['AGENT_OFFLINE', 'offline'],
  ['AGENT_BUSY', 'busy'],
  ['AGENT_AWAY', 'away']
])

type Props = {
  kind: 'claim' | 'takeover'
  presence?: DeskPresence
  locale: string
  busy: boolean
  submit: (action: 'claim' | 'claimOnline' | 'takeover' | 'takeoverOnline') => Promise<void>
  refresh?: () => void
  onConflict?: (reason: string) => void
}

export function DeskAssignment({ kind, presence, locale, busy, submit, refresh, onConflict }: Props) {
  const t = deskLabels(locale)
  const [error, setError] = useState('')
  const status = reportedPresence.get(error) || presence
  const offline = status === 'offline'
  const blocked = status === 'busy' || status === 'away' || error === 'DENIED'
  const hints = { busy: t.seatBusy, away: t.seatAway, offline: t.seatOffline, online: '' }
  let hint = status ? hints[status] : ''
  if (error === 'AGENT_AT_CAPACITY') hint = t.seatFull
  else if (error === 'AGENT_UNAVAILABLE') hint = t.seatUnavailable
  else if (error === 'DENIED') hint = supportLabels(locale).denied
  else if (error && !reportedPresence.has(error)) hint = t.assignmentFailed
  const action = offline ? (kind === 'claim' ? 'claimOnline' : 'takeoverOnline') : kind
  const label = error && !offline && !blocked ? t[kind === 'claim' ? 'retryClaim' : 'retryTakeover'] : t[action]

  async function requestAssignment() {
    if (busy || blocked) return
    setError('')
    try {
      await submit(action)
      if (offline) refresh?.()
    } catch (e) {
      const code = (e as Error).message
      if (code === 'STATE_CHANGED' || code === 'CLAIM_UNAVAILABLE') onConflict?.(t.assignmentChanged)
      else if (code === 'SESSION_SNOOZED') onConflict?.(t.assignmentPaused)
      else setError(accessDenied(e) ? 'DENIED' : code || 'NETWORK_ERROR')
      refresh?.()
    }
  }

  return (
    <div className="im-assignment">
      {hint && <span role={error ? 'alert' : 'status'}>{hint}</span>}
      <button type="button" disabled={busy || blocked} onClick={requestAssignment}>
        {label}
      </button>
    </div>
  )
}
