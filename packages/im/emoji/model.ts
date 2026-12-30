export type Emoji = {
  group: number
  glyph: string
  name: string
  names: string[]
  terms: string
  variants: string[]
}

export const common = '😀 😊 😂 🥰 🤔 😅 😢 🙋 👍 👎 👌 🙏 👏 🎉 ❤️ ✅ 👋 🤝 💪 🙌 🙂 😍 🔥 💯'.split(' ')

const localizedNames = ['ja-JP', 'vi-VN', 'id-ID', 'th-TH', 'ms-MY']

export function catalog(rows: (string | string[] | number)[][], locale: string): Emoji[] {
  const index = localizedNames.indexOf(locale)
  return rows.map(([group, glyph, zh, en, keywords, single, tw, mixed = [], names = []]) => {
    if (
      typeof group !== 'number' ||
      typeof glyph !== 'string' ||
      typeof zh !== 'string' ||
      typeof en !== 'string' ||
      typeof keywords !== 'string' ||
      typeof tw !== 'string' ||
      !Array.isArray(single) ||
      !Array.isArray(mixed) ||
      !Array.isArray(names)
    )
      throw new Error('Invalid emoji catalog')
    const name = locale === 'zh-TW' ? tw : locale.startsWith('zh') ? zh : names[index] || en
    return {
      group,
      glyph,
      name,
      names: [name.toLowerCase(), zh, tw, en.toLowerCase(), keywords.split(' ', 1)[0]],
      terms: [glyph, name, zh, tw, en, keywords].join(' ').toLowerCase(),
      variants: [glyph, ...single, ...mixed]
    }
  })
}

export function search(items: Emoji[], query: string) {
  const text = query.trim().toLowerCase().replace(/^:|:$/g, '')
  if (!text) return []
  const primary: Emoji[] = [],
    exact: Emoji[] = [],
    related: Emoji[] = []
  const words = text.split(/\s+/)
  for (const item of items) {
    if (item.variants.includes(text)) return [{ ...item, glyph: text, variants: [text] }]
    if (!words.every((word) => item.terms.includes(word))) continue
    if (item.names.includes(text)) primary.push(item)
    else if (item.terms.split(' ').includes(text)) exact.push(item)
    else related.push(item)
  }
  return primary.concat(exact, related)
}

export function preferences(identity: string) {
  let a = 5381,
    b = 2166136261
  for (let i = 0; i < identity.length; i++) {
    a = Math.imul(a, 33) ^ identity.charCodeAt(i)
    b = Math.imul(b ^ identity.charCodeAt(i), 16777619)
  }
  const key = 'lex.im.emoji.v1.' + (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36)
  const storage = () => (identity.startsWith('guest:') ? sessionStorage : localStorage)
  function read() {
    try {
      const { tone, recent } = JSON.parse(storage().getItem(key) || '{}')
      return {
        tone: Number.isInteger(tone) && tone >= 0 && tone <= 5 ? Number(tone) : 0,
        recent: Array.isArray(recent) ? recent.filter((glyph): glyph is string => typeof glyph === 'string').slice(0, 24) : []
      }
    } catch {
      return { tone: 0, recent: [] }
    }
  }
  function save(tone: number, glyph?: string) {
    const { recent } = read()
    const next = glyph ? [glyph, ...recent.filter((item) => item !== glyph)].slice(0, 24) : recent
    try {
      if (identity) storage().setItem(key, JSON.stringify({ tone, recent: next }))
    } catch {
      // Storage may be disabled in an embedded browser.
    }
  }
  return { read, save }
}
