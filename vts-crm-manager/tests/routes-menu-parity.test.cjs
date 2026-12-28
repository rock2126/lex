const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const path = require('node:path')
const test = require('node:test')
const ts = require('typescript')

const appRoot = path.resolve(__dirname, '..')

function loadTS(relativePath) {
  const filename = path.resolve(appRoot, relativePath)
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

function resolveComponentFile(componentPath) {
  const base = componentPath.startsWith('@/')
    ? path.join(appRoot, 'src', componentPath.slice(2))
    : path.join(appRoot, 'src/pages', componentPath.replace(/^\.\//, ''))

  const candidates = [
    base,
    `${base}.tsx`,
    `${base}.ts`,
    `${base}.jsx`,
    `${base}.js`,
    path.join(base, 'index.tsx'),
    path.join(base, 'index.ts'),
    path.join(base, 'index.jsx'),
    path.join(base, 'index.js')
  ]

  return candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile())
}

function flattenRoutes(items, parentLocale = 'menu', acc = []) {
  for (const route of items) {
    const localeKey = route.name ? `${parentLocale}.${route.name}` : undefined
    acc.push({ route, parentLocale, localeKey })
    if (Array.isArray(route.routes)) {
      flattenRoutes(route.routes, localeKey || parentLocale, acc)
    }
  }
  return acc
}

const routes = loadTS('config/routes.ts').default
const { groupWorkspaceMenus } = loadTS('src/utils/workspaceMenu.ts')
const zhCN = loadTS('src/locales/zh-CN/menu.ts').default
const enUS = loadTS('src/locales/en-US/menu.ts').default
const zhTW = loadTS('src/locales/zh-TW/menu.ts').default

test('every component path in config/routes.ts resolves to an existing file on disk', () => {
  const flat = flattenRoutes(routes)
  const withComponent = flat.filter(({ route }) => Boolean(route.component))
  assert.ok(withComponent.length >= 90, `Expected >= 90 component routes, got ${withComponent.length}`)

  for (const { route } of withComponent) {
    const resolved = resolveComponentFile(route.component)
    assert.ok(resolved, `Route ${route.path} component ${route.component} does not resolve to an existing file`)
  }
})

test('zero duplicate visible menu names within the same parent and hygiene fixes applied', () => {
  const checkSiblings = (items, scope) => {
    const seen = new Map()
    for (const route of items) {
      if (route.name && !route.hideInMenu) {
        assert.ok(
          !seen.has(route.name),
          `Duplicate visible menu name "${route.name}" under ${scope}: ${seen.get(route.name)} and ${route.path}`
        )
        seen.set(route.name, route.path)
      }
      if (Array.isArray(route.routes)) {
        checkSiblings(route.routes, route.path || scope)
      }
    }
  }
  checkSiblings(routes, 'root')

  const byPath = new Map(flattenRoutes(routes).map(({ route }) => [route.path, route]))
  const hiddenActionRoutes = [
    '/:lng/client-groups/add',
    '/:lng/client-groups/edit/:id',
    '/:lng/msg/email/add-template',
    '/:lng/msg/email/edit-template/:id',
    '/:lng/msg/email/add-channel',
    '/:lng/msg/email/edit-channel/:id',
    '/:lng/msg/station-msg/add-template',
    '/:lng/msg/station-msg/edit-template/:id'
  ]
  for (const routePath of hiddenActionRoutes) {
    const route = byPath.get(routePath)
    assert.ok(route, `Expected route ${routePath} to exist`)
    assert.equal(route.hideInMenu, true, `Expected action/sub-form route ${routePath} to set hideInMenu: true`)
  }

  assert.equal(byPath.get('/:lng/operations/retention')?.name, 'retention')
  assert.equal(byPath.get('/:lng/operations/active-user')?.name, 'active-user')
})

test('all 25 Wave 1 & Wave 2 prototype routes are wired with valid components and canAdmin access', () => {
  const expectedPrototypeRoutes = [
    { path: '/:lng/customer/overview', component: './admin/customer/insights/OverviewPage' },
    { path: '/:lng/customer/distribution', component: './admin/customer/insights/DistributionPage' },
    { path: '/:lng/account-group/overview', component: './admin/accountOverview/Overview' },
    { path: '/:lng/account-group/distribution', component: './admin/accountOverview/Distribution' },
    { path: '/:lng/account-group/open-account-setting', component: './admin/openAccountSetting' },
    { path: '/:lng/order/overview', component: './admin/tradeAnalysis/Overview' },
    { path: '/:lng/order/pending', component: './admin/order/pending' },
    { path: '/:lng/order/analysis', component: './admin/tradeAnalysis/Analysis' },
    { path: '/:lng/quote-sources/sync-history', component: './admin/quoteSource/syncHistory' },
    { path: '/:lng/quote-sources/price-stats', component: './admin/quoteSource/priceStats' },
    { path: '/:lng/sys/leverage', component: './admin/system/leverage' },
    { path: '/:lng/sys/holding-fee', component: './admin/system/holdingFee' },
    { path: '/:lng/sys/gateway', component: './admin/system/gateway' },
    { path: '/:lng/sys/routing', component: './admin/system/routing' },
    { path: '/:lng/sys/automation', component: './admin/system/automation' },
    { path: '/:lng/sys/firewall', component: './admin/system/firewall' },
    { path: '/:lng/msg/sms', component: './admin/message/sms' },
    { path: '/:lng/msg/notification', component: './admin/message/notification' },
    { path: '/:lng/msg/feedback', component: './admin/message/feedback' },
    { path: '/:lng/role', component: './admin/role' },
    { path: '/:lng/settings/api-keys', component: './admin/settings/apiKeys' },
    { path: '/:lng/settings/brand', component: './admin/settings/brand' },
    { path: '/:lng/hot-symbol', component: './admin/hotSymbol' },
    { path: '/:lng/download-center', component: './admin/downloadCenter' },
    { path: '/:lng/prop-config', component: './admin/propConfig' }
  ]

  const byPath = new Map(flattenRoutes(routes).map(({ route }) => [route.path, route]))
  for (const expected of expectedPrototypeRoutes) {
    const route = byPath.get(expected.path)
    assert.ok(route, `Missing prototype route ${expected.path}`)
    assert.equal(route.component, expected.component)
    assert.equal(route.access, 'canAdmin')
    assert.ok(route.name && !route.hideInMenu, `Prototype route ${expected.path} should be visible in menu`)
    assert.ok(route.code, `Prototype route ${expected.path} should declare a menu permission code`)
  }
})

test('every visible menu key has zh-CN, en-US, and zh-TW translations', () => {
  const visible = flattenRoutes(routes).filter(({ route }) => route.name && !route.hideInMenu)
  assert.ok(visible.length > 0)

  for (const { route, localeKey } of visible) {
    assert.ok(
      typeof zhCN[localeKey] === 'string' && zhCN[localeKey].trim().length > 0,
      `Missing zh-CN menu translation for "${localeKey}" (${route.path})`
    )
    assert.ok(
      typeof enUS[localeKey] === 'string' && enUS[localeKey].trim().length > 0,
      `Missing en-US menu translation for "${localeKey}" (${route.path})`
    )
    assert.ok(
      typeof zhTW[localeKey] === 'string' && zhTW[localeKey].trim().length > 0,
      `Missing zh-TW menu translation for "${localeKey}" (${route.path})`
    )
  }
})

test('workspaceMenu groups all new System/More roots cleanly in deterministic order', () => {
  const localizeRoute = (route) => ({
    ...route,
    path: route.path.replace(':lng', 'zh-CN'),
    ...(route.routes ? { routes: route.routes.map(localizeRoute) } : {})
  })
  const visibleRoots = routes.filter((route) => route.name && !route.hideInMenu).map(localizeRoute)
  const grouped = groupWorkspaceMenus(visibleRoots, 'zh-CN')
  const systemGroup = grouped.find((group) => group.name === 'system')
  assert.ok(systemGroup)
  assert.deepEqual(
    systemGroup.children.map((item) => item.code),
    ['sys', 'system-user', 'role', 'msg', 'logs', 'settings', 'version', 'hot-symbol', 'download-center', 'prop-config']
  )
})

test('DownloadCenterPopover is mounted in HeaderActions with navigation to /download-center', () => {
  const headerActionsSrc = fs.readFileSync(path.join(appRoot, 'src/components/Admin/Header/Actions.tsx'), 'utf8')
  assert.match(headerActionsSrc, /import DownloadCenterPopover from '@\/pages\/admin\/downloadCenter\/DownloadCenterPopover'/)
  assert.match(headerActionsSrc, /<DownloadCenterPopover\b/)
  assert.match(headerActionsSrc, /onOpenFullCenter=\{\(\) => push\('\/download-center'\)\}/)
})
