const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const test = require('node:test')
const ts = require('typescript')

function loadTS(file) {
  const filename = path.resolve(__dirname, '..', file)
  const mod = new Module(filename, module)
  mod.paths = module.paths
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS }
    }).outputText,
    filename
  )
  return mod.exports
}

const { buildMessageSubscribeTopics, buildSymbolSubscribeTopic } = loadTS('src/utils/wsSubscribeTopics.ts')

test('buildMessageSubscribeTopics omits empty/undefined IDs and splits comma-separated multi-IDs', () => {
  assert.deepEqual(
    buildMessageSubscribeTopics({
      tenant_id: '000000',
      user_id: '1123598821738675201',
      role_id: '101, 102, 101, , undefined',
      dept_id: '',
      post_id: undefined
    }),
    [
      '/000000/public/1',
      '/000000/role/101',
      '/000000/role/102',
      '/000000/user/1123598821738675201'
    ]
  )

  assert.deepEqual(
    buildMessageSubscribeTopics({
      user_id: '42',
      role_id: 'null',
      dept_id: '201,202',
      post_id: '301'
    }),
    ['/000000/public/1', '/000000/dept/201', '/000000/dept/202', '/000000/post/301', '/000000/user/42']
  )

  assert.deepEqual(buildMessageSubscribeTopics({ user_id: undefined, role_id: '101' }), [])
})

test('buildSymbolSubscribeTopic skips symbols missing both accountGroupId and quoteSourceCode', () => {
  assert.equal(buildSymbolSubscribeTopic('depth', { symbol: 'EURUSD', accountGroupId: '1' }), '/000000/depth/EURUSD/1')
  assert.equal(buildSymbolSubscribeTopic('symbol', { symbol: 'EURUSD', quoteSourceCode: 'mt5' }), '/000000/symbol/mt5/EURUSD')
  assert.equal(buildSymbolSubscribeTopic('depth', { symbol: 'EURUSD' }), '')
  assert.equal(buildSymbolSubscribeTopic('symbol', { symbol: '', quoteSourceCode: 'mt5' }), '')
})
