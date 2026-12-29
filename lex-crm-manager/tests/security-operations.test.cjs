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

test('apiKeys: Manager defaults allowTradeRequest=true, treats blank symbolGroupScope as *, and enforces restrictSpecificAccounts', () => {
  assert.equal(apiKeyModel.DEFAULT_MANAGER_ALLOW_TRADE_REQUEST, true)
  assert.equal(apiKeyModel.normalizeManagerSymbolGroupScope(undefined), '*')
  assert.equal(apiKeyModel.normalizeManagerSymbolGroupScope(''), '*')
  assert.equal(apiKeyModel.normalizeManagerSymbolGroupScope('   '), '*')
  assert.equal(apiKeyModel.normalizeManagerSymbolGroupScope(' Forex/* '), 'Forex/*')

  const baseManager = {
    name: 'Agent Read Key',
    type: 'MANAGER',
    status: 'ENABLED',
    accountGroupScope: 'Real/*',
    allowTradeRequest: apiKeyModel.DEFAULT_MANAGER_ALLOW_TRADE_REQUEST,
    restrictSpecificAccounts: false,
    symbolGroupScope: '',
    actionPermissions: apiKeyModel.createDefaultActionPermissions(),
    ipWhitelist: ['203.0.113.10/32'],
    webhookUrl: 'https://hooks.partner.io/lex'
  }
  assert.equal(apiKeyModel.validateManagerApiKeyPayload(baseManager).valid, true)
  assert.equal(apiKeyModel.validateManagerApiKeyPayload({ ...baseManager, symbolGroupScope: undefined }).valid, true)
  assert.equal(apiKeyModel.validateManagerApiKeyPayload({ ...baseManager, symbolGroupScope: '!!Forex/*' }).valid, false)

  // restrictSpecificAccounts requires at least one non-excluded account ID
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({
      ...baseManager,
      restrictSpecificAccounts: true,
      allowedAccountIds: ''
    }).valid,
    false
  )
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({
      ...baseManager,
      restrictSpecificAccounts: true,
      allowedAccountIds: '100001',
      excludedAccountIds: '100001'
    }).valid,
    false
  )
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({
      ...baseManager,
      restrictSpecificAccounts: true,
      allowedAccountIds: '100001,100002',
      excludedAccountIds: '100001'
    }).valid,
    true
  )
})

test('apiKeys: validates TRADING payload (defaultAccountGroup incl. Contest/Prop/subfolders, validAccountIds, instructions, orderTypes, allowCreateAccount)', () => {
  // validAccountIds helper
  assert.equal(apiKeyModel.validAccountIds(''), true)
  assert.equal(apiKeyModel.validAccountIds(undefined), true)
  assert.equal(apiKeyModel.validAccountIds('100001, 9223372036854775807'), true)
  assert.equal(apiKeyModel.validAccountIds('0'), false)
  assert.equal(apiKeyModel.validAccountIds('-100'), false)
  assert.equal(apiKeyModel.validAccountIds('012345'), false)
  assert.equal(apiKeyModel.validAccountIds('9223372036854775808'), false)
  assert.equal(apiKeyModel.validAccountIds('100001,'), false)
  assert.equal(apiKeyModel.validAccountIds('abc'), false)

  const baseTrading = {
    name: 'Quant Execution Key',
    type: 'TRADING',
    status: 'ENABLED',
    defaultAccountGroup: 'Real/Standard',
    accountGroupScope: 'Real/*',
    allowedAccountIds: '100001,100002',
    excludedAccountIds: '100099',
    tradeInstructions: ['OPEN', 'CLOSE', 'CLOSE_BY', 'CLOSE_PARTIAL'],
    orderTypes: ['BUY', 'SELL', 'BUYLIMIT'],
    allowCreateAccount: false,
    ipWhitelist: [],
    webhookUrl: ''
  }

  // Valid defaultAccountGroup paths including Contest/, Prop/, and nested subfolders
  for (const validGroup of [
    'Demo/Standard',
    'Real/VIP',
    'Contest/Spring2026',
    'Prop/Challenge/Phase1',
    'Real/EU/Institutional/Raw-USD'
  ]) {
    assert.equal(apiKeyModel.isValidDefaultAccountGroup(validGroup), true, `expected valid: ${validGroup}`)
    assert.equal(
      apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, defaultAccountGroup: validGroup }).valid,
      true,
      `expected payload valid for group: ${validGroup}`
    )
  }

  // Invalid defaultAccountGroup paths
  for (const invalidGroup of ['', 'Real', 'Demo/*', 'Unknown/Std', 'Real/', 'Real/../Demo', 'Real/./Std', 'Real/a,b', 'Prop/foo?bar']) {
    assert.equal(apiKeyModel.isValidDefaultAccountGroup(invalidGroup), false, `expected invalid: ${invalidGroup}`)
    assert.equal(
      apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, defaultAccountGroup: invalidGroup }).valid,
      false,
      `expected payload invalid for group: ${invalidGroup}`
    )
  }

  // Invalid account IDs rejected on TRADING payload
  assert.equal(apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, allowedAccountIds: '0,100' }).valid, false)
  assert.equal(apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, excludedAccountIds: 'not-id' }).valid, false)

  // tradeInstructions & orderTypes validation
  assert.equal(apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, tradeInstructions: [], orderTypes: [] }).valid, true)
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({
      ...baseTrading,
      tradeInstructions: [...apiKeyModel.TRADE_INSTRUCTIONS],
      orderTypes: [...apiKeyModel.ORDER_TYPES]
    }).valid,
    true
  )
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, tradeInstructions: ['OPEN', 'INVALID_OP'] }).valid,
    false
  )
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, orderTypes: ['BUY', 'MARKET_UNKNOWN'] }).valid,
    false
  )

  // allowCreateAccount requires accountGroupScope
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, allowCreateAccount: true, accountGroupScope: '' }).valid,
    false
  )
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, allowCreateAccount: false, accountGroupScope: '' }).valid,
    true
  )
  assert.equal(
    apiKeyModel.validateManagerApiKeyPayload({ ...baseTrading, allowCreateAccount: true, accountGroupScope: 'Demo/*' }).valid,
    true
  )
})

