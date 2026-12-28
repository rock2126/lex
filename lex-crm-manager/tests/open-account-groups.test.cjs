const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ts = require('typescript')

function loadGroups(getAccountGroupPageList) {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/services/api/tradeCore/openAccountSetting/index.ts'), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  })
  const api = {}
  new Function('exports', 'require', outputText)(api, (name) => {
    if (name.endsWith('/accountGroup')) return { getAccountGroupPageList }
    if (name === '@/utils/request') return { request: (url) => assert.fail('Unexpected direct request to ' + url) }
    throw Error(name)
  })
  return api.getOpeningGroups()
}

test('opening settings list real and demo groups across pages without a selected customer', async () => {
  const rows = [
    { id: '90071992547409931', groupCode: 'real', currencyUnit: 'EUR', isSimulate: false, status: 'ENABLE' },
    { id: '90071992547409932', groupCode: 'demo', currencyUnit: 'USD', isSimulate: true, status: 'DISABLED', defaultDeposit: '0' }
  ]
  const result = await loadGroups(async ({ current }) => ({
    success: true,
    data: { current, pages: 2, records: [rows[current - 1]] }
  }))
  assert.ok(result.success)
  assert.deepEqual(
    result.data.map((g) => [g.id, g.groupCode, g.currency, g.isSimulate, g.enabled]),
    [
      ['90071992547409931', 'real', 'EUR', false, true],
      ['90071992547409932', 'demo', 'USD', true, false]
    ]
  )
  assert.equal(result.data[1].defaultDeposit, '0')
})

test('a failed page does not expose a partial group list', async () => {
  const result = await loadGroups(async ({ current }) =>
    current === 1 ? { success: true, data: { pages: 2, records: [{ id: '1', groupCode: 'first' }] } } : { success: false, code: 403 }
  )
  assert.equal(result.success, false)
  assert.deepEqual(result.data, [])
})
