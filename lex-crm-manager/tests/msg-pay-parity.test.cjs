const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const dayjs = require('dayjs')

function load(filePath, resolve = require) {
  const exports = {}
  const js = ts.transpileModule(fs.readFileSync(filePath, 'utf8'), {
    fileName: filePath,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    }
  }).outputText
  new Function('require', 'exports', js)(resolve, exports)
  return exports
}

const templateRules = load('src/pages/admin/message/comp/templateRules.ts')
const notificationLogic = load('src/pages/admin/message/notification/logic.ts')
const fundingAnalysis = load('src/pages/admin/payment/report/customerDepositWithdrawlReport/analysis.ts')

test('1-enabled-per-type guard for email (excluding Other) and 1-enabled-per-scene guard for station messages', () => {
  const existing = [
    { id: '1', code: 'MARGIN_CALL', title: 'Old Margin', sendSwitch: true },
    { id: '2', code: 'MARGIN_CALL', title: 'Disabled Margin', sendSwitch: false },
    { id: '3', code: 'OTHER', title: 'Custom 1', sendSwitch: true },
    { id: '4', code: 'DEPOSIT_SUCCESS', title: 'Old Deposit', sendSwitch: true }
  ]

  const emailConflicts = templateRules.findConflictingEnabledTemplates(
    existing,
    { id: '9', code: 'MARGIN_CALL' },
    'email'
  )
  assert.deepEqual(
    emailConflicts.map((item) => item.id),
    ['1']
  )

  // Editing the same record must not conflict with itself
  assert.deepEqual(
    templateRules.findConflictingEnabledTemplates(existing, { id: '1', code: 'MARGIN_CALL' }, 'email'),
    []
  )

  // "OTHER" / "其它" email templates are exempt from the 1-enabled-per-type constraint
  assert.deepEqual(
    templateRules.findConflictingEnabledTemplates(existing, { id: '10', code: 'OTHER' }, 'email'),
    []
  )
  assert.deepEqual(
    templateRules.findConflictingEnabledTemplates(existing, { id: '11', code: '其它' }, 'email'),
    []
  )

  // Station message 1-enabled-per-scene conflict
  const stationConflicts = templateRules.findConflictingEnabledTemplates(
    existing,
    { id: '20', code: 'DEPOSIT_SUCCESS' },
    'station'
  )
  assert.deepEqual(
    stationConflicts.map((item) => item.id),
    ['4']
  )
})

test('station message catalog covers all 27 scenes (7 system + 20 trade) and validates channels/push position', () => {
  assert.equal(templateRules.STATION_SCENE_CATALOG.length, 27)
  const systemScenes = templateRules.STATION_SCENE_CATALOG.filter((s) => s.category === 'SYSTEM')
  const tradeScenes = templateRules.STATION_SCENE_CATALOG.filter((s) => s.category === 'TRADE')
  assert.equal(systemScenes.length, 7)
  assert.equal(tradeScenes.length, 20)
  assert.equal(new Set(templateRules.STATION_SCENE_CATALOG.map((s) => s.code)).size, 27)
  assert.equal(templateRules.getStationSceneLabel('DEPOSIT_SUCCESS', 'zh-CN'), '存款成功')
  assert.equal(templateRules.getStationSceneLabel('FORCE_CLOSE_NOTICE', 'en-US'), 'Forced Liquidation Notice')

  assert.deepEqual(templateRules.validatePushChannelsAndPosition([], 'BOTH', true, 'T', 'B'), {
    valid: false,
    reason: 'channel'
  })
  assert.deepEqual(templateRules.validatePushChannelsAndPosition(['APP'], 'BOTH', true, '  ', 'Body'), {
    valid: false,
    reason: 'content'
  })
  assert.deepEqual(templateRules.validatePushChannelsAndPosition(['APP', 'WEB'], 'BOTH', true, 'Title', 'Body'), {
    valid: true
  })
})

test('email send lifecycle status matrix and shared header/footer validation', () => {
  assert.equal(templateRules.canCancelEmailSend('PENDING', 'SCHEDULED'), true)
  assert.equal(templateRules.canCancelEmailSend('SENDING', 'SCHEDULED'), true)
  assert.equal(templateRules.canCancelEmailSend('SENDING', 'IMMEDIATE'), false)
  assert.equal(templateRules.canCancelEmailSend('SUCCESS', 'SCHEDULED'), false)

  assert.ok(templateRules.getAllowedEmailSendActions('DRAFT', 'IMMEDIATE').includes('edit'))
  assert.ok(!templateRules.getAllowedEmailSendActions('SUCCESS', 'IMMEDIATE').includes('edit'))
  assert.ok(templateRules.getAllowedEmailSendActions('FAIL', 'IMMEDIATE').includes('send'))

  const invalidHeader = templateRules.validateEmailHeaderFooter(templateRules.DEFAULT_EMAIL_HEADER_FOOTER)
  assert.equal(invalidHeader.valid, false)
  assert.ok(invalidHeader.errors.includes('backgroundImageUrl'))
  assert.ok(invalidHeader.errors.includes('logoUrl'))
  assert.ok(invalidHeader.errors.includes('companyIntroByLang.en-US'))
  assert.ok(invalidHeader.errors.includes('copyright'))

  const validHeader = templateRules.validateEmailHeaderFooter({
    ...templateRules.DEFAULT_EMAIL_HEADER_FOOTER,
    backgroundImageUrl: 'https://cdn.example.com/bg.png',
    logoUrl: 'https://cdn.example.com/logo.png',
    companyIntroByLang: { 'en-US': 'Trusted broker.' },
    copyright: '© 2026 LEX'
  })
  assert.equal(validHeader.valid, true)
})

