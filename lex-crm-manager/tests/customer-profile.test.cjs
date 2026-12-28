const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const helpers = {}
const js = ts.transpileModule(fs.readFileSync('src/pages/admin/customer/list/profile.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true }
}).outputText
new Function('exports', 'require', js)(helpers, require)

test('selected JSON contains display fields only, keeping long IDs intact', () => {
  const row = {
    id: '9007199254740993999',
    closureId: '77',
    kycAuth: [{ firstName: 'Alex', lastName: 'Smith', identificationCode: 'hidden' }],
    userInfo: { phone: '123*4567', status: 1, password: 'hidden' },
    profile: { tags: ['活跃', 'custom'], wechat: 'hidden' },
    address: 'hidden'
  }
  const data = JSON.parse(JSON.stringify(helpers.exportRows([row])))
  assert.deepEqual(data, [{ id: row.id, name: 'Alex Smith', phone: '123*4567', status: 2, tags: ['活跃', 'custom'] }])
})

test('balances retain precision, split currencies and exclude demo accounts', () => {
  assert.equal(
    helpers.balances([
      { money: '9007199254740993.50', currencyUnit: 'USD' },
      { money: '0.01', currencyUnit: 'USD' },
      { money: '9.00', currencyUnit: 'EUR' },
      { money: '500', currencyUnit: 'EUR', isSimulate: true }
    ]),
    '9007199254740993.51 USD / 9.00 EUR'
  )
})

test('single profile import never sets identifiers, status, passwords or masked contacts', () => {
  const source = JSON.stringify([
    { id: '5', status: 0, password: 'hidden', name: 'Alex', phone: '123*4567', email: 'a**x@example.test', tags: ['custom'] }
  ])
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.importDraft(source))), { realName: 'Alex', profile: { tags: ['custom'] } })
  assert.equal(helpers.importDraft('[{},{}]'), undefined)
  assert.equal(helpers.importDraft('{"name":"Alex","tags":[null]}'), undefined)
})
