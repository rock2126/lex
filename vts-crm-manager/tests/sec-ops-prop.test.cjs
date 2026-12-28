const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const moduleCache = new Map()

function loadTsModule(relPath) {
  const fullPath = path.resolve(__dirname, '..', relPath)
  if (moduleCache.has(fullPath)) {
    return moduleCache.get(fullPath)
  }
  const source = fs.readFileSync(fullPath, 'utf8')
  const { outputText } = ts.transpileModule(source, {
    fileName: fullPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    }
  })
  const mod = { exports: {} }
  moduleCache.set(fullPath, mod.exports)

  const customRequire = (specifier) => {
    if (specifier === '@/utils/wildcard') {
      return loadTsModule('src/utils/wildcard.ts')
    }
    if (specifier.startsWith('@/')) {
      const candidate = `src/${specifier.slice(2)}.ts`
      if (fs.existsSync(path.resolve(__dirname, '..', candidate))) {
        return loadTsModule(candidate)
      }
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const baseDir = path.dirname(fullPath)
      const resolved = path.resolve(baseDir, `${specifier}.ts`)
      if (fs.existsSync(resolved)) {
        return loadTsModule(path.relative(path.resolve(__dirname, '..'), resolved))
      }
    }
    return require(specifier)
  }

  const fn = new Function('exports', 'require', 'module', outputText)
  fn(mod.exports, customRequire, mod)
  moduleCache.set(fullPath, mod.exports)
  return mod.exports
}

const firewallModel = loadTsModule('src/pages/admin/system/firewall/model.ts')
const apiKeyModel = loadTsModule('src/pages/admin/settings/apiKeys/model.ts')
const brandModel = loadTsModule('src/pages/admin/settings/brand/model.ts')
const downloadModel = loadTsModule('src/pages/admin/downloadCenter/model.ts')
const propModel = loadTsModule('src/pages/admin/propConfig/model.ts')

// ============================================================
// 1. Firewall: IPv4 / CIDR / Last-Octet Range Validation
// ============================================================
test('firewall: validates single IPv4, CIDR, and last-octet range expressions', () => {
  const single = firewallModel.validateFirewallIpExpression('203.0.113.42')
  assert.equal(single.valid, true)
  assert.equal(single.normalized, '203.0.113.42')
  assert.equal(firewallModel.isIpMatchingExpression('203.0.113.42', '203.0.113.42'), true)
  assert.equal(firewallModel.isIpMatchingExpression('203.0.113.43', '203.0.113.42'), false)

  const cidr = firewallModel.validateFirewallIpExpression('192.168.1.0/24')
  assert.equal(cidr.valid, true)
  assert.equal(firewallModel.isIpMatchingExpression('192.168.1.1', '192.168.1.0/24'), true)
  assert.equal(firewallModel.isIpMatchingExpression('192.168.1.255', '192.168.1.0/24'), true)
  assert.equal(firewallModel.isIpMatchingExpression('192.168.2.1', '192.168.1.0/24'), false)

  const range = firewallModel.validateFirewallIpExpression('10.20.30.10-50')
  assert.equal(range.valid, true)
  assert.equal(firewallModel.isIpMatchingExpression('10.20.30.10', '10.20.30.10-50'), true)
  assert.equal(firewallModel.isIpMatchingExpression('10.20.30.33', '10.20.30.10-50'), true)
  assert.equal(firewallModel.isIpMatchingExpression('10.20.30.51', '10.20.30.10-50'), false)

  // Reject invalid expressions
  assert.equal(firewallModel.validateFirewallIpExpression('').valid, false)
  assert.equal(firewallModel.validateFirewallIpExpression('192.168.1.256').valid, false)
  assert.equal(firewallModel.validateFirewallIpExpression('192.168.01.1').valid, false)
  assert.equal(firewallModel.validateFirewallIpExpression('192.168.1.0/33').valid, false)
  assert.equal(firewallModel.validateFirewallIpExpression('192.168.1.50-10').valid, false)
  assert.equal(firewallModel.validateFirewallIpExpression('192.168.1.50-50').valid, false)
  assert.equal(firewallModel.validateFirewallIpExpression('192.168.1-2.10').valid, false)
})

