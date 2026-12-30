import React, { useEffect, useRef, useState } from '@/im/runtime'
import type { SupportLocale } from './language'

export type DisplayOptions = {
  languages: readonly string[]
  setLanguage: (value: string) => void
  mode: 'light' | 'dark'
  setMode: (mode: 'light' | 'dark') => void
}

const displayText: Record<SupportLocale, [string, string, string, string, string, string]> = {
  'zh-CN': ['简体中文', '语言和主题', '语言', '主题', '浅色', '深色'],
  'zh-TW': ['繁體中文', '語言與主題', '語言', '主題', '淺色', '深色'],
  'en-US': ['English', 'Language and theme', 'Language', 'Theme', 'Light', 'Dark'],
  'ja-JP': ['日本語', '言語とテーマ', '言語', 'テーマ', 'ライト', 'ダーク'],
  'vi-VN': ['Tiếng Việt', 'Ngôn ngữ và giao diện', 'Ngôn ngữ', 'Giao diện', 'Sáng', 'Tối'],
  'id-ID': ['Bahasa Indonesia', 'Bahasa dan tema', 'Bahasa', 'Tema', 'Terang', 'Gelap'],
  'ms-MY': ['Bahasa Melayu', 'Bahasa dan tema', 'Bahasa', 'Tema', 'Cerah', 'Gelap'],
  'th-TH': ['ไทย', 'ภาษาและธีม', 'ภาษา', 'ธีม', 'สว่าง', 'มืด']
}

export function DisplaySettings({ locale, options }: { locale: string; options: DisplayOptions }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [, title, language, theme, light, dark] = displayText[locale as SupportLocale] || displayText['en-US']
  useEffect(() => {
    if (!open) return
    const dismiss = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      toggle.current?.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', escape, true)
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss, true)
    return () => {
      document.removeEventListener('keydown', escape, true)
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss, true)
    }
  }, [open])
  return (
    <div className="im-display" ref={root}>
      <button
        type="button"
        className="im-icon-btn"
        ref={toggle}
        title={title}
        aria-label={title}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" />
          <ellipse cx="12" cy="12" rx="4" ry="9.5" />
          <path d="M2.5 12h19" />
        </svg>
      </button>
      {open && (
        <section className="im-display-options" aria-label={title}>
          {!!options.languages.length && (
            <label>
              {language}
              <select value={locale} onChange={(e) => options.setLanguage(e.target.value)}>
                {options.languages.map((id) => (
                  <option key={id} value={id} lang={id}>
                    {displayText[id as SupportLocale]?.[0] || id}
                  </option>
                ))}
              </select>
            </label>
          )}
          <span>{theme}</span>
          <div role="group" aria-label={theme}>
            <button type="button" aria-pressed={options.mode === 'light'} onClick={() => options.setMode('light')}>
              {light}
            </button>
            <button type="button" aria-pressed={options.mode === 'dark'} onClick={() => options.setMode('dark')}>
              {dark}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
