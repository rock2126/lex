export const agentLanguages = ['zh-CN', 'zh-TW', 'en-US', 'vi-VN'] as const
export type AgentLanguage = (typeof agentLanguages)[number]

export function isAgentLanguage(value?: string | null): value is AgentLanguage {
  return agentLanguages.some((lang) => lang === value)
}

export function browserLanguage(tag?: string): AgentLanguage {
  const name = tag?.toLowerCase().replaceAll('_', '-') || ''
  if (/^vi(?:-|$)/.test(name)) return 'vi-VN'
  if (/^zh(?:-|$)/.test(name)) {
    return /^zh-(hant|tw|hk|mo)(?:-|$)/.test(name) ? 'zh-TW' : 'zh-CN'
  }
  return 'en-US'
}

export function preferredLanguage(pathname: string, saved?: string | null, browser?: string): AgentLanguage {
  const url = pathname.split('/')[1]
  return isAgentLanguage(url) ? url : isAgentLanguage(saved) ? saved : browserLanguage(browser)
}

const regionNames = new Map<string, Intl.DisplayNames>()
export function localizedCountry(
  item: { abbr?: string; nameCn?: string; nameTw?: string; nameEn?: string } | undefined | null,
  locale: string
) {
  if (!item) return ''
  const local = locale === 'zh-TW' ? item.nameTw : locale === 'zh-CN' ? item.nameCn : locale === 'en-US' ? item.nameEn : undefined
  if (local?.trim()) return local
  const code = item.abbr?.toUpperCase()
  if (typeof Intl.DisplayNames === 'function' && isAgentLanguage(locale) && code && /^[A-Z]{2}$/.test(code)) {
    let names = regionNames.get(locale)
    if (!names) {
      names = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' })
      regionNames.set(locale, names)
    }
    const value = names.of(code)
    if (value) return value
  }
  return (
    (locale.startsWith('zh') ? item.nameCn || item.nameTw || item.nameEn : item.nameEn || item.nameCn || item.nameTw) || item.abbr || ''
  )
}

export function withoutLanguage(path: string) {
  return path.replace(/^(?:\/(?:[a-z]{2}-[A-Z]{2}|:lng)(?=\/|[?#]|$))+/, '').replace(/\/$/, '')
}

export function localizedPath(path: string, locale: AgentLanguage) {
  const boundary = path.search(/[?#]/)
  const base = withoutLanguage(boundary < 0 ? path : path.slice(0, boundary))
  return '/' + locale + (base && !base.startsWith('/') ? '/' : '') + base + (boundary < 0 ? '' : path.slice(boundary))
}
