import React, { createPortal, useEffect, useRef, useState } from '@/im/runtime'
import { ToolButton } from '../ComposerTools'
import { attachmentLabels } from '../copy'
import { icons, labels } from './labels'
import { catalog, common, preferences, search, type Emoji } from './model'
import './picker.css'

type Props = {
  locale: string
  identity: string
  getInput: () => HTMLTextAreaElement | null | undefined
  onChange: (text: string) => void
  disabled?: boolean
  visible?: boolean
  onOpen?: () => void
}

export function EmojiButton(props: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const show = open && !props.disabled && props.visible !== false
  useEffect(() => {
    if (!show) setOpen(false)
  }, [show])
  const anchor = trigger.current
  return (
    <>
      <ToolButton
        buttonRef={trigger}
        name="emoji"
        open={show}
        label={attachmentLabels(props.locale).emoji}
        disabled={props.disabled}
        onClick={() => {
          if (!show) props.onOpen?.()
          setOpen(!show)
        }}
      />
      {show &&
        anchor &&
        createPortal(
          <Picker key={props.identity} {...props} anchor={anchor} dismiss={() => setOpen(false)} />,
          anchor.closest('.ant-modal-wrap') || document.body
        )}
    </>
  )
}

function Icon({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  )
}

const tones = ['👋', '👋🏻', '👋🏼', '👋🏽', '👋🏾', '👋🏿']

