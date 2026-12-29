const LOCALE_PREFIX_RE = /^\/(?:zh-TW|zh-CN|en-US)(?=\/|$)/
const SUB_ROUTE_SUFFIX_RE =
  /\/(?:add-template|edit-template(?:\/.*)?|add-channel|edit-channel(?:\/.*)?|add|clone|edit(?:\/.*)?|view(?:\/.*)?)$/
const IGNORED_TAB_PATH_RE = /^\/(?:user(?:\/.*)?|403|404)$/

export function normalizeOpenMenuPath(path?: string): string {
  if (!path || typeof path !== 'string') return ''
  let normalized = path
    .trim()
    .replace(/[?#].*$/, '')
    .replace(LOCALE_PREFIX_RE, '')
    .replace(/\/+$/, '')

  if (!normalized) return ''
  if (!normalized.startsWith('/')) {
    normalized = `/${normalized}`
  }

  if (IGNORED_TAB_PATH_RE.test(normalized)) {
    return ''
  }

  const collapsed = normalized.replace(SUB_ROUTE_SUFFIX_RE, '')
  if (!collapsed || IGNORED_TAB_PATH_RE.test(collapsed)) {
    return ''
  }

  return collapsed
}

export function dedupeOpenMenuList(paths: unknown): string[] {
  if (!Array.isArray(paths)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of paths) {
    const normalized = normalizeOpenMenuPath(typeof item === 'string' ? item : '')
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    result.push(normalized)
  }
  return result
}