test('announcement start/end time locks, window validation, and pinned-first sorting', () => {
  const now = dayjs('2026-06-15 12:00:00')

  // Future scheduled announcement: neither start nor end locked
  assert.deepEqual(
    notificationLogic.getNotificationTimeLocks(
      { startTime: '2026-06-20 09:00:00', endTime: '2026-06-25 09:00:00', status: 'PENDING' },
      now
    ),
    { startLocked: false, endLocked: false }
  )

  // Already published (past start, future end): start locked, end still editable
  assert.deepEqual(
    notificationLogic.getNotificationTimeLocks(
      { startTime: '2026-06-10 09:00:00', endTime: '2026-06-25 09:00:00', status: 'PUBLISHED' },
      now
    ),
    { startLocked: true, endLocked: false }
  )

  // Expired: both start and end locked
  assert.deepEqual(
    notificationLogic.getNotificationTimeLocks(
      { startTime: '2026-06-01 09:00:00', endTime: '2026-06-12 09:00:00', status: 'EXPIRED' },
      now
    ),
    { startLocked: true, endLocked: true }
  )

  // Window validation rejects end before start and past start when unlocked
  assert.deepEqual(
    notificationLogic.validateNotificationWindow(dayjs('2026-06-14 10:00:00'), null, { startLocked: false, endLocked: false }, now),
    { valid: false, reason: 'start_past' }
  )
  assert.deepEqual(
    notificationLogic.validateNotificationWindow(
      dayjs('2026-06-20 10:00:00'),
      dayjs('2026-06-19 10:00:00'),
      { startLocked: false, endLocked: false },
      now
    ),
    { valid: false, reason: 'end_before_start' }
  )
  assert.deepEqual(
    notificationLogic.validateNotificationWindow(
      dayjs('2026-06-10 10:00:00'),
      dayjs('2026-06-20 10:00:00'),
      { startLocked: true, endLocked: false },
      now
    ),
    { valid: true }
  )

  // Pinned items sort first by createTime desc, then unpinned by createTime desc
  const sorted = notificationLogic.sortNotifications([
    { id: '1', pinned: false, createTime: '2026-06-15 10:00:00' },
    { id: '2', pinned: true, createTime: '2026-06-10 10:00:00' },
    { id: '3', pinned: true, createTime: '2026-06-14 10:00:00' },
    { id: '4', pinned: false, createTime: '2026-06-15 11:00:00' }
  ])
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['3', '2', '4', '1']
  )
})

test('7-tier funding amount bucketing and credit KPIs preserve big.js precision', () => {
  assert.equal(fundingAnalysis.bands.length, 7)
  const samples = ['0', '999.99999999', '1000', '5000', '10000', '50000', '100000', '500000', '9007199254740993.25']
  const buckets = fundingAnalysis.bucketAccountAmounts(samples)
  assert.deepEqual(
    buckets.map((b) => b.count),
    [2, 1, 1, 1, 1, 1, 2]
  )
  assert.equal(buckets[0].pct, '22.22')
  assert.equal(buckets[6].pct, '22.22')

  const credit = fundingAnalysis.creditSummary(
    {
      totals: [
        { direction: 'credit_in', currency: 'USD', amount: '0', orders: 2, customers: 2, lifetime: '1000000000000000.05', today: '500.25' },
        { direction: 'credit_out', currency: 'USD', amount: '0', orders: 1, customers: 1, lifetime: '1000000000000000.01', today: '200.10' }
      ],
      trend: [],
      distribution: []
    },
    'USD'
  )
  assert.equal(credit.creditNetTotal, '0.04')
  assert.equal(credit.creditNetToday, '300.15')
})

test('all 11 balance ledger types resolve labels and operator attribution follows Client/Manager/CRM/system rules', () => {
  assert.equal(fundingAnalysis.LEDGER_BALANCE_TYPES.length, 11)
  const expected = [
    ['DEPOSIT', 'Deposit'],
    ['WITHDRAW', 'Withdraw'],
    ['CREDIT_IN', 'Credit In'],
    ['CREDIT_OUT', 'Credit Out'],
    ['COMMISSION', 'Commission'],
    ['INTEREST', 'Interest'],
    ['TAX', 'Tax'],
    ['DIVIDEND', 'Dividend'],
    ['BONUS', 'Bonus'],
    ['CHARGE', 'Charge'],
    ['CORRECTION', 'Correction']
  ]
  for (const [code, label] of expected) {
    assert.equal(fundingAnalysis.getLedgerTypeLabel(code, 'en-US'), label)
  }

  assert.deepEqual(fundingAnalysis.formatLedgerOperator({ actor: 'customer', clientName: 'Alice' }), {
    kind: 'client',
    label: 'Alice'
  })
  assert.deepEqual(fundingAnalysis.formatLedgerOperator({ actor: 'admin_bob', actorType: 'manager' }), {
    kind: 'manager',
    label: 'admin_bob'
  })
  assert.deepEqual(fundingAnalysis.formatLedgerOperator({ actor: 'CRM' }), {
    kind: 'crm',
    label: 'CRM'
  })
  assert.deepEqual(fundingAnalysis.formatLedgerOperator({ actor: 'system' }), {
    kind: 'system',
    label: 'system'
  })
})

test('feedback service marks 404/501 responses as backendPending without throwing', async () => {
  const feedbackApi = load('src/services/api/crm/feedback/index.ts', (name) => {
    assert.equal(name, '@/utils/request')
    return {
      request: async () => ({ success: false, status: 404, message: '404 Not Found' })
    }
  })
  const res = await feedbackApi.getFeedbackList({ current: 1, size: 20 })
  assert.equal(res.success, false)
  assert.equal(res.backendPending, true)
})
