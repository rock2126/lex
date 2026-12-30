import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalog, common, search, preferences } from './model.ts'

const rows = JSON.parse(readFileSync(new URL('catalog.json', import.meta.url), 'utf8'))
const items = catalog(rows, 'zh-CN')
test('catalog covers nine groups, common choices and every supported variant', () => {
  assert.deepEqual([...new Set(items.map((item) => item.group))], [0, 1, 2, 3, 4, 5, 6, 7, 8])
  const glyphs = new Set(items.flatMap((item) => item.variants))
  assert.equal(glyphs.size, 3963)
  for (const glyph of common) assert.ok(glyphs.has(glyph))
  assert.equal(items.find((item) => item.glyph === '👩‍💻').variants[3], '👩🏽‍💻')
  assert.ok(glyphs.has('🫱🏿‍🫲🏻'))
})
test('finds aliases, localized names, flags and exact sequences', () => {
  for (const [term, glyph] of Object.entries({
    ':THUMBSUP:': '👍',
    点赞: '👍',
    謝謝: '🙏',
    smile: '😄',
    'red heart': '❤️',
    '🇨🇦': '🇨🇦',
    '👩🏻‍💻': '👩🏻‍💻'
  })) {
    assert.equal(search(items, term)[0]?.glyph, glyph, term)
  }
  assert.deepEqual(search(items, 'nonexistentemoji'), [])
  assert.equal(search(catalog(rows, 'zh-TW'), '👍')[0].name, '讚')
})
test('only stores recent glyphs for the matching identity, with storage optional', () => {
  const store = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) }
  })
  try {
    const owner = preferences('desk:demo:a')
    for (const glyph of [...common, '❤', '🙏', '❤']) owner.save(3, glyph)
    assert.deepEqual(owner.read().recent.slice(0, 2), ['❤', '🙏'])
    assert.equal(owner.read().recent.length, 24)
    assert.equal(owner.read().tone, 3)
    assert.deepEqual(preferences('desk:demo:b').read().recent, [])
    assert.deepEqual(preferences('desk-note:demo:a').read().recent, [])
    for (const key of store.keys()) {
      assert.ok(!key.includes('demo'))
      store.set(key, '{')
    }
    assert.deepEqual(owner.read(), { tone: 0, recent: [] })
  } finally {
    delete globalThis.localStorage
  }
})
