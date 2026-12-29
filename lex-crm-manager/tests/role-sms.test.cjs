const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function loadTsModule(filePath, mockRequire) {
  const source = fs.readFileSync(filePath, 'utf8')
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    }
  }).outputText
  const exportsObj = {}
  const moduleObj = { exports: exportsObj }
  const resolver = mockRequire || require
  new Function('require', 'module', 'exports', transpiled)(resolver, moduleObj, exportsObj)
  return moduleObj.exports
}

const roleHelpers = loadTsModule('src/pages/admin/role/roleHelpers.ts')
const smsHelpers = loadTsModule('src/pages/admin/message/sms/smsHelpers.ts')

function loadServiceWithMockRequest(filePath) {
  const calls = []
  const mod = loadTsModule(filePath, (specifier) => {
    if (specifier === '@/utils/request') {
      return {
        request: async (url, opts) => {
          calls.push({ url, ...(opts || {}) })
          return { success: true, data: [] }
        }
      }
    }
    if (specifier === './types') {
      return {}
    }
    return require(specifier)
  })
  return { mod, calls }
}

// ==================== WS-1: Role Management ====================

test('countUsersByRole deduplicates role IDs per user and preserves large string IDs', () => {
  const counts = roleHelpers.countUsersByRole([
    { roleId: '9007199254740993, 9007199254740993, 1002' },
    { roleId: '9007199254740993' },
    { roleId: '' },
    { roleId: null }
  ])
  assert.deepEqual(counts, {
    '9007199254740993': 2,
    '1002': 1
  })
})

test('flattenRoleTree flattens nested roles with depth, hasChildren, and userCount', () => {
  const tree = [
    {
      id: '100',
      parentId: '0',
      roleName: '运营总监',
      roleAlias: 'ops_director',
      children: [
        {
          id: '101',
          parentId: '100',
          roleName: '运营专员',
          roleAlias: 'ops_staff'
        }
      ]
    }
  ]
  const rows = roleHelpers.flattenRoleTree(tree, { '100': 1, '101': 3 })
  assert.equal(rows.length, 2)
  assert.equal(rows[0].depth, 0)
  assert.equal(rows[0].hasChildren, true)
  assert.equal(rows[0].userCount, 1)
  assert.equal(rows[1].depth, 1)
  assert.equal(rows[1].hasChildren, false)
  assert.equal(rows[1].userCount, 3)
})

test('canDeleteRole blocks roles with users, child roles, or built-in admin aliases', () => {
  const hasUsers = roleHelpers.canDeleteRole({ id: '10', roleAlias: 'ops', userCount: 2, hasChildren: false })
  assert.equal(hasUsers.allowed, false)
  assert.equal(hasUsers.reason, '该角色下已有用户，不可删除。')

  const hasKids = roleHelpers.canDeleteRole({ id: '11', roleAlias: 'ops', userCount: 0, hasChildren: true })
  assert.equal(hasKids.allowed, false)
  assert.match(hasKids.reason, /子角色/)

  const builtIn = roleHelpers.canDeleteRole({ id: '1', roleAlias: 'administrator', userCount: 0, hasChildren: false })
  assert.equal(builtIn.allowed, false)
  assert.match(builtIn.reason, /内置管理员/)

  const ok = roleHelpers.canDeleteRole({ id: '12', roleAlias: 'auditor', userCount: 0, hasChildren: false })
  assert.equal(ok.allowed, true)
})

test('isSuperAdminUser allows only admin/administrator identities', () => {
  assert.equal(roleHelpers.isSuperAdminUser({ role_name: 'administrator,ops' }), true)
  assert.equal(roleHelpers.isSuperAdminUser({ role_name: 'admin' }), true)
  assert.equal(roleHelpers.isSuperAdminUser({ account: 'admin', role_name: 'user' }), true)
  assert.equal(roleHelpers.isSuperAdminUser({ account: 'ops01', role_name: 'manager,support' }), false)
  assert.equal(roleHelpers.isSuperAdminUser(null), false)
})

test('permission tree hydration prevents parent-key privilege escalation and preserves half-checked parents on submit', () => {
  const rawTree = [
    {
      id: '100',
      title: '交易管理',
      children: [
        { id: '101', title: '持仓列表' },
        { id: '102', title: '强平操作' }
      ]
    },
    {
      id: '200',
      title: '客户管理',
      children: [{ id: '201', title: '客户列表' }]
    }
  ]

  const tree = roleHelpers.normalizeMenuTree(rawTree)
  // BladeX returns parent '100' plus single leaf '101'
  const hydratedLeaves = roleHelpers.filterLeafCheckedKeys(['100', '101'], tree)
  assert.deepEqual(hydratedLeaves, ['101'])

  const counts = roleHelpers.countPermissionTree(tree, hydratedLeaves)
  assert.deepEqual(counts, { selected: 1, total: 3 })

  const submitIds = roleHelpers.collectGrantMenuIds(['101'], ['100'])
  assert.deepEqual(submitIds.sort(), ['100', '101'])

  const filtered = roleHelpers.filterPermissionTree(tree, '持仓')
  assert.equal(filtered.length, 1)
  assert.equal(filtered[0].id, '100')
  assert.equal(filtered[0].children.length, 1)
  assert.equal(filtered[0].children[0].id, '101')
})

