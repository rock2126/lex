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
  assert.equal(apiKeyModel.validateApiKeyWebhookUrl('https://hooks.partner.io/lex/callback').valid, true)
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