test('apiKeys: column visibility, creator formatting, and Agent integration helpers', () => {
  assert.equal(apiKeyModel.formatCreatorDisplay('Alice', '10086'), 'Alice（10086）')
  assert.equal(apiKeyModel.formatCreatorDisplay('Alice', undefined), 'Alice')
  assert.equal(apiKeyModel.formatCreatorDisplay(undefined, '10086'), '10086')
  assert.equal(apiKeyModel.formatCreatorDisplay('', ''), '-')
  assert.equal(apiKeyModel.formatTradeInstructionLabel('CANCEL_PENDING'), 'CANCEL PENDING')

  const managerCols = apiKeyModel.getToggleableColumnOptions('MANAGER').map((col) => col.key)
  assert.ok(managerCols.includes('allowTradeRequest'))
  assert.ok(managerCols.includes('updatedAt'))
  assert.ok(managerCols.includes('createdBy'))
  assert.ok(!managerCols.includes('tradeInstructions'))
  assert.ok(!managerCols.includes('orderTypes'))

  const tradingCols = apiKeyModel.getToggleableColumnOptions('TRADING').map((col) => col.key)
  assert.ok(tradingCols.includes('allowedAccountIds'))
  assert.ok(tradingCols.includes('excludedAccountIds'))
  assert.ok(tradingCols.includes('tradeInstructions'))
  assert.ok(tradingCols.includes('orderTypes'))
  assert.ok(tradingCols.includes('allowTradeRequest'))
  assert.ok(tradingCols.includes('updatedAt'))

  const defaults = apiKeyModel.getDefaultVisibleColumnKeys('MANAGER')
  const withoutUpdated = apiKeyModel.toggleVisibleColumnKey(defaults, 'updatedAt', false)
  assert.ok(!withoutUpdated.includes('updatedAt'))
  const restored = apiKeyModel.toggleVisibleColumnKey(withoutUpdated, 'updatedAt', true)
  assert.ok(restored.includes('updatedAt'))

  // Agent OpenAPI URL & code snippet builders
  const urls = apiKeyModel.buildAgentOpenApiUrls('https://crm.lex.example/')
  assert.equal(urls.proxyUrl, 'https://crm.lex.example/api/agent/v1/openapi.json?basePath=/api')
  assert.equal(urls.gatewayPath, '/agent/v1/openapi.json')
  assert.equal(urls.whoamiUrl, 'https://crm.lex.example/api/agent/v1/whoami')

  const curlKey = apiKeyModel.buildAgentCurlExample('https://crm.lex.example', 'x-api-key')
  assert.match(curlKey, /X-API-Key: lex_mk_YOUR_API_KEY/)
  assert.match(curlKey, /\/api\/agent\/v1\/whoami/)

  const curlBearer = apiKeyModel.buildAgentCurlExample('https://crm.lex.example', 'bearer')
  assert.match(curlBearer, /Authorization: Bearer lex_mk_YOUR_API_KEY/)

  const py = apiKeyModel.buildAgentPythonExample('https://crm.lex.example')
  assert.match(py, /os\.environ\["LEX_API_KEY"\]/)
  assert.match(py, /https:\/\/crm\.lex\.example\/api\/agent\/v1\/whoami/)

  const summary = apiKeyModel.summarizeGrantedPermissions({
    customer: ['VIEW', 'EDIT'],
    funding: ['VIEW', 'EDIT'],
    security: []
  })
  assert.equal(summary.totalModules, 18)
  assert.equal(summary.grantedModules, 2)
  assert.equal(summary.viewCount, 2)
  assert.equal(summary.editCount, 1)
})

