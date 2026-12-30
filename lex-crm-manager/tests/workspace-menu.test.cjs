const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const test = require('node:test')
const ts = require('typescript')
const { transformRoute, getMatchMenu } = require('@umijs/route-utils')

function loadTS(file, mocks = {}) {
  const filename = path.resolve(__dirname, '..', file)
  const mod = new Module(filename, module)
  mod.paths = module.paths
  mod.require = (id) => mocks[id] || require(id)
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS }
    }).outputText,
    filename
  )
  return mod.exports
}

const { groupWorkspaceMenus } = loadTS('src/utils/workspaceMenu.ts')
const { getMenuIconName, menuPresentation } = loadTS('src/utils/menuPresentation.ts')
const { getMenuData } = loadTS('src/utils/menu.ts', {
  './navigator': {
    getPathname: (path) => path,
    replacePathnameLng: (path, lng) => `/${lng}${path.replace(/^\/(?:zh-CN|zh-TW|en-US)\//, '/')}`
  }
})
const routes = loadTS('config/routes.ts').default
const serverMenus = (items) =>
  items
    .filter((r) => r.code)
    .map(({ code, name, path, routes }) => ({
      code,
      alias: name,
      path: path.replace('/:lng', ''),
      children: serverMenus(routes || [])
    }))
const visiblePages = (items) => items.filter((r) => r.name && !r.hideInMenu).flatMap((r) => (r.routes ? visiblePages(r.routes) : [r]))
const pages = (groups) => groups.flatMap((group) => group.children || [group])
const navigation = (menus, lng = 'zh-CN') => groupWorkspaceMenus(getMenuData(menus, routes, lng), lng)

test('initial layout and runtime use the same light workspace palette', () => {
  const theme = loadTS('src/theme/workspace.ts')
  const settings = loadTS('config/defaultSettings.ts', {
    '../src/constants': { ICONFONT_URL: '' },
    '../src/theme/theme.config': { colorBrandPrimary: theme.workspace.textSelected },
    '../src/theme/workspace': theme
  }).default
  assert.equal(settings.navTheme, 'light')
  assert.deepEqual(settings.token, theme.workspaceTokens(theme.workspace))
})

test('full access shows the support desk as a workspace with one authorized route', () => {
  const groups = navigation(serverMenus(routes).reverse())
  const labels = loadTS('src/locales/zh-CN/menu.ts').default
  assert.deepEqual(
    groups.map((group) => labels[group.locale]),
    [
      '客户管理',
      '交易账户',
      '订单与持仓',
      '品种与行情',
      '交易规则',
      '网关与路由',
      '风险监控',
      '跟单交易',
      '代理管理',
      '出入金',
      '支付渠道',
      '资金报表',
      '运营分析',
      '消息与反馈',
      '平台设置',
      '用户与权限',
      '日志与审计',
      '客服工作台'
    ]
  )
  for (const group of groups) {
    assert.ok(menuPresentation[group.path.replace('/zh-CN', '')], group.path)
    assert.ok(group.children.length > 0)
  }
  const support = groups.at(-1)
  assert.equal(support.path, '/zh-CN/workspace/support')
  assert.deepEqual(
    support.children.map((item) => item.code),
    ['msg:im-desk']
  )
  assert.equal(new Set(groups.map((group) => getMenuIconName(group.path))).size, groups.length)
})

for (const lng of ['zh-CN', 'zh-TW', 'en-US']) {
  test(`${lng} shows every real page once with its original locale, tab label and matching parent`, () => {
    const labels = loadTS(`src/locales/${lng}/menu.ts`).default
    const groups = navigation(serverMenus(routes), lng)
    const expected = visiblePages(routes)
      .map((r) => r.path.replace(':lng', lng))
      .sort()
    assert.deepEqual(
      pages(groups)
        .map((page) => page.path)
        .sort(),
      expected
    )
    const { menuData } = transformRoute(groups, true, ({ id }) => labels[id], true)
    for (const group of menuData) {
      assert.ok(labels[group.locale], group.locale)
      for (const page of group.children || [group]) {
        assert.equal(page.children, undefined)
        const tabId = page.path.replace(`/${lng}/`, 'menu.').replaceAll('/', '.')
        assert.ok(labels[page.locale], page.locale)
        assert.equal(page.name, labels[tabId], page.path)
        const matched = getMatchMenu(page.path, menuData, true)
        assert.deepEqual(
          matched.map((item) => item.key),
          group === page ? [page.path] : [group.path, page.path]
        )
      }
    }
    const byCode = (code) => pages(menuData).find((page) => page.code === code).name
    assert.notEqual(byCode('customer:position'), byCode('order:position'))
    assert.notEqual(byCode('customer:pending'), byCode('order:pending'))
    assert.ok(['客户交易排行', '客戶交易排行', 'Client Trading Rankings'].includes(byCode('operations:user-rank')))
    assert.ok(['模拟账户组', '模擬帳戶組', 'Demo Account Groups'].includes(byCode('account-group:demo')))
    assert.ok(['真实账户组', '真實帳戶組', 'Live Account Groups'].includes(byCode('account-group:real')))
  })
}

