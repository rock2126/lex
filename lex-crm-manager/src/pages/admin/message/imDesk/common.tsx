import { Alert, Button } from 'antd'
import React from 'react'

import { type DeskText, useDeskText } from './language'
import type { Priority } from './service'

export const polling = { pollingWhenHidden: false, pollingErrorRetryCount: 3, refreshOnWindowFocus: true, focusTimespan: 4000 }
export const validBrand = (brand: string) => /^[a-zA-Z0-9_-]{1,32}$/.test(brand)
export const bareId = (id: string) => id.replace(/^[a-z]:/i, '')
export const priorities = (tr: DeskText): { value: Priority; label: string }[] => [
  { value: 'urgent', label: tr('urgent') },
  { value: 'high', label: tr('high') },
  { value: 'normal', label: tr('normal') },
  { value: 'low', label: tr('low') }
]
export function timestamp(ms: number, locale: string, short = false) {
  const d = new Date(Number(ms))
  if (!ms || Number.isNaN(d.getTime())) return ''
  const day =
    short && d.toDateString() === new Date().toDateString()
      ? ''
      : d.toLocaleDateString(locale, { month: '2-digit', day: '2-digit', year: short ? undefined : 'numeric' }) + ' '
  return day + d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function portrait(name: string) {
  return Array.from(name).reduce((n, part) => (n * 3 + part.charCodeAt(0)) % 4, 0)
}

export function Face({ name, size = 36 }: { name: string; size?: number }) {
  return <span aria-hidden="true" className={'im-portrait im-portrait-' + portrait(name)} style={{ width: size, height: size }} />
}

export function stateText(state: string, tr: DeskText) {
  if (state === 'HUMAN') return tr('inProgress')
  if (state === 'WAITING') return tr('waiting')
  if (state === 'CLOSED') return tr('resolved')
  return tr('automated')
}

export function LoadError({ retry }: { retry: () => void }) {
  const tr = useDeskText()

  return (
    <Alert
      type="error"
      showIcon
      message={tr('loadError')}
      action={
        <Button size="small" onClick={retry}>
          {tr('retry')}
        </Button>
      }
    />
  )
}

export { supportTeams, teamLabel } from '../../../../../../packages/im/teams'

export const presenceLabels = (tr: DeskText) => ({
  online: tr('online'),
  busy: tr('busy'),
  away: tr('away'),
  offline: tr('offline')
})
