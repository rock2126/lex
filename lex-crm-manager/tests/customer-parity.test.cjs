const assert = require('node:assert/strict')
const test = require('node:test')
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node' } })

const parity = require('../src/pages/admin/customer/parityUtils.ts')
const { buildFilteredCsv, collectCsvRows } = require('../src/utils/filteredCsv.ts')

test('account country prefers login location and labels registration fallback', () => {
  assert.equal(parity.accountCountryLabel({ lastLoginCountry: '日本', country: 'CN' }, false), '日本')
  assert.equal(parity.accountCountryLabel({ lastLoginCountry: '', country: 'CN' }, false), 'CN（注册地）')
  assert.equal(parity.accountCountryLabel({ country: 'JP' }, true), 'JP (registered)')
  assert.equal(parity.accountCountryLabel({ country: ' ' }, false), '未知地区')
})

test('data masking handles 7-digit phones, standard phones, emails, IPv4 and IPv6', () => {
  assert.equal(parity.maskPhone('1234567'), '12***67')
  assert.equal(parity.maskPhone('13812345678'), '138****5678')
  assert.equal(parity.maskPhone('12345678'), '123****5678')
  assert.equal(parity.maskPhone('123*4567'), '123*4567')
  assert.equal(parity.maskPhone('12345'), '1***5')

  assert.equal(parity.maskEmail('alex@example.com'), 'a**x@example.com')
  assert.equal(parity.maskEmail('ab@example.com'), 'a*@example.com')
  assert.equal(parity.maskEmail('a@example.com'), '*@example.com')

  assert.equal(parity.maskIp('192.168.10.25'), '192.168.*.*')
  assert.equal(parity.maskIp('2001:0db8:85a3:0000:0000:8a2e:0370:7334'), '2001:0db8:****')

  // Unchanged masked value is allowed; modified value containing * is rejected
  assert.equal(parity.validateUnmaskedReplacement('138****5678', '138****5678', 'phone').valid, true)
  assert.equal(parity.validateUnmaskedReplacement('138****9999', '138****5678', 'phone').valid, false)
  assert.equal(parity.validateUnmaskedReplacement('1234567', '138****5678', 'phone').valid, true)
})

test('17+ criteria advanced filter evaluator enforces AND across types and OR within type with big.js precision', () => {
  assert.ok(parity.ADVANCED_FILTER_CRITERIA.length >= 17)

  const accountA = {
    id: '9007199254740993001',
    name: 'Alice Real USD',
    country: 'SG',
    groupName: 'Real/Standard',
    status: 'ENABLE',
    currencyUnit: 'USD',
    leverage: 500,
    createTime: '2026-06-15T08:00:00Z',
    money: '12500.12345678',
    equity: '12600.12345678',
    credit: '200',
    margin: '1000',
    isolatedMargin: '0',
    freeMargin: '11600.12345678',
    marginLevel: '1260.01',
    totalProfitLoss: '100.00000000',
    totalProfit: '550.25',
    todayClosedProfit: '-12.34567891',
    swap: '-5.50',
    commission: '-18.25'
  }

  const accountB = {
    ...accountA,
    id: '9007199254740993002',
    groupName: 'Real/VIP',
    currencyUnit: 'EUR',
    money: '500.00'
  }

  const groups = [
    {
      field: 'accountGroup',
      primary: { id: 'c1', field: 'accountGroup', operator: 'eq', value: 'Real/*, !Real/VIP' },
      subConditions: []
    },
    {
      field: 'currency',
      primary: { id: 'c2', field: 'currency', operator: 'eq', value: 'GBP' },
      subConditions: [{ id: 'c3', field: 'currency', operator: 'eq', value: 'USD' }]
    },
    {
      field: 'balance',
      primary: { id: 'c4', field: 'balance', operator: 'gt', value: '12500.12345677' },
      subConditions: []
    },
    {
      field: 'todayClosedPnl',
      primary: { id: 'c5', field: 'todayClosedPnl', operator: 'between', value: '-20.00000000', valueTo: '-10.00000000' },
      subConditions: []
    }
  ]

  assert.equal(parity.evaluateAccountAdvancedFilter(accountA, groups), true)
  assert.equal(parity.evaluateAccountAdvancedFilter(accountB, groups), false)

  // Verify high precision numeric boundary (8 decimals)
  const exactFail = [
    {
      field: 'balance',
      primary: { id: 'c6', field: 'balance', operator: 'gt', value: '12500.12345678' },
      subConditions: []
    }
  ]
  assert.equal(parity.evaluateAccountAdvancedFilter(accountA, exactFail), false)
})

