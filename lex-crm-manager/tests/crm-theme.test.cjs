const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const { ConfigProvider, Pagination, Tabs, Tag, theme } = require('antd')
const { createElement } = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const postcss = require('postcss')
const ts = require('typescript')

require('ts-node').register({ transpileOnly: true, skipProject: true, compilerOptions: { module: 'commonjs', esModuleInterop: true } })

const tailwind = require('tailwindcss/resolveConfig')({ theme: require('../src/theme/theme.tailwind').default }).theme
const { cssVars } = require('../src/theme/theme.config')
const { workspace, workspaceDark, workspaceTokens } = require('../src/theme/workspace')
const palettes = postcss.parse(cssVars).nodes.map((rule) => Object.fromEntries(rule.nodes.map(({ prop, value }) => [prop, value])))

function luminance(hex) {
  assert.match(hex, /^#[a-f\d]{6}$/i)
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((part) => parseInt(part, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function readable(foreground, background) {
  const a = luminance(foreground)
  const b = luminance(background)
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  assert.ok(ratio >= 4.5, `${foreground} on ${background} has contrast ${ratio.toFixed(2)}:1`)
}

for (const [mode, vars, config, algorithm] of [
  ['light', palettes[0], require('../src/theme/theme.antd').default, theme.defaultAlgorithm],
  ['dark', palettes[1], require('../src/theme/theme.antd.dark').default, theme.darkAlgorithm]
]) {
  const token = theme.getDesignToken({ ...config, algorithm: [algorithm, theme.compactAlgorithm] })

  test(`${mode} workspace header follows the navigation theme and keeps its actions readable`, () => {
    const { header, sider } = workspaceTokens(mode === 'dark' ? workspaceDark : workspace)
    const background = header.colorBgHeader
    if (mode === 'light') assert.equal(background, sider.colorMenuBackground)
    assert.ok(mode === 'light' ? luminance(background) > 0.9 : luminance(background) < 0.1)
    for (const key of ['colorHeaderTitle', 'colorTextMenu', 'colorTextMenuSelected', 'colorTextRightActionsItem']) {
      readable(header[key], background)
    }
    for (const key of ['--color-text-primary', '--color-text-secondary', '--color-text-weak']) readable(vars[key], background)
  })

  test(`${mode} labels, metrics and links remain readable on panels and dialogs`, () => {
    const resolve = (color) => color.replace(/^var\((--[\w-]+)(?:,.*?)?\)$/, (_, name) => vars[name])
    for (const surface of [vars['--crm-surface'], resolve(tailwind.backgroundColor.subtle)]) {
      for (const tone of [400, 500, 600, 700]) readable(resolve(tailwind.textColor.gray[tone]), surface)
      for (const role of ['text-primary', 'text-secondary', 'text-weak', 'green', 'red', 'yellow', 'blue']) {
        readable(vars[`--color-${role}`], surface)
      }
      for (const key of ['colorPrimary', 'colorLink', 'colorTextPlaceholder']) readable(token[key], surface)
    }
    const text = { ...token, ...config.components.Typography }
    for (const key of ['colorSuccessText', 'colorWarningText', 'colorErrorText']) readable(text[key], vars['--crm-surface'])
    if (mode === 'dark')
      readable(config.components.Button.defaultHoverColor || config.components.Button.colorPrimaryHover, vars['--crm-surface'])
    readable('#ffffff', vars['--btn-primary'])
    readable('#ffffff', config.components.Button.colorPrimary || token.colorPrimary)
  })

  test(`${mode} status tags have readable text on their tinted backgrounds`, () => {
    const tag = { ...token, ...config.components.Tag }
    for (const status of ['Success', 'Error', 'Warning', 'Info']) readable(tag[`color${status}`], tag[`color${status}Bg`])
    for (const preset of ['blue', 'green', 'red', 'orange', 'gold', 'yellow', 'lime', 'cyan', 'volcano', 'geekblue', 'purple']) {
      readable(tag[`${preset}7`], tag[`${preset}1`])
    }
  })
}

test('light and dark tags, tabs and pagination stay isolated under the layout theme', () => {
  const js = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src/context/themeProvider.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
  }).outputText
  const provider = {}
  let mode = 'light'
  const imports = {
    '@/components/Base/BubbleSpinner': () => null,
    '@/theme/theme.antd': require('../src/theme/theme.antd'),
    '@/theme/theme.antd.dark': require('../src/theme/theme.antd.dark'),
    '@/utils/antdWave': {},
    '@/utils/storage': { STORAGE_GET_THEME: () => mode }
  }
  new Function('exports', 'require', js)(provider, (id) => imports[id] ?? require(id))
  const render = (next) => {
    mode = next
    const view = createElement(
      ConfigProvider,
      { theme: { token: { colorPrimary: next === 'dark' ? '#93c5fd' : '#2563eb' } } },
      createElement(Tag, { color: 'geekblue' }, 'Log'),
      createElement(Tabs, {
        items: [
          { key: 'one', label: 'First' },
          { key: 'two', label: 'Second' }
        ]
      }),
      createElement(Pagination, { total: 40 })
    )
    const html = renderToStaticMarkup(createElement(provider.ThemeProvider, null, view))
    return ['ant-tag', 'ant-tabs', 'ant-pagination'].map((name) => {
      const classes = html.match(new RegExp('class="(' + name + ' [^"]*)"'))?.[1]
      const styles = classes?.split(/\s+/)
      const scope = styles?.find((item) => item.startsWith('css-var-')) ?? styles?.find((item) => item.startsWith('css-'))
      assert.ok(scope, name)
      return scope
    })
  }
  const light = render('light')
  const dark = render('dark')
  assert.deepEqual(render('light'), light)
  for (const scope of light) assert.ok(!dark.includes(scope), `shared scope ${scope}`)
})

test('CRM labels and help text omit the release marker', () => {
  const marker = /v2\.1\.0(?!\d)/i
  const visible = []
  for (const dir of ['pages/admin', 'components/Admin', 'locales']) {
    const root = path.resolve(__dirname, '../src', dir)
    for (const file of fs.readdirSync(root, { recursive: true })) {
      if (!/\.tsx?$/.test(file)) continue
      const source = fs.readFileSync(path.join(root, file), 'utf8')
      if (!marker.test(source)) continue
      const visit = (node) => {
        if ((ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateLiteralToken(node)) && marker.test(node.text)) {
          visible.push(file)
        }
        ts.forEachChild(node, visit)
      }
      visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest))
    }
  }
  assert.deepEqual(visible, [])
})

test('brand preview keeps labels readable on custom swatches', () => {
  const { previewLabelColor } = require('../src/pages/admin/settings/brand/model')
  for (const bg of ['#4096ff', '#000000', '#ffffff', '#1862dc', '#848484']) readable(previewLabelColor(bg), bg)
  assert.equal(previewLabelColor('#fff'), '#000000')
  assert.equal(previewLabelColor('#123'), '#ffffff')
})