function Picker({ locale, identity, getInput, onChange, anchor, dismiss }: Props & { anchor: HTMLButtonElement; dismiss: () => void }) {
  const t = React.useMemo(() => labels(locale), [locale])
  const panel = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const caret = useRef<number>()
  const [settings] = useState(() => preferences(identity))
  const [initial] = useState(settings.read)
  const [tone, setTone] = useState(initial.tone)
  const [palette, setPalette] = useState<'tone' | Emoji>()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState(0)
  const [full, setFull] = useState(false)
  const [items, setItems] = useState<Emoji[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const press = useRef<ReturnType<typeof setTimeout>>()
  const wasHeld = useRef(false)
  useEffect(() => {
    let active = true
    setFailed(false)
    import('./catalog.json')
      .then((data) => {
        if (active) setItems(catalog(data.default, locale))
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [locale, attempt])

  React.useLayoutEffect(() => {
    if (caret.current == null) return
    getInput()?.setSelectionRange(caret.current, caret.current)
    caret.current = undefined
  })

  function close() {
    dismiss()
    getInput()?.focus({ preventScroll: true })
  }

  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      if (e.isComposing) return
      e.preventDefault()
      if (palette) {
        setPalette(undefined)
        input.current?.focus({ preventScroll: true })
      } else close()
    }
    document.addEventListener('keydown', escape, true)
    return () => document.removeEventListener('keydown', escape, true)
  })

  const compact = !initial.recent.length && !group && !query
  React.useLayoutEffect(() => {
    const box = panel.current
    if (!box) return
    function place() {
      if (!box) return
      const rect = anchor.getBoundingClientRect()
      const editor = anchor.closest('.im-compose, .desk-note-editor')?.getBoundingClientRect()
      const view = window.visualViewport
      const left = (view?.offsetLeft || 0) + 8
      const right = left + (view?.width || window.innerWidth) - 16
      const top = (view?.offsetTop || 0) + 8
      const bottom = top + (view?.height || window.innerHeight) - 16
      const host = anchor.closest('.im-shell, .desk-chat, .ant-modal-body')?.getBoundingClientRect()
      const width = Math.min(366, right - left, host ? host.width - 16 : Infinity)
      const x = Math.max(left, host ? host.left + 8 : left)
      const edge = Math.min(right, host ? host.right - 8 : right)
      box.style.width = width + 'px'
      const centered = rect.left + (rect.width - width) / 2
      const aligned = Math.max(x, Math.min(edge - width, centered))
      box.style.left = Math.max(left, Math.min(right - width, aligned)) + 'px'
      const above = (editor?.top ?? rect.top - 8) - top
      const below = bottom - (editor?.bottom ?? rect.bottom + 8)
      const compactHeight = 148 + 41 * Math.ceil(common.length / Math.max(1, Math.floor((width - 24) / 39)))
      const height = Math.min(compact ? Math.min(366, compactHeight) : 366, bottom - top, Math.max(200, above, below))
      box.style.height = height + 'px'
      const y = above >= height || above >= below ? top + above - height : bottom - below
      box.style.top = Math.max(top, Math.min(y, bottom - height)) + 'px'
    }
    function outside(e: Event) {
      if (e.target instanceof Node && !box?.contains(e.target) && !anchor.contains(e.target)) dismiss()
    }
    place()

    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    return () => {
      clearTimeout(press.current)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      window.visualViewport?.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('scroll', place)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
    }
  }, [anchor, compact])

  React.useLayoutEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) panel.current?.focus({ preventScroll: true })
    else input.current?.focus({ preventScroll: true })
  }, [])

  React.useLayoutEffect(() => {
    if (palette) panel.current?.querySelector<HTMLButtonElement>('.iep-palette button[aria-pressed=true]')?.focus({ preventScroll: true })
  }, [palette])

  function insert(glyph: string) {
    const target = getInput()
    if (!target || target.disabled || target.readOnly) return
    const start = target.selectionStart
    const value = target.value.slice(0, start) + glyph + target.value.slice(target.selectionEnd)
    if (value.length > (target.maxLength > 0 ? target.maxLength : 4000)) {
      setPalette(undefined)
      setFull(true)
      return
    }
    if (value === target.value) target.setSelectionRange(start + glyph.length, start + glyph.length)
    else caret.current = start + glyph.length
    setFull(false)
    if (palette) input.current?.focus({ preventScroll: true })
    setPalette(undefined)
    onChange(value)
    settings.save(tone, glyph)
  }

  const categories = React.useMemo(() => {
    if (!items) return []
    if (query.trim()) return [{ title: t.results, values: search(items, query) }]
    if (group) return [{ title: t.categories[group], values: items.filter((item) => item.group === group - 1) }]
    const byGlyph = new Map(items.flatMap((item) => item.variants.map((glyph) => [glyph, item] as const)))
    const recent = initial.recent.flatMap((glyph) => {
      const item = byGlyph.get(glyph)
      return item ? [{ ...item, glyph, variants: [glyph] }] : []
    })
    return [
      { title: t.recent, values: recent },
      { title: t.categories[0], values: common.flatMap((glyph) => byGlyph.get(glyph) || []) }
    ].filter((section) => section.values.length)
  }, [items, query, group, t, initial])
  const first = categories[0]?.values[0]
  const variant = (item: Emoji) => item.variants[tone] || item.glyph

  function navigate(e: React.KeyboardEvent) {
    e.stopPropagation()
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.target === input.current && e.key === 'Enter') {
      e.preventDefault()
      if (first) insert(variant(first))
      return
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
    const buttons = grid.current?.querySelectorAll('button')
    if (!buttons?.length) return
    if (e.target === input.current && e.key === 'ArrowDown') {
      e.preventDefault()
      buttons[0].focus()
      return
    }
    const index = Array.from(buttons).findIndex((button) => button === e.target)
    if (index < 0) return
    const parent = buttons[index].parentElement
    const columns = parent ? getComputedStyle(parent).gridTemplateColumns.split(' ').length : 1
    const positions: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - columns,
      ArrowDown: index + columns,
      Home: 0,
      End: buttons.length - 1
    }
    e.preventDefault()
    const next = positions[e.key]
    if (next < 0) input.current?.focus()
    else buttons[Math.min(next, buttons.length - 1)].focus()
  }

  function selectCategory(index: number) {
    setGroup(index)
    setFull(false)
    setQuery('')
    setPalette(undefined)
    if (grid.current) grid.current.scrollTop = 0
  }

  return (
    <div
      ref={panel}
      role="dialog"
      lang={locale}
      aria-label={attachmentLabels(locale).emoji}
      tabIndex={-1}
      className="im-emoji-picker"
      onKeyDown={navigate}
    >
      <div className="iep-header">
        <div className="iep-search">
          <Icon path="M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0 M15.5 15.5 21 21" />
          <input
            type="search"
            aria-label={t.search}
            placeholder={t.search}
            value={query}
            ref={input}
            autoComplete="off"
            maxLength={80}
            onChange={(e) => {
              setQuery(e.target.value)
              setFull(false)
              setPalette(undefined)
              if (grid.current) grid.current.scrollTop = 0
            }}
          />
          {query && (
            <button
              type="button"
              aria-label={t.reset}
              onClick={() => {
                selectCategory(group)
                input.current?.focus()
              }}
            >
              <Icon path="M7 7l10 10M7 17 17 7" />
            </button>
          )}
        </div>
        <button
          type="button"
          className="iep-tone"
          aria-label={t.tone}
          title={t.tone}
          aria-expanded={!!palette}
          onClick={() => setPalette(palette ? undefined : 'tone')}
        >
          {tones[tone]}
        </button>
        <button type="button" aria-label={t.close} title={t.close} onClick={close}>
          <Icon path="M6 6l12 12M6 18 18 6" />
        </button>
      </div>
      {palette && (
        <div className="iep-palette">
          <span>{palette === 'tone' ? t.more : items?.find((item) => item.glyph === palette.glyph)?.name || palette.name}</span>
          <div>
            {(palette === 'tone' ? tones : palette.variants).map((glyph, index) => (
              <button
                key={glyph}
                type="button"
                aria-pressed={index === tone}
                title={t.tones[index] || glyph}
                aria-label={t.tones[index] || glyph}
                onClick={() => {
                  wasHeld.current = false
                  if (palette === 'tone') {
                    setTone(index)
                    settings.save(index)
                    setPalette(undefined)
                    panel.current?.focus({ preventScroll: true })
                  } else insert(glyph)
                }}
              >
                {glyph}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="iep-groups">
        {t.categories.map((name, index) => (
          <button
            type="button"
            key={name}
            title={name}
            aria-label={name}
            aria-pressed={!query.trim() && group === index}
            onClick={() => selectCategory(index)}
          >
            <Icon path={icons[index]} />
          </button>
        ))}
      </div>
      {full && <div role="alert">{t.limit}</div>}
      <div className="iep-scroll" ref={grid} aria-busy={!items && !failed}>
        {failed ? (
          <button type="button" onClick={() => retry((n) => n + 1)}>
            {t.retry}
          </button>
        ) : !items ? (
          <div className="iep-loading">…</div>
        ) : (
          categories.map(({ title, values }) => (
            <div key={title}>
              <div className="iep-heading">
                {title} <span>{values.length}</span>
              </div>
              {!values.length && <div role="status">{t.empty}</div>}
              <div className="iep-grid">
                {values.map((item) => {
                  const glyph = variant(item)
                  const hasTones = item.variants.length > 1
                  return (
                    <button
                      type="button"
                      key={glyph}
                      aria-label={glyph + ' ' + item.name}
                      title={item.name + (hasTones ? ' · ' + t.more : '')}
                      tabIndex={item === first ? 0 : -1}
                      data-tones={hasTones || undefined}
                      onPointerDown={() => {
                        wasHeld.current = false
                        if (hasTones)
                          press.current = setTimeout(() => {
                            wasHeld.current = true
                            setPalette(item)
                          }, 450)
                      }}
                      onPointerUp={() => clearTimeout(press.current)}
                      onPointerCancel={() => clearTimeout(press.current)}
                      onPointerLeave={() => clearTimeout(press.current)}
                      onKeyDown={(e) => {
                        if (hasTones && e.key === 'F10' && e.shiftKey) {
                          e.preventDefault()
                          setPalette(item)
                        }
                      }}
                      onContextMenu={(e) => {
                        if (hasTones) {
                          e.preventDefault()
                          setPalette(item)
                        }
                      }}
                      onClick={(e) => {
                        if (!wasHeld.current || e.detail === 0) insert(glyph)
                        wasHeld.current = false
                      }}
                    >
                      {glyph}
                    </button>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