test('restricted roles only see granted pages, ordered independently of server order, without changing cached permissions', () => {
  const menus = [
    { code: 'msg', path: '/msg', children: [{ code: 'msg:im-desk', path: '/msg/im-desk' }] },
    {
      code: 'customer',
      path: '/customer',
      children: [
        { code: 'customer:account:edit', path: '/customer/account/edit/:id' },
        { code: 'customer:overview', path: '/customer/overview', disabled: true },
        { code: 'customer:pending', path: '/customer/pending', hideInMenu: true }
      ]
    },
    { code: 'account-group', path: '/account-group', children: [] },
    { code: 'logs', path: '/logs', hideInMenu: true, children: [{ code: 'logs:sms', path: '/logs/sms' }] },
    { code: 'unregistered', path: '/unregistered' },
    {
      code: 'payment',
      path: '/payment',
      routes: [
        { code: 'payment:withdrawal-approve', path: '/zh-CN/payment/withdrawal-approve' },
        { code: 'payment:deposit-order', path: '/:lng/payment/deposit-order' },
        { code: 'payment:deposit-order', path: '/:lng/payment/deposit-order' }
      ]
    }
  ]
  const before = structuredClone(menus)
  const groups = navigation(menus, 'en-US')
  assert.deepEqual(
    groups.map((g) => g.path),
    ['/en-US/workspace/cashier', '/en-US/workspace/support']
  )
  assert.deepEqual(
    pages(groups).map((p) => p.path),
    ['/en-US/payment/deposit-order', '/en-US/payment/withdrawal-approve', '/en-US/msg/im-desk']
  )
  assert.deepEqual(menus, before)
  assert.deepEqual(navigation([]), [])
})

test('detail links match the correct task even when sibling pages moved to different groups', () => {
  const { menuData } = transformRoute(navigation(serverMenus(routes)), true, ({ id }) => id, true)
  const match = (path) => getMatchMenu('/zh-CN/' + path, menuData, true).map((m) => m.key)
  assert.deepEqual(match('customer/account/edit/7'), ['/zh-CN/workspace/accounts', '/zh-CN/customer/account'])
  assert.deepEqual(match('operations/customer/view/7'), ['/zh-CN/workspace/clients', '/zh-CN/operations/customer'])
  assert.deepEqual(match('msg/email/edit-template/7'), ['/zh-CN/workspace/messages', '/zh-CN/msg/email'])
  assert.deepEqual(match('operations/user-rank'), ['/zh-CN/workspace/analytics', '/zh-CN/operations/user-rank'])
})

test('new permitted pages keep their original locale in the fallback group, hidden children stay hidden', () => {
  const future = { code: 'future', path: '/:lng/future', name: 'future' }
  const menus = [{ ...future, locale: 'custom.future', hideChildrenInMenu: true, children: [{ code: 'role', path: '/role' }] }]
  const groups = groupWorkspaceMenus(getMenuData(menus, [...routes, future], 'zh-TW'), 'zh-TW')
  assert.deepEqual(
    groups.map((g) => g.path),
    ['/zh-TW/workspace/more']
  )
  assert.deepEqual(
    pages(groups).map((p) => p.locale),
    ['custom.future']
  )
  assert.equal(pages(groups)[0].path, '/zh-TW/future')
})

test('all visible menu routes have a business-specific icon, including template edit pages', () => {
  const walk = (items) =>
    items.forEach((route) => {
      if (route.name && !route.hideInMenu) {
        const normalized = route.path.replace('/:lng', '').replace(/\/:id$/, '')
        assert.ok(menuPresentation[normalized], `Missing icon for ${route.path}`)
      }
      walk(route.routes || [])
    })
  walk(routes)
})

test('detail pages inherit their page icons across languages', () => {
  assert.equal(getMenuIconName('/zh-CN/operations/customer/view/1001'), 'ContactsOutlined')
  assert.equal(getMenuIconName('/en-US/customer/account/edit/101?tab=info'), 'IdcardOutlined')
  assert.equal(getMenuIconName('/zh-TW/operations/user-rank'), 'TrophyOutlined')
  assert.notEqual(getMenuIconName('/payment/withdrawal-approve'), getMenuIconName('/payment/platform-report'))
})