test('apiKeys service: webhook test endpoint & agent whoami probe send X-API-Key without Blade-Auth', async () => {
  const httpCalls = []
  const mockHttp = {
    wave3Get: async (url, params) => {
      httpCalls.push(['GET', url, params])
      return { success: true, data: {} }
    },
    wave3Mutate: async (url, method, data) => {
      httpCalls.push([method, url, data])
      return { success: true, data: { delivered: true, httpStatus: 200, latencyMs: 42 } }
    }
  }

  const servicePath = path.resolve(__dirname, '..', 'src/services/api/settings/apiKeys.ts')
  const source = fs.readFileSync(servicePath, 'utf8')
  const { outputText } = ts.transpileModule(source, {
    fileName: servicePath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    }
  })
  const mod = { exports: {} }
  const customRequire = (specifier) => {
    if (specifier === '@/services/api/security/http') return mockHttp
    if (specifier === '@/pages/admin/settings/apiKeys/model') return apiKeyModel
    return require(specifier)
  }
  new Function('exports', 'require', 'module', outputText)(mod.exports, customRequire, mod)
  const apiKeysService = mod.exports

  assert.equal(
    apiKeysService.getAgentOpenApiUrl('https://crm.lex.example'),
    'https://crm.lex.example/api/agent/v1/openapi.json?basePath=/api'
  )

  const webhookRes = await apiKeysService.testManagerApiKeyWebhook('19001')
  assert.equal(webhookRes.success, true)
  assert.deepEqual(httpCalls[0], ['POST', '/api/blade-system/manager-api-key/test-webhook', { id: '19001' }])

  const originalFetch = global.fetch
  const fetchCalls = []
  try {
    // Empty key fails closed without calling fetch
    global.fetch = async () => {
      throw new Error('fetch should not be called for empty key')
    }
    const emptyRes = await apiKeysService.probeAgentWhoami('   ')
    assert.equal(emptyRes.success, false)
    assert.equal(emptyRes.status, 400)

    // 200 OK with X-API-Key only (no Blade-Auth / Authorization)
    global.fetch = async (url, init) => {
      fetchCalls.push([url, init])
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            code: 200,
            success: true,
            data: {
              keyId: '19001',
              name: 'GPT Key',
              keyType: 'MANAGER',
              status: 'ENABLED',
              allowTradeRequest: true
            }
          })
      }
    }
    const okRes = await apiKeysService.probeAgentWhoami('lex_mk_sample_probe_key')
    assert.equal(okRes.success, true)
    assert.equal(okRes.status, 200)
    assert.equal(okRes.data.keyId, '19001')
    assert.equal(fetchCalls[0][0], '/api/agent/v1/whoami')
    assert.equal(fetchCalls[0][1].credentials, 'omit')
    assert.equal(fetchCalls[0][1].headers['X-API-Key'], 'lex_mk_sample_probe_key')
    assert.equal(fetchCalls[0][1].headers['Blade-Auth'], undefined)
    assert.equal(fetchCalls[0][1].headers['Authorization'], undefined)

    // 403 disabled key returns exact message without throwing
    global.fetch = async () => ({
      ok: false,
      status: 403,
      text: async () => JSON.stringify({ code: 403, msg: '权限不足：API Key 已禁用', data: null })
    })
    const forbiddenRes = await apiKeysService.probeAgentWhoami('lex_mk_disabled_key')
    assert.equal(forbiddenRes.success, false)
    assert.equal(forbiddenRes.status, 403)
    assert.equal(forbiddenRes.message, '权限不足：API Key 已禁用')

    // 401 invalid key returns exact message without throwing
    global.fetch = async () => ({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ code: 401, msg: '无效的 API Key', data: null })
    })
    const invalidRes = await apiKeysService.probeAgentWhoami('lex_mk_bad')
    assert.equal(invalidRes.success, false)
    assert.equal(invalidRes.status, 401)
    assert.equal(invalidRes.message, '无效的 API Key')
  } finally {
    global.fetch = originalFetch
  }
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