test('data masking helpers default to masked, support 7-digit phones, and map data scopes', () => {
  assert.deepEqual(roleHelpers.parseDataMaskConfig(null), { unmaskPhone: false, unmaskEmail: false })
  assert.deepEqual(roleHelpers.parseDataMaskConfig('not-json'), { unmaskPhone: false, unmaskEmail: false })

  const encoded = roleHelpers.serializeDataMaskConfig({ unmaskPhone: true, unmaskEmail: false })
  assert.deepEqual(roleHelpers.parseDataMaskConfig(encoded), { unmaskPhone: true, unmaskEmail: false })

  assert.equal(roleHelpers.maskPhone('13812345678', false), '138****5678')
  assert.equal(roleHelpers.maskPhone('8765432', false), '87***32')
  assert.equal(roleHelpers.maskPhone('13812345678', true), '13812345678')
  assert.equal(roleHelpers.maskEmail('trader.demo@lex.example', false), 'tr***@lex.example')
  assert.equal(roleHelpers.maskEmail('trader.demo@lex.example', true), 'trader.demo@lex.example')

  const scopes = [
    { id: '501', title: '手机不脱敏', alias: 'unmask_phone' },
    { id: '502', title: '邮箱不脱敏', alias: 'unmask_email' },
    { id: '503', title: '其他数据范围', alias: 'dept_only' }
  ]
  const resolved = roleHelpers.resolveUnmaskDataScopeIds(
    scopes,
    { unmaskPhone: true, unmaskEmail: false },
    ['502', '503']
  )
  assert.deepEqual(resolved.sort(), ['501', '503'])
})

test('buildRoleSubmitPayload trims values and preserves string identifiers', () => {
  assert.equal(roleHelpers.buildRoleSubmitPayload({ roleName: '   ' }), undefined)
  const created = roleHelpers.buildRoleSubmitPayload({ roleName: ' Risk Manager ', remark: ' 风控审核 ' })
  assert.equal(created.roleName, 'Risk Manager')
  assert.equal(created.roleAlias, 'risk_manager')
  assert.equal(created.parentId, '0')
  assert.equal(created.remark, '风控审核')

  const updated = roleHelpers.buildRoleSubmitPayload(
    { roleName: '高级风控', sort: 5 },
    { id: '9007199254740999', parentId: '0', roleAlias: 'risk_lead', sort: 2 }
  )
  assert.equal(updated.id, '9007199254740999')
  assert.equal(updated.roleAlias, 'risk_lead')
  assert.equal(updated.sort, 5)
  assert.equal(Object.hasOwn(updated, 'remark'), false)
  assert.equal(roleHelpers.buildRoleSubmitPayload({ roleName: '高级风控', remark: '  ' }, updated).remark, '')
})

test('role description shows the saved remark and never substitutes the parent name', () => {
  const { getRoleColumns } = loadTsModule('src/pages/admin/role/tableConfig.tsx')
  const column = getRoleColumns().find((item) => item.dataIndex === 'remark')
  const rows = roleHelpers.flattenRoleTree([
    { id: '100', parentName: '顶级', children: [{ id: '101', parentName: 'DEMO', remark: '' }] },
    { id: '102', parentName: '顶级', remark: '风控审核' }
  ])
  assert.deepEqual(rows.map((row) => column.renderText(row.remark, row)), ['—', '—', '风控审核'])
})

