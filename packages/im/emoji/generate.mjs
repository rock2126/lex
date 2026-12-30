// In a temporary directory, install emojibase-data@18.0.0, cldr-annotations-full@48.2.0 and cldr-annotations-derived-full@48.2.0.
// node /path/to/packages/im/emoji/generate.mjs ./node_modules/emojibase-data ./node_modules/cldr-annotations-full ./node_modules/cldr-annotations-derived-full
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (path) => JSON.parse(readFileSync(join(process.argv[2], path + '.json'), 'utf8'))
assert.equal(read('package').version, '18.0.0')
const names = (locale) => new Map(read(locale + '/data').map((item) => [item.hexcode, item]))
const zh = names('zh')
const tw = names('zh-hant')
const base = process.argv[3]
const derived = process.argv[4]
for (const path of [base, derived]) assert.equal(JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')).version, '48.2.0')
const withoutVS = (glyph) => glyph.replaceAll('\uFE0F', '')
const translations = ['ja', 'vi', 'id', 'th', 'ms'].map((locale) => {
  const labels = new Map()
  for (const [root, data] of [
    [base, 'annotations'],
    [derived, 'annotationsDerived']
  ]) {
    const path = join(root, data, locale, 'annotations.json')
    const entries = JSON.parse(readFileSync(path, 'utf8'))[data].annotations
    for (const [glyph, item] of Object.entries(entries)) if (item.tts) labels.set(withoutVS(glyph), item.tts[0])
  }
  return labels
})
const github = read('en/shortcodes/github')
const codes = read('en/shortcodes/emojibase')
const aliases = {
  '👍': '赞 讚 点赞 點讚 好的 棒 支持 厉害 厲害 ok',
  '👎': '差评 差評 踩',
  '🙏': '谢谢 謝謝 感谢 感謝 拜托 拜託 麻烦 麻煩 thanks please',
  '🤝': '合作 成交 收到',
  '👌': '收到 好的 可以 没问题 沒問題',
  '👋': '你好 再见 再見 哈喽 哈囉 hi hello bye',
  '😂': '笑哭 大笑 哈哈',
  '🥰': '喜欢 喜歡 开心 開心',
  '🫶': '比心 爱心 愛心',
  '😊': '微笑 开心 開心 笑脸 笑臉',
  '❤️': '爱心 愛心 红心 紅心',
  '💯': '满分 滿分',
  '🎉': '庆祝 慶祝 恭喜 撒花 congratulations',
  '✅': '确认 確認 收到 完成 成功 对勾 對勾 done',
  '🙇': '抱歉 对不起 對不起 sorry',
  '😢': '难过 難過 伤心 傷心',
  '🤔': '思考 疑问 疑問'
}

const catalog = read('en/data')
  .filter((item) => item.group != null && item.group !== 2)
  .sort((a, b) => a.order - b.order)
  .map(({ group, emoji, hexcode, label, tags, skins = [] }) => {
    const cn = zh.get(hexcode)
    const traditional = tw.get(hexcode)
    const terms = [aliases[emoji], github[hexcode], codes[hexcode], tags, cn.tags, traditional.tags]
      .flat()
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .split(/\s+/)
    const keywords = [...new Set(terms)].filter((term) => ![cn.label, label, traditional.label].includes(term)).join(' ')
    const single = skins.filter((s) => Number.isInteger(s.tone)).sort((a, b) => a.tone - b.tone)
    const mixed = skins.filter((s) => Array.isArray(s.tone)).sort((a, b) => a.tone[0] - b.tone[0] || a.tone[1] - b.tone[1])
    assert.ok(single.length === 0 || single.length === 5)
    assert.ok(mixed.length === 0 || mixed.length === 20)
    const row = [group > 2 ? group - 1 : group, emoji, cn.label, label, keywords, single.map((s) => s.emoji), traditional.label]
    row.push(mixed.map((s) => s.emoji))
    row.push(translations.map((names) => names.get(withoutVS(emoji)) || label))
    return row
  })

const glyphs = catalog.flatMap(([, glyph, , , , single, , mixed = []]) => [glyph, ...single, ...mixed])
assert.equal(new Set(glyphs).size, glyphs.length)
assert.equal(glyphs.length, 3963)
writeFileSync(new URL('catalog.json', import.meta.url), '[\n' + catalog.map((row) => JSON.stringify(row)).join(',\n') + '\n]\n')