const support = loadTS('src/utils/supportNavigation.ts', {
  '../../../packages/im/teams': loadTS('../packages/im/teams.ts')
})
const onlySupport = [{ code: 'msg', path: '/msg', children: [{ code: 'msg:im-desk', path: '/msg/im-desk' }] }]
const supportGroup = (locale, supervisor, counts, active) =>
  support.supportMenu(navigation(onlySupport, locale), locale, supervisor, counts, active)[0]

test('support dropdown preserves the prototype order, zero counts and one native desk route', () => {
  const group = supportGroup('zh-CN', true, { all: 3, teams: [{ name: 'trading', active: 3 }] })
  assert.deepEqual(
    group.children.map((item) => item.name),
    [
      '收件箱',
      '全部会话',
      '我的会话',
      '待分配',
      '待回复',
      '提及我的',
      '已暂缓',
      '已解决',
      '团队收件箱',
      '资金支持组',
      '交易支持组',
      '综合客服组',
      '账户审核组',
      '客户联系人',
      '实时监控',
      'AI 与知识库',
      '团队与设置',
      '客户视角'
    ]
  )
  assert.deepEqual(
    group.children.filter((item) => item.disabled).map((item) => item.name),
    ['收件箱', '团队收件箱']
  )
  const teams = group.children.filter((item) => item.supportLink.kind === 'team')
  assert.deepEqual(
    teams.map((item) => item.supportLink.count),
    [0, 3, 0, 0]
  )
  assert.deepEqual(
    teams.map((item) => item.supportLink.color),
    ['blue', 'purple', 'green', 'orange']
  )
  assert.equal(new Set(group.children.map((item) => item.key)).size, group.children.length)
  for (const item of group.children.filter((item) => !item.disabled)) {
    const url = new URL(item.path, 'https://crm.test')
    assert.equal(url.pathname, '/zh-CN/msg/im-desk')
    assert.equal(support.selectedDeskKey(url.pathname, support.readDeskTarget(url.search, true)), item.key)
  }
})
test('restricted users do not acquire a support workspace or supervisor-only tools through a query', () => {
  for (const entry of [{ disabled: true }, { hideInMenu: true }, { code: 'ungranted' }]) {
    const restricted = [{ ...onlySupport[0], children: [{ ...onlySupport[0].children[0], ...entry }] }]
    assert.deepEqual(support.supportMenu(navigation(restricted), 'zh-CN', true), [])
  }
  const group = supportGroup('en-US', false)
  const kinds = group.children.map((item) => item.supportLink.kind)
  for (const kind of ['settings', 'monitor', 'overdue', 'rated']) {
    assert.ok(!kinds.includes(kind))
    assert.equal(support.readDeskTarget('?view=' + kind, false).view, 'all')
  }
  assert.ok(kinds.includes('knowledge') && kinds.includes('contacts'))
  assert.equal(support.selectedDeskKey('/en-US/msg/im-desk', { view: 'overdue' }), '/en-US/msg/im-desk?view=monitor')
})
test('team scope round-trips custom names and keeps preview and unrelated parameters out of tabs', () => {
  const team = 'VIP + 专线 & 24/7'
  const target = { view: 'all', team, preview: true }
  for (const locale of ['zh-CN', 'zh-TW', 'en-US']) {
    const path = '/' + locale + support.supportPath
    const group = supportGroup(locale, true, { teams: [{ name: team, active: 1 }] }, target)
    const item = group.children.find((item) => item.name === team)
    assert.equal(item.supportLink.count, 1)
    const preview = group.children.find((item) => item.supportLink.kind === 'preview')
    const query = new URL(preview.path, 'https://crm.test').search
    assert.deepEqual(support.readDeskTarget(query, true), target)
    assert.equal(support.supportTabUrl(query + '&unrelated=1'), item.path.slice(1 + locale.length))
  }
  assert.equal(support.readDeskTarget('?team=a%00b', true).team, undefined)
  assert.equal(support.readDeskTarget('?view=history&team=deposit', true).team, undefined)
})
test('all desktop translations share keys and named placeholders', () => {
  const cn = loadTS('src/locales/zh-CN/support.ts').default
  const params = (text) => [...text.matchAll(/\{(\w+)(?=\}|,\s*plural,)/g)].map((match) => match[1]).sort()
  for (const locale of ['zh-TW', 'en-US']) {
    const messages = loadTS('src/locales/' + locale + '/support.ts').default
    assert.deepEqual(Object.keys(cn).sort(), Object.keys(messages).sort())
    for (const [id, copy] of Object.entries(messages)) {
      assert.ok(copy.trim(), id)
      assert.deepEqual(params(copy), params(cn[id]), id)
      if (locale === 'en-US') assert.doesNotMatch(copy, /\p{Script=Han}/u, id)
    }
  }
})