test('role API service targets blade-system /role/* and /menu/* endpoints', async () => {
  const { mod, calls } = loadServiceWithMockRequest('src/services/api/role/index.ts')

  await mod.getRoleList({ roleName: 'ops' })
  assert.equal(calls.at(-1).url, '/api/blade-system/role/list')
  assert.equal(calls.at(-1).method, 'GET')

  await mod.getRoleTree()
  assert.equal(calls.at(-1).url, '/api/blade-system/role/tree')

  await mod.submitRole({ roleName: 'Ops', roleAlias: 'ops' })
  assert.equal(calls.at(-1).url, '/api/blade-system/role/submit')
  assert.equal(calls.at(-1).method, 'POST')

  await mod.removeRole(['9007199254740993'])
  assert.equal(calls.at(-1).url, '/api/blade-system/role/remove?ids=9007199254740993')

  await mod.grantRolePermissions({ roleIds: ['9007199254740993'], menuIds: ['101', '102'] })
  assert.equal(calls.at(-1).url, '/api/blade-system/role/grant')
  assert.deepEqual(calls.at(-1).data.roleIds, ['9007199254740993'])
  assert.deepEqual(calls.at(-1).data.menuIds, ['101', '102'])

  await mod.getMenuGrantTree()
  assert.equal(calls.at(-1).url, '/api/blade-system/menu/grant-tree')

  await mod.getRoleTreeKeys('9007199254740993')
  assert.equal(calls.at(-1).url, '/api/blade-system/menu/role-tree-keys')
  assert.equal(calls.at(-1).params.roleIds, '9007199254740993')
})

// ==================== WS-2: SMS Center ====================

test('validateSmsGatewayPayload enforces required fields and allows blank secret on edit', () => {
  const invalidCode = smsHelpers.validateSmsGatewayPayload({
    smsCode: 'bad code!',
    category: 3,
    accessKey: 'ak',
    secretKey: 'sk',
    signName: 'LEX'
  })
  assert.equal(invalidCode.valid, false)

  const missingSecretOnCreate = smsHelpers.validateSmsGatewayPayload({
    smsCode: 'aliyun-otp',
    category: 3,
    accessKey: 'LTAI-test',
    secretKey: '',
    signName: 'LEX'
  })
  assert.equal(missingSecretOnCreate.valid, false)

  const validEditWithoutSecret = smsHelpers.validateSmsGatewayPayload({
    id: '9007199254740995',
    smsCode: 'aliyun-otp',
    category: 3,
    accessKey: 'LTAI-test',
    secretKey: '',
    signName: 'LEX',
    regionId: 'cn-hangzhou'
  })
  assert.equal(validEditWithoutSecret.valid, true)
  assert.equal(validEditWithoutSecret.data.id, '9007199254740995')
  assert.equal(validEditWithoutSecret.data.secretKey, undefined)
})

test('SMS template metadata serializes/parses cleanly, stays backward-compatible, and detects scene conflicts', () => {
  const validated = smsHelpers.validateSmsTemplatePayload({
    templateName: '注册验证码',
    smsCode: 'twilio-reg',
    category: 6,
    templateId: 'HX0001',
    signName: 'MG0001',
    scenes: ['REGISTER_CODE', 'LOGIN_CODE'],
    content: 'Your code is #Message#',
    status: 2
  })
  assert.equal(validated.valid, true)

  const item = smsHelpers.toSmsTemplateItem({
    id: '2001',
    ...validated.data
  })
  assert.equal(item.templateName, '注册验证码')
  assert.deepEqual(item.scenes, ['REGISTER_CODE', 'LOGIN_CODE'])
  assert.equal(smsHelpers.renderTemplatePreview(item.content, '654321'), 'Your code is 654321')

  // Plain-text legacy remark fallback
  const legacy = smsHelpers.toSmsTemplateItem({
    id: '2002',
    smsCode: 'legacy-sms',
    category: 3,
    signName: 'LEX',
    remark: '旧版备注内容',
    status: 1
  })
  assert.equal(legacy.templateName, 'legacy-sms')
  assert.equal(legacy.content, '旧版备注内容')

  // Duplicate enabled template on same provider + overlapping scene
  const conflict = smsHelpers.findDuplicateTemplateConflict(
    { category: 6, scenes: ['LOGIN_CODE'], status: 2 },
    [item, legacy]
  )
  assert.equal(conflict?.id, '2001')

  // Disabled candidate does not conflict
  const noConflict = smsHelpers.findDuplicateTemplateConflict(
    { category: 6, scenes: ['LOGIN_CODE'], status: 1 },
    [item, legacy]
  )
  assert.equal(noConflict, undefined)
})

test('validateTestSmsParams checks phone numbers, nationCode, and JSON template params', () => {
  assert.equal(
    smsHelpers.validateTestSmsParams({ mode: 'validate', phones: '13800138000,13900139000' }).valid,
    false
  )
  assert.equal(smsHelpers.validateTestSmsParams({ mode: 'validate', phones: 'bad-phone' }).valid, false)

  const okValidate = smsHelpers.validateTestSmsParams({ mode: 'validate', phones: '+85255550100' })
  assert.equal(okValidate.valid, true)
  assert.equal(okValidate.data.phone, '+85255550100')

  const badJson = smsHelpers.validateTestSmsParams({
    mode: 'message',
    code: 'aliyun-otp',
    nationCode: '+852',
    phones: '55550100',
    paramsJson: '[1,2,3]'
  })
  assert.equal(badJson.valid, false)

  const okMsg = smsHelpers.validateTestSmsParams({
    mode: 'message',
    code: 'aliyun-otp',
    nationCode: '+852',
    phones: '55550100, 55550101',
    paramsJson: '{"code": 123456}'
  })
  assert.equal(okMsg.valid, true)
  assert.equal(okMsg.data.nationCode, '852')
  assert.equal(okMsg.data.phones, '55550100,55550101')
  assert.equal(okMsg.data.params, '{"code":"123456"}')
})

