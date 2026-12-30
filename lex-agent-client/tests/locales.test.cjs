const assert = require('node:assert/strict')
const { test } = require('node:test')
const path = require('node:path')
const fs = require('node:fs')
const ts = require('typescript')

require('ts-node').register({ transpileOnly: true, skipProject: true, compilerOptions: { module: 'CommonJS', target: 'ES2020' } })
const {
  agentLanguages,
  browserLanguage,
  localizedCountry,
  localizedPath,
  preferredLanguage,
  withoutLanguage
} = require('../src/utils/agentLocale')
const src = path.resolve(__dirname, '../src')
const flatten = (obj, prefix = '', result = {}) => {
  for (const [key, value] of Object.entries(obj)) {
    const id = prefix + key
    if (typeof value === 'object' && value !== null) flatten(value, id + '.', result)
    else result[id] = value
  }
  return result
}
const dictionary = Object.fromEntries(
  agentLanguages.map((locale) => [locale, flatten(require('../src/locales/' + locale + '.ts').default)])
)
const params = (text) => Array.from(text.matchAll(/\{([^{}]+)\}/g), (m) => m[1]).sort()
test('all locales include identical keys and matching format parameters', () => {
  assert.deepEqual([...agentLanguages].sort(), ['en-US', 'vi-VN', 'zh-CN', 'zh-TW'])
  const reference = dictionary['zh-TW']
  for (const [locale, messages] of Object.entries(dictionary)) {
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(reference).sort(), locale)
    for (const [id, content] of Object.entries(messages)) {
      assert.equal(typeof content, 'string', locale + ' ' + id)
      assert.doesNotMatch(content, /<\w+\s+[^>]+>/, id)
      assert.ok(content.trim(), locale + ' ' + id)
      assert.deepEqual(params(content), params(reference[id]), locale + ' ' + id)
      if ((locale === 'en-US' || locale === 'vi-VN') && !id.startsWith('common.language.'))
        assert.doesNotMatch(content, /\p{Script=Han}/u, locale + ' ' + id)
    }
    for (const key of agentLanguages) assert.ok(messages['common.language.' + key])
  }
  assert.equal(dictionary['zh-CN']['menu.home'], '首页')
  assert.equal(dictionary['zh-TW']['menu.home'], '首頁')
  assert.notEqual(dictionary['en-US']['a.welcomeback'], dictionary['vi-VN']['a.welcomeback'])
})

function* files(folder) {
  for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
    if (item.name.startsWith('.') || item.name === 'locales') continue
    const file = path.join(folder, item.name)
    if (item.isDirectory()) yield* files(file)
    else if (/\.tsx?$/.test(item.name) && !item.name.endsWith('.d.ts')) yield file
  }
}

test('literal translation references on web and mobile resolve in the common catalog', () => {
  const missing = new Set()
  const messages = dictionary['zh-CN']
  let checked = 0
  for (const filename of files(src)) {
    const source = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true)
    function check(node) {
      if (!node) return
      if (ts.isJsxExpression(node)) return check(node.expression)
      if (ts.isConditionalExpression(node)) {
        check(node.whenFalse)
        check(node.whenTrue)
        return
      }
      if (!ts.isStringLiteralLike(node)) return
      checked++
      if (!Object.hasOwn(messages, node.text)) missing.add(path.relative(src, filename) + ' · ' + node.text)
    }
    function visit(node) {
      if (ts.isCallExpression(node)) {
        const fn = node.expression.getText(source)
        const first = node.arguments[0]
        if (/(^|\.)t$/.test(fn)) check(first)
        if (fn.endsWith('formatMessage') && first && ts.isObjectLiteralExpression(first))
          check(first.properties.find((p) => p.name?.getText(source) === 'id')?.initializer)
      }
      if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(source) === 'FormattedMessage')
        check(node.attributes.properties.find((p) => p.name?.getText(source) === 'id')?.initializer)
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  assert.ok(checked > 250)
  assert.deepEqual([...missing], [])
})

test('locale changes preserve invitation parameters and do not build nested prefixes', () => {
  for (const locale of agentLanguages) {
    for (const url of ['/user/login', '/:lng/user/login', '/vi-VN/user/login', '/en-US/zh-TW/user/login']) {
      const path = localizedPath(url + '?invite=TEST%2B01&tab=register#step-2', locale)
      assert.equal(path, '/' + locale + '/user/login?invite=TEST%2B01&tab=register#step-2')
    }
    assert.equal(preferredLanguage('/' + locale + '/home', 'en-US', 'vi'), locale)
    assert.equal(preferredLanguage('/home', locale, 'en-US'), locale)
  }
  assert.equal(withoutLanguage('/zh-CN/withdrawal/'), '/withdrawal')
  assert.equal(withoutLanguage('/zh-CN-data/price'), '/zh-CN-data/price')
  assert.equal(browserLanguage('zh-Hans-SG'), 'zh-CN')
  assert.equal(browserLanguage('zh_Hant_HK'), 'zh-TW')
  assert.equal(preferredLanguage('/login', 'unsupported', 'vi'), 'vi-VN')
  assert.equal(preferredLanguage('/login', null, 'en-GB'), 'en-US')
})
test('region names respect explicit labels and have locale-aware fallbacks', () => {
  const row = { abbr: 'cn', nameCn: '中国', nameTw: '中國', nameEn: 'China' }
  assert.equal(localizedCountry(row, 'zh-CN'), '中国')
  assert.equal(localizedCountry(row, 'zh-TW'), '中國')
  assert.equal(localizedCountry(row, 'vi-VN'), 'Trung Quốc')
  assert.equal(localizedCountry({ abbr: '*', nameEn: 'Unmapped' }, 'zh-CN'), 'Unmapped')
  assert.equal(localizedCountry(undefined, 'vi-VN'), '')
})
