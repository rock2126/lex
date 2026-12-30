import React, { useEffect, useState } from '@/im/runtime'
import { widgetLabels, labels } from './copy'

export function Overlay({ locale, render }: { locale: string; render: (visible: boolean, close: () => void) => JSX.Element }) {
  const [mode, setMode] = useState<'closed' | 'open' | 'minimized'>('closed')
  const visible = mode === 'open'
  const w = widgetLabels(locale)
  useEffect(() => {
    const show = () => setMode('open')
    const close = () => setMode('closed')
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMode((m) => (m === 'open' ? 'minimized' : m))
    }
    window.addEventListener('im.open', show)
    window.addEventListener('im.logout', close)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('im.open', show)
      window.removeEventListener('im.logout', close)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  if (mode === 'closed') return null
  const label = visible ? w.minimize : labels(locale).title
  return (
    <div className="im-floating-root">
      <div hidden={!visible} className="im-floating-card" role="dialog" aria-label={w.assistantTitle}>
        {render(visible, () => setMode((mode) => (mode === 'closed' ? 'closed' : 'minimized')))}
      </div>
      <button
        className="im-fab"
        type="button"
        aria-expanded={visible}
        title={label}
        aria-label={label}
        onClick={() => setMode(visible ? 'minimized' : 'open')}
      >
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={visible ? 'm6 9 6 6 6-6' : 'M4 4h16v13H9l-5 4z M8 9h8 M8 13h4'} />
        </svg>
      </button>
    </div>
  )
}
