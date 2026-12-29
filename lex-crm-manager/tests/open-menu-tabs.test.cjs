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

const { normalizeOpenMenuPath, dedupeOpenMenuList } = loadTS('src/utils/openMenuTabs.ts')
const routes = loadTS('config/routes.ts').default

function flattenRoutes(items) {
  const out = []
  for (const item of items || []) {
    if (item.path) out.push(item)
    if (item.routes) out.push(...flattenRoutes(item.routes))
  }
  return out
}

test('normalizeOpenMenuPath collapses add/edit/clone/view/template sub-routes to parent menu route', () => {
  assert.equal(normalizeOpenMenuPath('/zh-CN/client-groups'), '/client-groups')
  assert.equal(normalizeOpenMenuPath('/zh-CN/client-groups/add'), '/client-groups')
  assert.equal(normalizeOpenMenuPath('/zh-CN/client-groups/edit/12345'), '/client-groups')
  assert.equal(normalizeOpenMenuPath('/quote-sources/list/add'), '/quote-sources/list')
  assert.equal(normalizeOpenMenuPath('/quote-sources/list/edit/99'), '/quote-sources/list')
  assert.equal(normalizeOpenMenuPath('/customer/account/edit/42'), '/customer/account')
  assert.equal(normalizeOpenMenuPath('/account-group/demo/clone'), '/account-group/demo')
  assert.equal(normalizeOpenMenuPath('/account-group/real/edit/7'), '/account-group/real')
  assert.equal(normalizeOpenMenuPath('/receive-payment/resource-manage/add'), '/receive-payment/resource-manage')
  assert.equal(normalizeOpenMenuPath('/payment/deposit-channel/edit/3'), '/payment/deposit-channel')
  assert.equal(normalizeOpenMenuPath('/payment/withdrawal-channel/add'), '/payment/withdrawal-channel')
  assert.equal(normalizeOpenMenuPath('/msg/station-msg/edit-template/8'), '/msg/station-msg')
  assert.equal(normalizeOpenMenuPath('/operations/customer/view/1001?tab=1#top'), '/operations/customer')
  assert.equal(normalizeOpenMenuPath('/zh-CN/user/login'), '')
  assert.equal(normalizeOpenMenuPath('/zh-CN'), '')
  assert.equal(normalizeOpenMenuPath('/404'), '')
})

test('dedupeOpenMenuList heals polluted localStorage entries and keeps first-seen order', () => {
  const polluted = [
    '/client-groups',
    '/client-groups/add',
    '/zh-CN/client-groups/edit/101',
    '/quote-sources/list',
    '/quote-sources/list/edit/5',
    '/customer/account',
    '/customer/account/edit/88',
    '/account-group/demo',
    '/account-group/demo/add',
    '/account-group/real',
    '/account-group/real/clone',
    '/receive-payment/resource-manage',
    '/receive-payment/resource-manage/edit/9',
    '/payment/deposit-channel',
    '/payment/deposit-channel/add',
    '/payment/withdrawal-channel',
    '/payment/withdrawal-channel/edit/2',
    '/user/login',
    ''
  ]

  assert.deepEqual(dedupeOpenMenuList(polluted), [
    '/client-groups',
    '/quote-sources/list',
    '/customer/account',
    '/account-group/demo',
    '/account-group/real',
    '/receive-payment/resource-manage',
    '/payment/deposit-channel',
    '/payment/withdrawal-channel'
  ])
})

test('every hideInMenu admin sub-route in config/routes.ts normalizes to an existing visible route', () => {
  const all = flattenRoutes(routes)
  const visiblePaths = new Set(
    all
      .filter((r) => !r.hideInMenu && r.path && r.path.startsWith('/:lng/'))
      .map((r) => r.path.replace(/^\/:lng/, ''))
  )

  for (const r of all) {
    if (!r.hideInMenu || !r.path || !r.path.startsWith('/:lng/')) continue
    const sample = r.path.replace(/^\/:lng/, '').replace(/:[a-zA-Z0-9_]+/g, '123')
    const normalized = normalizeOpenMenuPath(sample)
    if (!normalized) continue
    assert.ok(visiblePaths.has(normalized), `Expected ${r.path} -> ${normalized} to match a visible menu route`)
  }
})