test('saved filter presets enforce 10-preset cap, name limit, sub-condition cap and storage persistence', () => {
  const sampleGroup = [
    {
      field: 'status',
      primary: { id: 'p1', field: 'status', operator: 'eq', value: 'ENABLE' },
      subConditions: []
    }
  ]

  let presets = []
  for (let i = 1; i <= 10; i++) {
    const res = parity.upsertFilterPreset(presets, {
      id: `preset_${i}`,
      name: `Filter ${i}`,
      groups: sampleGroup,
      updatedAt: '2026-06-01T00:00:00Z'
    })
    assert.equal(res.ok, true)
    presets = res.presets
  }
  assert.equal(presets.length, 10)

  // 11th new preset must be rejected
  const overCap = parity.upsertFilterPreset(presets, {
    id: 'preset_11',
    name: 'Filter 11',
    groups: sampleGroup,
    updatedAt: '2026-06-01T00:00:00Z'
  })
  assert.equal(overCap.ok, false)

  // Updating an existing preset at cap is allowed
  const updated = parity.upsertFilterPreset(presets, {
    id: 'preset_10',
    name: 'Filter 10 Updated',
    groups: sampleGroup,
    updatedAt: '2026-06-02T00:00:00Z'
  })
  assert.equal(updated.ok, true)
  assert.equal(updated.presets[9].name, 'Filter 10 Updated')

  // Reject > 100 char name and > 2 sub-conditions
  assert.equal(parity.validateFilterPreset({ name: 'a'.repeat(101), groups: sampleGroup }, 0, false).valid, false)
  assert.equal(
    parity.validateFilterPreset(
      {
        name: 'TooManySubs',
        groups: [
          {
            field: 'balance',
            primary: { id: '1', field: 'balance', operator: 'gt', value: '10' },
            subConditions: [
              { id: '2', field: 'balance', operator: 'lt', value: '5' },
              { id: '3', field: 'balance', operator: 'eq', value: '7' },
              { id: '4', field: 'balance', operator: 'eq', value: '8' }
            ]
          }
        ]
      },
      0,
      false
    ).valid,
    false
  )

  // Storage round-trip with mock Storage
  const mem = new Map()
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v)
  }
  parity.saveFilterPresetsToStorage(updated.presets, mockStorage)
  const loaded = parity.loadFilterPresetsFromStorage(mockStorage)
  assert.equal(loaded.length, 10)
  assert.equal(parity.removeFilterPreset(loaded, 'preset_1').length, 9)
})

test('withdrawal cap min(balance, freeMargin), credit out cap, pre-deposit rounding and 11 balance types', () => {
  assert.equal(parity.BALANCE_ADJUSTMENT_TYPES.length, 11)

  // Conflict #4: min(balance, freeMargin)
  assert.equal(parity.calculateWithdrawalCap('1000.00', '420.759', 2), '420.75')
  assert.equal(parity.calculateWithdrawalCap('300.50', '900.00', 2), '300.50')
  assert.equal(parity.calculateWithdrawalCap('-50', '100', 2), '0.00')

  const rejectedWd = parity.validateBalanceAdjustment({
    type: 'WITHDRAWAL',
    amount: '500',
    balance: '1000',
    freeMargin: '420.75',
    scale: 2
  })
  assert.equal(rejectedWd.valid, false)
  assert.equal(rejectedWd.maxAllowed, '420.75')

  const bypassedWd = parity.validateBalanceAdjustment({
    type: 'WITHDRAWAL',
    amount: '500',
    balance: '1000',
    freeMargin: '420.75',
    scale: 2,
    skipMarginCheck: true
  })
  assert.equal(bypassedWd.valid, true)
  assert.equal(bypassedWd.signedAmount, '-500.00')

  // First 4 types forbid negative numbers; Correction allows negative
  assert.equal(parity.validateBalanceAdjustment({ type: 'DEPOSIT', amount: '-10', balance: '100', freeMargin: '100' }).valid, false)
  assert.equal(
    parity.validateBalanceAdjustment({ type: 'CORRECTION', amount: '-10.126', balance: '100', freeMargin: '100', scale: 2 }).signedAmount,
    '-10.13'
  )

  // Credit Out <= Credit
  assert.equal(
    parity.validateBalanceAdjustment({ type: 'CREDIT_OUT', amount: '150', balance: '500', freeMargin: '500', credit: '100' }).valid,
    false
  )
  assert.equal(parity.previewBalanceAdjustment('DEPOSIT', '123.456', 2).signedAmount, '123.46')

  // big.js string price validation (no Number() float precision loss or NaN)
  assert.deepEqual(parity.parseOptionalPrice(''), { valid: true, value: undefined })
  assert.deepEqual(parity.parseOptionalPrice('1.2345678901234567'), { valid: true, value: '1.2345678901234567' })
  assert.equal(parity.parseOptionalPrice('0').valid, false)
  assert.equal(parity.parseOptionalPrice('-1.5').valid, false)
  assert.equal(parity.parseOptionalPrice('abc').valid, false)
})