test('parseSmsLogRecord redacts raw verification payloads and maps delivery callback codes + stats', () => {
  const accepted = smsHelpers.parseSmsLogRecord({
    id: '3001',
    logId: 'sms',
    logLevel: 'INFO',
    logData: JSON.stringify({
      description: '注册验证码发送',
      provider: 'Aliyun',
      phone: '13812345678',
      callbackStatus: 0,
      params: { code: '998877' }
    })
  })
  assert.equal(accepted.summary, '注册验证码发送')
  assert.equal(accepted.recipient, '138****5678')
  assert.equal(accepted.sendStatus, 'SUCCESS')
  assert.equal(accepted.receiveStatus, 'WAITING')
  assert.equal(JSON.stringify(accepted).includes('998877'), false)

  const delivered = smsHelpers.parseSmsLogRecord({
    id: '3002',
    logId: 'sms',
    logLevel: 'INFO',
    logData: JSON.stringify({ description: '登录验证码', callbackStatus: 2 })
  })
  assert.equal(delivered.sendStatus, 'SUCCESS')
  assert.equal(delivered.receiveStatus, 'SUCCESS')

  const rejected = smsHelpers.parseSmsLogRecord({
    id: '3003',
    logId: 'sms',
    logLevel: 'ERROR',
    logData: 'raw-unstructured-otp-998877'
  })
  assert.equal(rejected.summary, 'sms')
  assert.equal(rejected.sendStatus, 'FAILED')
  assert.equal(rejected.receiveStatus, 'FAILED')
  assert.equal(JSON.stringify(rejected).includes('998877'), false)

  const stats = smsHelpers.computeSmsSendStats([accepted, delivered, rejected])
  assert.deepEqual(stats, {
    total: 3,
    sentSuccess: 2,
    sentFailed: 1,
    pending: 0,
    delivered: 1,
    deliveryFailed: 1,
    waitingCallback: 1
  })
})

test('buildSmsLogQueryParams and SMS API service target blade-resource and blade-log endpoints', async () => {
  const query = smsHelpers.buildSmsLogQueryParams({
    current: 2,
    pageSize: 15,
    keyword: '验证码',
    startTime: '2026-12-01',
    endTime: '2026-12-28',
    logLevel: 'ERROR'
  })
  assert.deepEqual(query, {
    current: 2,
    size: 15,
    logId_equal: 'sms',
    logData_like: '验证码',
    logLevel_equal: 'ERROR',
    createTime_ge: '2026-12-01 00:00:00',
    createTime_le: '2026-12-28 23:59:59'
  })

  const { mod, calls } = loadServiceWithMockRequest('src/services/api/sms/index.ts')

  await mod.getSmsList({ current: 1, size: 20, category: 3 })
  assert.equal(calls.at(-1).url, '/api/blade-resource/sms/list')
  assert.equal(calls.at(-1).method, 'GET')

  await mod.submitSms({ smsCode: 'aliyun-otp', category: 3, signName: 'LEX' })
  assert.equal(calls.at(-1).url, '/api/blade-resource/sms/submit')
  assert.equal(calls.at(-1).method, 'POST')

  await mod.enableSms('9007199254740995')
  assert.equal(calls.at(-1).url, '/api/blade-resource/sms/enable?id=9007199254740995')

  await mod.removeSms('9007199254740995')
  assert.equal(calls.at(-1).url, '/api/blade-resource/sms/remove?ids=9007199254740995')

  await mod.sendSmsValidate({ phone: '+85255550100' })
  assert.equal(calls.at(-1).url, '/api/blade-resource/sms/endpoint/send-validate?phone=%2B85255550100')

  await mod.sendSmsMessage({ code: 'aliyun-otp', nationCode: '852', phones: '55550100', params: '{"code":"123456"}' })
  assert.match(calls.at(-1).url, /^\/api\/blade-resource\/sms\/endpoint\/send-message\?/)

  await mod.getSmsLogList(query)
  assert.equal(calls.at(-1).url, '/api/blade-log/usual/list')
  assert.equal(calls.at(-1).params.logId_equal, 'sms')
})