// ============================================================
// 2. Firewall: Self-IP Lockout Guard & Precedence
// ============================================================
test('firewall: self-IP lockout guard enforces ALWAYS_ALLOW > DENY > ALLOW whitelist', () => {
  const adminIp = '198.51.100.25'

  // Direct DENY on ADMIN scope locks out admin
  const denySelf = firewallModel.simulateRuleCandidateLockout(adminIp, [], {
    action: 'DENY',
    scope: 'ADMIN',
    ipExpression: '198.51.100.0/24',
    enabled: true
  })
  assert.equal(denySelf.lockedOut, true)
  assert.equal(denySelf.matchedAction, 'DENY')

  // CLIENT-only DENY does NOT lock out admin
  const denyClientOnly = firewallModel.simulateRuleCandidateLockout(adminIp, [], {
    action: 'DENY',
    scope: 'CLIENT',
    ipExpression: '198.51.100.0/24',
    enabled: true
  })
  assert.equal(denyClientOnly.lockedOut, false)

  // ALWAYS_ALLOW overrides DENY
  const withAlwaysAllow = firewallModel.checkSelfIpLockout(adminIp, [
    {
      id: '1',
      action: 'DENY',
      scope: 'ALL',
      ipExpression: '198.51.100.0/24',
      status: 'ACTIVE',
      enabled: true
    },
    {
      id: '2',
      action: 'ALWAYS_ALLOW',
      scope: 'ADMIN',
      ipExpression: '198.51.100.25',
      status: 'ACTIVE',
      enabled: true
    }
  ])
  assert.equal(withAlwaysAllow.lockedOut, false)
  assert.equal(withAlwaysAllow.matchedAction, 'ALWAYS_ALLOW')

  // Introducing an ALLOW rule for another IP without covering current IP locks out admin
  const narrowAllow = firewallModel.simulateRuleCandidateLockout(adminIp, [], {
    action: 'ALLOW',
    scope: 'ADMIN',
    ipExpression: '203.0.113.10',
    enabled: true
  })
  assert.equal(narrowAllow.lockedOut, true)

  // PENDING_DELETE rules are excluded when evaluating post-apply lockout
  const deletingOwnAllow = firewallModel.checkSelfIpLockout(adminIp, [
    {
      id: '10',
      action: 'ALLOW',
      scope: 'ADMIN',
      ipExpression: '198.51.100.25',
      status: 'PENDING_DELETE',
      enabled: true
    },
    {
      id: '11',
      action: 'ALLOW',
      scope: 'ADMIN',
      ipExpression: '203.0.113.10',
      status: 'ACTIVE',
      enabled: true
    }
  ])
  assert.equal(deletingOwnAllow.lockedOut, true)
  assert.equal(
    firewallModel.countPendingFirewallChanges([
      { id: '1', action: 'ALLOW', scope: 'ADMIN', ipExpression: '1.1.1.1', status: 'ACTIVE', enabled: true },
      { id: '2', action: 'DENY', scope: 'CLIENT', ipExpression: '2.2.2.2', status: 'PENDING_ADD', enabled: true },
      { id: '3', action: 'DENY', scope: 'CLIENT', ipExpression: '3.3.3.3', status: 'PENDING_DELETE', enabled: true }
    ]),
    2
  )
})

// ============================================================
// 3. Manager API Key: CIDR, Wildcard Scope, Webhook & Permissions
// ============================================================
test('apiKeys: validates CIDR IP whitelist, wildcard scopes, webhook URLs, and action permissions', () => {
  // CIDR whitelist
  assert.equal(apiKeyModel.validateApiKeyIpWhitelist('192.168.0.1/24\n203.0.113.10').valid, true)
  assert.equal(apiKeyModel.validateApiKeyIpWhitelist('').valid, true)
  const badCidr = apiKeyModel.validateApiKeyIpWhitelist('192.168.0.1/24, 999.1.1.1/24, 10.0.0.1/40')
  assert.equal(badCidr.valid, false)
  assert.deepEqual(badCidr.invalidItems, ['999.1.1.1/24', '10.0.0.1/40'])

  // Wildcard scopes (uses shared src/utils/wildcard.ts)
  assert.equal(apiKeyModel.validateApiKeyScopeExpression('Real/*, !Real/VIP/*', '账户组').valid, true)
  assert.equal(apiKeyModel.validateApiKeyScopeExpression('', '账户组').valid, false)
  assert.equal(apiKeyModel.validateApiKeyScopeExpression('!!Real/*', '账户组').valid, false)

  // Webhook URL validation
  assert.equal(apiKeyModel.validateApiKeyWebhookUrl('').valid, true)
  assert.equal(apiKeyModel.validateApiKeyWebhookUrl('https://hooks.partner.io/vts/callback').valid, true)
  assert.equal(apiKeyModel.validateApiKeyWebhookUrl('ftp://hooks.partner.io/cb').valid, false)
  assert.equal(apiKeyModel.validateApiKeyWebhookUrl('http://127.0.0.1:8080/hook').valid, false)
  assert.equal(apiKeyModel.validateApiKeyWebhookUrl('http://localhost/hook').valid, false)
  assert.equal(apiKeyModel.validateApiKeyWebhookUrl('not-a-url').valid, false)

  // Action permission normalization: EDIT implies VIEW; read-only modules drop EDIT
  const normalized = apiKeyModel.normalizeActionPermissions({
    customer: ['EDIT'],
    funding: ['VIEW', 'EDIT'],
    security: ['EDIT']
  })
  assert.deepEqual(normalized.customer, ['VIEW', 'EDIT'])
  assert.deepEqual(normalized.funding, ['VIEW'])
  assert.deepEqual(normalized.security, [])
})