test('balance previews and requests have the same sign after currency rounding', () => {
  const check = (type, amount, scale = 2) => parity.validateBalanceAdjustment({ type, amount, scale, balance: '90', freeMargin: '70' })
  assert.equal(check('DEPOSIT', '0.001').valid, false)
  assert.equal(check('WITHDRAWAL', '0.004').valid, false)
  assert.equal(check('CORRECTION', '-0.1', 0).valid, false)
  assert.equal(check('DEPOSIT', '9999999999999999.999').valid, false)
  for (const [type, amount, signedAmount, backendType] of [
    ['WITHDRAWAL', '1.255', '-1.26', 'WITHDRAWAL'],
    ['DEPOSIT', '0.005', '0.01', 'DEPOSIT'],
    ['CORRECTION', '-2.345', '-2.35', 'WITHDRAWAL'],
    ['TAX', '0.55', '0.55', 'DEPOSIT']
  ]) {
    const preview = parity.previewBalanceAdjustment(type, amount, 2)
    assert.deepEqual(preview, { valid: true, signedAmount, backendType })
    assert.equal(check(type, amount).signedAmount, signedAmount)
    assert.equal(check(type, amount).backendType, backendType)
  }
})

test('8-char case-sensitive confirm code, 8-char password generator, system user 000000 and account sorting', () => {
  const code = parity.generateConfirmCode(8)
  assert.equal(code.length, 8)
  assert.match(code, /[A-Z]/)
  assert.match(code, /[a-z]/)
  assert.match(code, /[0-9]/)
  assert.equal(parity.verifyConfirmCode(code, code), true)
  assert.equal(parity.verifyConfirmCode(code.toLowerCase(), code), false)

  const pwd = parity.generateAccountPassword(8)
  assert.equal(pwd.length, 8)
  assert.match(pwd, /[A-Z]/)
  assert.match(pwd, /[a-z]/)
  assert.match(pwd, /[0-9]/)
  assert.match(pwd, /[@#$%^&*!?]/)

  assert.equal(parity.SYSTEM_USER_ID, '000000')
  assert.match(parity.buildDefaultAccountName(''), /^Guest[A-Za-z0-9]{8}$/)
  assert.equal(parity.buildDefaultAccountName('Alice'), 'Alice')

  const sorted = parity.sortClientAccounts([
    { id: '4', accountType: 'PROP', createTime: '2026-01-01' },
    { id: '3', accountType: 'DEMO', createTime: '2026-01-01' },
    { id: '2', accountType: 'REAL', createTime: '2026-02-01' },
    { id: '1', accountType: 'REAL', createTime: '2026-01-01' },
    { id: '5', accountType: 'CONTEST', createTime: '2026-01-01' }
  ])
  assert.deepEqual(
    sorted.map((a) => a.id),
    ['1', '2', '5', '3', '4']
  )
})

test('customer & account state machines, 7-day cooling-off, expiry across all types, batch & transfer guards', () => {
  // Open account guard
  assert.equal(parity.canOpenTradeAccountForClient({ id: '1', userInfo: { status: 1, isDeleted: 0 } }).allowed, true)
  assert.equal(parity.canOpenTradeAccountForClient({ id: '1', userInfo: { status: 0, isDeleted: 0 } }).allowed, false)
  assert.equal(parity.canOpenTradeAccountForClient({ id: '1', closureId: '99', userInfo: { status: 1, isDeleted: 0 } }).allowed, false)
  assert.equal(parity.canOpenTradeAccountForClient({ id: '1', userInfo: { status: 1, isDeleted: 1 } }).allowed, false)

  // Customer closure pre-check
  const blocked = parity.canRequestCustomerClosure([
    { id: '10', status: 'ENABLE', accountType: 'REAL' },
    { id: '11', status: 'ENABLE', accountType: 'DEMO' }
  ])
  assert.equal(blocked.allowed, false)
  assert.deepEqual(blocked.blockingAccountIds, ['10'])

  const allowed = parity.canRequestCustomerClosure([
    { id: '10', status: 'CLOSED', accountType: 'REAL' },
    { id: '11', status: 'ENABLE', accountType: 'DEMO' }
  ])
  assert.equal(allowed.allowed, true)
  assert.deepEqual(allowed.demoAccountIdsToClose, ['11'])

  // 7-day cooling-off window
  const midWindow = parity.evaluateCoolingOff('2026-06-01T00:00:00Z', '2026-06-05T00:00:00Z', 7)
  assert.equal(midWindow.inCoolingOff, true)
  assert.equal(midWindow.canRevoke, true)
  assert.equal(midWindow.canComplete, false)

  const postWindow = parity.evaluateCoolingOff('2026-06-01T00:00:00Z', '2026-06-08T00:00:01Z', 7)
  assert.equal(postWindow.inCoolingOff, false)
  assert.equal(postWindow.canComplete, true)

  // Expiry (Conflict #9: applies to Demo/Real/Contest/Prop across 3 bases)
  assert.equal(parity.isAccountExpired('LAST_VISIT', { lastVisitedTime: '2026-01-01T00:00:00Z' }, 30, '2026-02-05T00:00:00Z').expired, true)
  assert.equal(parity.isAccountExpired('LAST_TRADE', { lastTradeTime: '2026-01-25T00:00:00Z' }, 30, '2026-02-05T00:00:00Z').expired, false)

  // Batch mixed-type rejection & Real close reason requirement
  const mixed = parity.validateBatchAccountAction(
    [
      { id: '1', status: 'ENABLE', accountType: 'REAL' },
      { id: '2', status: 'ENABLE', accountType: 'DEMO' }
    ],
    'DISABLE'
  )
  assert.equal(mixed.allowed, false)
  assert.match(mixed.error, /账户类型不同/)

  const realNoReason = parity.validateBatchAccountAction([{ id: '1', status: 'DISABLED', accountType: 'REAL', money: '10' }], 'CLOSE')
  assert.equal(realNoReason.allowed, false)
  assert.equal(realNoReason.requiresReason, true)

  const realWithReason = parity.validateBatchAccountAction([{ id: '1', status: 'DISABLED', accountType: 'REAL', money: '10' }], 'CLOSE', {
    closeReason: 'NOT_TRADING'
  })
  assert.equal(realWithReason.allowed, true)
  assert.deepEqual(realWithReason.nonZeroBalanceIds, ['1'])

  // Transfer group currency hard-block, status+transfer block, and merged warnings
  assert.equal(
    parity.validateTransferGroup([{ id: '1', currencyUnit: 'USD', accountType: 'REAL' }], {
      id: 'g2',
      currencyUnit: 'EUR',
      accountType: 'REAL'
    }).allowed,
    false
  )
  assert.equal(
    parity.validateTransferGroup(
      [{ id: '1', currencyUnit: 'USD', accountType: 'REAL' }],
      { id: 'g2', currencyUnit: 'USD', accountType: 'REAL' },
      [],
      true
    ).allowed,
    false
  )
  const merged = parity.validateTransferGroup(
    [{ id: '1', currencyUnit: 'USD', accountType: 'REAL', orderMode: 'LOCKED_POSITION' }],
    { id: 'g2', currencyUnit: 'USD', accountType: 'PROP', orderMode: 'NETTING', supportedSymbols: ['EURUSD'] },
    ['XAUUSD']
  )
  assert.equal(merged.allowed, true)
  assert.equal(merged.warnings.length, 3)
})

test('HNW threshold (default 10000 USD), analytics buckets, stop-out/margin-call, exposure and CSV export', () => {
  assert.equal(parity.DEFAULT_HNW_THRESHOLD_USD, '10000')
  assert.equal(parity.isHighNetWorth('10000.01'), true)
  assert.equal(parity.isHighNetWorth('10000.00'), false)
  assert.equal(parity.isHighNetWorth('50000', '100000'), false)

  assert.equal(parity.calculateRoiPercent('1200', '1000', '100'), '30.00')
  assert.equal(parity.bucketAssetDistribution(['500', '2500', '600000']).length, 7)
  assert.equal(parity.bucketRoiDistribution(['60', '20', '-5', '-60']).length, 8)
  assert.equal(parity.bucketPnlDistribution(['20000', '500', '-15000']).length, 8)

  assert.equal(parity.isAccountStoppedOut({ equity: '-1' }), true)
  assert.equal(parity.isAccountStoppedOut({ equity: '5', remark: 'so: 19.43% / 1943.30 / 10000.00' }), true)
  assert.equal(parity.isAccountMarginCall({ marginLevel: '42', compelCloseRatio: 30, addAdvanceCharge: 50 }), true)
  assert.equal(parity.isAccountMarginCall({ marginLevel: '80', compelCloseRatio: 30, addAdvanceCharge: 50 }), false)

  const exposure = parity.computeExposureBySymbol([
    { symbol: 'EURUSD', buySell: 'BUY', orderVolume: '2.5', currentQuote: '1.10000' },
    { symbol: 'EURUSD', buySell: 'SELL', orderVolume: '1.0', currentQuote: '1.10000' }
  ])
  assert.equal(exposure.totalPositions, 2)
  assert.equal(exposure.rows[0].netVolume, '1.50')

  const csv = parity.exportClientsToCsv(
    [
      {
        id: '9007199254740993999',
        userInfo: { phone: '1234567', email: 'alex@example.com', lastLoginIp: '10.20.30.40', status: 1 },
        profile: { tags: ['活跃'] }
      }
    ],
    { masked: true }
  )
  assert.ok(csv.includes('9007199254740993999'))
  assert.ok(csv.includes('12***67'))
  assert.ok(csv.includes('a**x@example.com'))
  assert.ok(csv.includes('10.20.*.*'))
})

test('filtered export checks all server pages even with an empty page after account filters', async () => {
  const pages = [[{ id: 'A', money: '0' }], [{ id: '9007199254740993999', money: '-3.50000001', address: 'private' }]]
  const rows = await collectCsvRows(
    async ({ current }) => ({ success: true, data: { total: '2', current, records: pages[current - 1] } }),
    (page) => page.filter((row) => row.money !== '0')
  )
  assert.equal(
    buildFilteredCsv(rows, { fields: ['id', 'money'] }, (field) => field),
    "id,money\r\n'9007199254740993999,-3.50000001"
  )
})

test('filtered export never returns a partial file when the next page fails, repeats or disappears', async () => {
  for (const response of [
    { success: false },
    { success: true, data: { total: 2, current: 1, records: [{}] } },
    { success: true, data: { total: 2, current: 2, records: [] } },
    { success: true, data: { total: 3, current: 2, records: [{}] } }
  ]) {
    await assert.rejects(
      collectCsvRows(async ({ current }) => (current === 1 ? { success: true, data: { total: 2, records: [{}] } } : response))
    )
  }
  await assert.rejects(
    collectCsvRows(async () => ({ success: true, data: { total: 50001, records: [{}] } })),
    RangeError
  )
})

test('client CSV keeps masking and escapes formulas, delimiters and leading zeros', () => {
  const csv = parity.exportClientsToCsv([{ id: '007', firstName: ' =1+2', userInfo: { phone: '1234567' }, profile: { tags: ['a,"b"'] } }])
  assert.ok(csv.includes("'007,,' =1+2,12***67,"))
  assert.ok(csv.includes('"a,""b"""'))
})
