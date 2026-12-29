const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ts = require('typescript')

const source = fs.readFileSync(path.resolve(__dirname, '../src/pages/admin/clientGroup/submitForm/groups.ts'), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
})
const api = {}
new Function('exports', outputText)(api)
const options = [
  { id: '12', isSimulate: false },
  { id: '90071992547409931', isSimulate: true }
]

test('a demo-only edit preserves the selected ID and clears both funding channels', () => {
  const selection = api.selectedGroups('90071992547409931', options)
  assert.deepEqual(selection, { realAccountGroupId: [], demoAccountGroupId: ['90071992547409931'] })
  assert.equal(api.hasGroup(selection), true)
  assert.deepEqual(api.groupPayload({ ...selection, payWay: '4', withdrawalWay: '5' }), {
    accountGroupId: '90071992547409931', payWay: '', withdrawalWay: ''
  })
})

test('real and mixed groups retain funding and exact selected IDs', () => {
  for (const accountGroupId of ['12', '12,90071992547409931']) {
    const selection = api.selectedGroups(accountGroupId, options)
    assert.equal(api.hasGroup(selection), true)
    assert.deepEqual(api.groupPayload({ ...selection, payWay: '4', withdrawalWay: '5' }), {
      accountGroupId, payWay: '4', withdrawalWay: '5'
    })
  }
})

test('an empty or missing selection cannot silently grant a real group', () => {
  assert.equal(api.hasGroup({}), false)
  assert.equal(api.hasGroup(api.selectedGroups('', options)), false)
  assert.equal(api.hasGroup(api.selectedGroups('42', options)), false)
})