// ============================================================
// 4. V2.1.0 Brand Settings Validation & Theme CSS Generation
// ============================================================
test('brand: validates logo files, hex theme tokens, and generates CSS variables', () => {
  assert.equal(brandModel.validateBrandLogoFile('logo.png', 100 * 1024).valid, true)
  assert.equal(brandModel.validateBrandLogoFile('logo.exe', 1024).valid, false)
  assert.equal(brandModel.validateBrandLogoFile('logo.png', 600 * 1024).valid, false)

  assert.equal(brandModel.validateBrandSettings(brandModel.DEFAULT_BRAND_SETTINGS).valid, true)
  const badHex = {
    ...brandModel.DEFAULT_BRAND_SETTINGS,
    lightTheme: { ...brandModel.DEFAULT_BRAND_SETTINGS.lightTheme, brandPrimary: 'blue' }
  }
  assert.equal(brandModel.validateBrandSettings(badHex).valid, false)

  const css = brandModel.generateBrandThemeCss(brandModel.DEFAULT_BRAND_SETTINGS)
  assert.match(css, /:root \{[\s\S]*--brand-primary: #1677FF;/)
  assert.match(css, /html\.dark \{[\s\S]*--text-brand: #3C89E8;/)
})

// ============================================================
// 5. Download Center: 50,000 Row Cap, Filename Builder, 7-Day Retention
// ============================================================
test('downloadCenter: enforces 50,000 row cap, <Module>_<MMDDHHmmss>.xlsx format, and 7-day retention', () => {
  // 50,000 cap
  assert.equal(downloadModel.validateExportRowLimit(50000).valid, true)
  assert.equal(downloadModel.validateExportRowLimit('1').valid, true)
  assert.equal(downloadModel.validateExportRowLimit(0).valid, false)
  const overCap = downloadModel.validateExportRowLimit(50001)
  assert.equal(overCap.valid, false)
  assert.equal(overCap.message, '导出的数据超过50000条，请重新筛选后再次导出。')

  // Filename builder: <ModuleEnglishName>_<MMDDHHmmss>.xlsx
  const fixedDate = new Date('2026-08-07T09:05:03Z')
  assert.equal(downloadModel.formatDownloadFileName('AccountList', fixedDate, true), 'AccountList_0807090503.xlsx')
  assert.equal(downloadModel.formatDownloadFileName('Order List!', fixedDate, true), 'OrderList_0807090503.xlsx')

  // 7-day retention & row action rules
  const now = new Date('2026-08-14T12:00:00Z')
  const fresh = downloadModel.evaluateDownloadRetention('2026-08-12T12:00:00Z', now)
  assert.equal(fresh.expired, false)
  assert.equal(fresh.remainingDays, 5)

  const expired = downloadModel.evaluateDownloadRetention('2026-08-07T11:59:59Z', now)
  assert.equal(expired.expired, true)

  // State-specific row actions
  assert.deepEqual(
    downloadModel.getDownloadRowActions(
      {
        id: '1',
        fileName: 'OrderList_0812120000.xlsx',
        rowCount: '120',
        moduleCode: 'ORDER_LIST',
        moduleName: '订单列表',
        applicantId: 'u1',
        applicantName: 'admin',
        createdAt: '2026-08-12T12:00:00Z',
        status: 'PROCESSING'
      },
      now
    ),
    { canDownload: false, canRetry: false, canDelete: false }
  )
  assert.deepEqual(
    downloadModel.getDownloadRowActions(
      {
        id: '2',
        fileName: 'OrderList_0812120000.xlsx',
        rowCount: '120',
        moduleCode: 'ORDER_LIST',
        moduleName: '订单列表',
        applicantId: 'u1',
        applicantName: 'admin',
        createdAt: '2026-08-12T12:00:00Z',
        status: 'COMPLETED'
      },
      now
    ),
    { canDownload: true, canRetry: false, canDelete: true }
  )
  assert.deepEqual(
    downloadModel.getDownloadRowActions(
      {
        id: '3',
        fileName: 'OrderList_0801120000.xlsx',
        rowCount: '120',
        moduleCode: 'ORDER_LIST',
        moduleName: '订单列表',
        applicantId: 'u1',
        applicantName: 'admin',
        createdAt: '2026-08-01T12:00:00Z',
        status: 'COMPLETED'
      },
      now
    ),
    { canDownload: false, canRetry: false, canDelete: true }
  )

  // User-scoped filtering
  const scoped = downloadModel.filterJobsForCurrentUser(
    [
      {
        id: 'a',
        fileName: 'AccountList_0812120000.xlsx',
        rowCount: '10',
        moduleCode: 'ACCOUNT_LIST',
        moduleName: '账户列表',
        applicantId: 'u1',
        applicantName: 'A',
        createdAt: '2026-08-12T12:00:00Z',
        status: 'COMPLETED'
      },
      {
        id: 'b',
        fileName: 'AccountList_0812120001.xlsx',
        rowCount: '20',
        moduleCode: 'ACCOUNT_LIST',
        moduleName: '账户列表',
        applicantId: 'u2',
        applicantName: 'B',
        createdAt: '2026-08-12T12:00:00Z',
        status: 'COMPLETED'
      }
    ],
    'u1'
  )
  assert.equal(scoped.length, 1)
  assert.equal(scoped[0].id, 'a')
})

// ============================================================
// 6. PROP Official Website Config: 7-Section Schema Validator
// ============================================================
test('propConfig: validates all 7 sections and excludes non-translated banner media from translate payload', () => {
  const validPayload = {
    tdk: { title: 'VTS Prop Trading', description: 'Trade with funded capital' },
    banner: {
      images: ['https://cdn.example.com/b1.png'],
      autoPlay: true,
      intervalSeconds: 10,
      buttons: [{ id: 'b1', label: 'Start Challenge', url: 'https://prop.example.com/start' }]
    },
    steps: {
      name: 'Challenge Steps',
      description: 'Three simple steps',
      items: [{ id: 's1', title: 'Step 1', description: 'Pass evaluation' }]
    },
    advantages: {
      name: 'Why Us',
      description: 'Best conditions',
      features: [{ id: 'f1', name: 'Fast payout' }],
      items: [{ id: 'a1', iconUrl: 'https://cdn.example.com/i1.png', title: 'Low Spread', description: 'Raw spreads' }]
    },
    accountCompare: {
      items: [
        {
          id: 'c1',
          accountFundsUsd: '100000',
          supportedPlans: '1-Step / 2-Step',
          maxLoss: '10%',
          dailyMaxLoss: '5%',
          profitSplit: '80%',
          feeUsd: '499'
        }
      ]
    },
    reviews: {
      items: [
        {
          id: 'r1',
          avatarUrl: 'https://cdn.example.com/a1.jpg',
          reviewerName: 'Alex Chen',
          reviewerRole: 'FX Trader',
          title: 'Smooth payouts',
          description: 'Received my first split within 24 hours.'
        }
      ]
    },
    faq: {
      items: [{ id: 'q1', question: 'How do payouts work?', answer: 'Bi-weekly via bank wire or crypto.' }]
    }
  }

  assert.equal(propModel.validatePropSiteLocalizedPayload(validPayload).valid, true)

  // Banner limits: >2 buttons, interval >30, 0 images
  const invalidBanner = propModel.validatePropSection('banner', {
    images: [],
    autoPlay: true,
    intervalSeconds: 31,
    buttons: [
      { id: '1', label: 'A', url: 'https://a.com' },
      { id: '2', label: 'B', url: 'https://b.com' },
      { id: '3', label: 'C', url: 'https://c.com' }
    ]
  })
  assert.equal(invalidBanner.valid, false)
  assert.ok(invalidBanner.errors.some((e) => e.includes('最多可添加 2 个按钮')))
  assert.ok(invalidBanner.errors.some((e) => e.includes('1-30')))

  // Account compare numeric USD validation & 1-7 count
  const badCompare = propModel.validatePropSection('accountCompare', {
    items: [
      {
        id: 'c1',
        accountFundsUsd: 'abc',
        supportedPlans: '1-Step',
        maxLoss: '10%',
        dailyMaxLoss: '5%',
        profitSplit: '80%',
        feeUsd: '12345678901'
      }
    ]
  })
  assert.equal(badCompare.valid, false)

  // Image size checks: banner <500KB, icon/avatar <100KB, jpg/jpeg/png only
  assert.equal(propModel.validatePropImageFile('hero.jpg', 499 * 1024, 'banner').valid, true)
  assert.equal(propModel.validatePropImageFile('hero.jpg', 501 * 1024, 'banner').valid, false)
  assert.equal(propModel.validatePropImageFile('icon.png', 101 * 1024, 'icon').valid, false)
  assert.equal(propModel.validatePropImageFile('avatar.gif', 10 * 1024, 'avatar').valid, false)

  // Machine translate extraction excludes banner images & carousel settings
  const bannerTranslatable = propModel.extractTranslatableSectionFields('banner', validPayload.banner)
  assert.equal('images' in bannerTranslatable, false)
  assert.equal('autoPlay' in bannerTranslatable, false)
  assert.equal('intervalSeconds' in bannerTranslatable, false)
  assert.equal(Array.isArray(bannerTranslatable.buttons), true)
})
