const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

function renderLogin(pending, checkGoogleCode) {
  let input
  const mocks = {
    '@umijs/max': {
      useIntl: () => ({ formatMessage: ({ id }) => id }),
      useModel: () => ({}),
      useSearchParams: () => [new URLSearchParams()],
      FormattedMessage: () => null
    },
    '@/utils/platformAsset': { platformAssetUrl: (path) => path },
    '@/context/themeProvider': { useTheme: () => ({}) },
    '@/env': { getEnv: () => ({}) },
    '@/hooks/useAuthenticator': () => ({ isBindGoogleAuth: pending }),
    '@/services/api/crm/manager': { checkGoogleCode },
    '@/components/Base/CodeInput': (props) => {
      input = props
      return React.createElement('input', { id: 'otp' })
    },
    './LanguageSelect': () => null
  }
  function load(page) {
    const js = ts.transpileModule(fs.readFileSync(`src/pages/user/login/${page}.tsx`, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
    }).outputText
    const exports = {}
    new Function('exports', 'require', js)(exports, (id) => mocks[id] ?? (id.startsWith('@/') || id.startsWith('.') ? {} : require(id)))
    return exports.default
  }
  mocks['./GoogleAuth'] = load('GoogleAuth')
  const html = renderToStaticMarkup(React.createElement(load('index')))
  return { html, input }
}

test('Enter in the OTP view cannot submit the password form', () => {
  const { html } = renderLogin(true)
  assert.match(html, /id="otp"/)
  assert.doesNotMatch(html, /<form\b/)
  assert.match(renderLogin(false).html, /type="password"/)
})

test('only a six-digit code is sent once while verification is pending and a retry is allowed', async () => {
  const calls = []
  const { input } = renderLogin(true, async ({ googleCode }) => {
    calls.push(googleCode)
    return { success: false }
  })
  await input.onChange('12345')
  await input.onChange('12345x')
  assert.deepEqual(calls, [])
  await Promise.all([input.onChange('012345'), input.onChange('012345')])
  assert.deepEqual(calls, ['012345'])
  await input.onChange('123456')
  assert.deepEqual(calls, ['012345', '123456'])
})
