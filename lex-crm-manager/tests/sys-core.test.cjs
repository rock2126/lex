const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

function loadTsModule(relPath) {
  const fullPath = path.resolve(__dirname, '..', relPath)
  const source = fs.readFileSync(fullPath, 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  })
  const mod = { exports: {} }
  const fn = new Function('exports', 'require', 'module', outputText)
  fn(mod.exports, require, mod)
  return mod.exports
}

const timeModel = loadTsModule('src/pages/admin/system/timeSetting/model.ts')
const holidayModel = loadTsModule('src/pages/admin/system/holiday/model.ts')
const versionModel = loadTsModule('src/pages/admin/version/model.ts')
const logModel = loadTsModule('src/pages/admin/logs/StructuredAuditLog/model.ts')

// ============================================================
// 1. System Time — Weekly Multi-Sub-Session & Daily Init Time
// ============================================================
test('timeSetting: validates monotonic multi-sub-sessions and rejects overlap with exact message', () => {
  const valid = timeModel.validateDaySessions([
    { start: '00:00', end: '09:00' },
    { start: '10:00', end: '12:00' },
    { start: '15:00', end: '24:00' }
  ])
  assert.equal(valid.valid, true)

  const touching = timeModel.validateDaySessions([
    { start: '00:00', end: '12:00' },
    { start: '12:00', end: '24:00' }
  ])
  assert.equal(touching.valid, true)

  const closed = timeModel.validateDaySessions([{ start: '00:00', end: '00:00' }])
  assert.equal(closed.valid, true)

  const overlap = timeModel.validateDaySessions([
    { start: '00:00', end: '12:00' },
    { start: '11:30', end: '24:00' }
  ])
  assert.equal(overlap.valid, false)
  assert.equal(overlap.code, 'OVERLAP')
  assert.equal(overlap.message, '子时段之间不允许出现交叉！')

  const mixedClosed = timeModel.validateDaySessions([
    { start: '00:00', end: '00:00' },
    { start: '10:00', end: '12:00' }
  ])
  assert.equal(mixedClosed.valid, false)
  assert.equal(mixedClosed.code, 'CLOSED_MIXED')
})

test('timeSetting: validates daily market init time against all-full-day and partial multi-session schedules', () => {
  const allFull = timeModel.createDefaultWeeklySchedule()
  assert.equal(timeModel.validateDailyInitTime('00:00', allFull).valid, true)
  const nonMidnight = timeModel.validateDailyInitTime('05:00', allFull)
  assert.equal(nonMidnight.valid, false)
  assert.equal(nonMidnight.message, '初始化时间不能与行情时段重叠')

  const partial = timeModel.createDefaultWeeklySchedule()
  partial.monday = [
    { start: '09:00', end: '12:00' },
    { start: '13:00', end: '17:00' }
  ]
  partial.sunday = [{ start: '00:00', end: '00:00' }]

  // Boundary & gap values allowed (prev_end <= init <= curr_start)
  assert.equal(timeModel.validateDailyInitTime('12:00', partial).valid, true)
  assert.equal(timeModel.validateDailyInitTime('12:30', partial).valid, true)
  assert.equal(timeModel.validateDailyInitTime('13:00', partial).valid, true)
  assert.equal(timeModel.validateDailyInitTime('00:00', partial).valid, true)

  // Strictly inside an active session is blocked
  const inside = timeModel.validateDailyInitTime('10:30', partial)
  assert.equal(inside.valid, false)
  assert.equal(inside.conflictDay, 'monday')
  assert.equal(inside.message, '初始化时间不能与行情时段重叠')
})

test('timeSetting: parses timezone offset and computes next init countdown accurately', () => {
  assert.equal(timeModel.parseTimeZoneOffsetHours('GMT+8'), 8)
  assert.equal(timeModel.parseTimeZoneOffsetHours('UTC -05:00'), -5)
  assert.equal(timeModel.formatTimeZoneForBackend(8), 'GMT+8')
  assert.equal(timeModel.formatTimeZoneForBackend(-4), 'GMT-4')

  // 2026-07-03 10:15 UTC -> in UTC+8 it is 18:15; next 20:00 is 1h 45m away
  const nowMs = Date.UTC(2026, 6, 3, 10, 15, 0)
  const countdown = timeModel.computeNextInitCountdown('20:00', 8, nowMs)
  assert.equal(countdown.hours, 1)
  assert.equal(countdown.minutes, 45)
})

// ============================================================
// 2. Holiday — Precedence Evaluator, RepeatYear & Reorder
// ============================================================
test('holiday: evaluates first-allow-overrides-later-deny exactly per prototype example #1', () => {
  const rules = [
    {
      id: '1',
      startTime: '2014-01-01 00:00:00',
      endTime: '2014-01-01 00:00:00',
      symbols: '*',
      status: 'ENABLE',
      repeatYear: false,
      describeInfo: 'Deny All'
    },
    {
      id: '2',
      startTime: '2014-01-01 10:00:00',
      endTime: '2014-01-01 12:00:00',
      symbols: 'Forex/*',
      status: 'ENABLE',
      repeatYear: false,
      describeInfo: 'Allow Forex AM'
    },
    {
      id: '3',
      startTime: '2014-01-01 13:00:00',
      endTime: '2014-01-01 22:00:00',
      symbols: 'Forex/*',
      status: 'ENABLE',
      repeatYear: false,
      describeInfo: 'Allow Forex PM'
    },
    {
      id: '4',
      startTime: '2014-01-01 00:00:00',
      endTime: '2014-01-01 00:00:00',
      symbols: '*',
      status: 'ENABLE',
      repeatYear: false,
      describeInfo: 'Late Deny All (ignored for Forex)'
    }
  ]

  const forexRes = holidayModel.evaluateHolidayRules(rules, 'Forex/EURUSD', '2014-01-01')
  assert.equal(forexRes.isAffected, true)
  assert.equal(forexRes.isFullDayBlocked, false)
  assert.deepEqual(
    forexRes.allowedIntervals.map((iv) => `${iv.start}-${iv.end}`),
    ['10:00-12:00', '13:00-22:00']
  )
  assert.deepEqual(forexRes.shadowedRuleIds, ['4'])

  const metalsRes = holidayModel.evaluateHolidayRules(rules, 'Metals/XAUUSD', '2014-01-01')
  assert.equal(metalsRes.isAffected, true)
  assert.equal(metalsRes.isFullDayBlocked, true)
  assert.deepEqual(metalsRes.allowedIntervals, [])

  const warnings = holidayModel.detectShadowedDenyRules(rules)
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0].shadowedRuleId, '4')
  assert.equal(warnings[0].shadowedByRuleId, '2')
})

test('holiday: evaluates multi-symbol specific & group allow overrides and repeatYear month/day matching', () => {
  const rules = [
    {
      id: '10',
      startTime: '2025-04-01 00:00:00',
      endTime: '2025-04-01 00:00:00',
      symbols: '*',
      status: 'ENABLE',
      repeatYear: false
    },
    {
      id: '11',
      startTime: '2025-04-01 01:00:00',
      endTime: '2025-04-01 06:00:00',
      symbols: 'Forex\\GBPUSD',
      status: 'ENABLE',
      repeatYear: false
    },
    {
      id: '12',
      startTime: '2025-04-01 10:00:00',
      endTime: '2025-04-01 13:00:00',
      symbols: 'Forex/*',
      status: 'ENABLE',
      repeatYear: false
    },
    {
      id: '13',
      startTime: '2000-12-25 00:00:00',
      endTime: '2000-12-25 00:00:00',
      symbols: '*',
      status: 'ENABLE',
      repeatYear: true,
      describeInfo: 'Christmas'
    },
    {
      id: '14',
      startTime: '2000-12-25 08:00:00',
      endTime: '2000-12-25 12:00:00',
      symbols: 'Forex/*',
      status: 'DISABLED',
      repeatYear: true
    }
  ]

  const gbp = holidayModel.evaluateHolidayRules(rules, 'Forex/GBPUSD', '2025-04-01')
  assert.deepEqual(
    gbp.allowedIntervals.map((iv) => `${iv.start}-${iv.end}`),
    ['01:00-06:00', '10:00-13:00']
  )

  const eur = holidayModel.evaluateHolidayRules(rules, 'Forex/EURUSD', '2025-04-01')
  assert.deepEqual(
    eur.allowedIntervals.map((iv) => `${iv.start}-${iv.end}`),
    ['10:00-13:00']
  )

  // Annual repeatYear matches any year; disabled rule #14 is ignored
  const xmas = holidayModel.evaluateHolidayRules(rules, 'Forex/EURUSD', '2028-12-25')
  assert.equal(xmas.isAffected, true)
  assert.equal(xmas.isFullDayBlocked, true)
  assert.equal(holidayModel.formatHolidayDateDisplay(rules[3]), '****.12.25')

  // Reorder helper & symbol deduplication
  assert.deepEqual(holidayModel.reorderHolidayList(['a', 'b', 'c'], 1, 'up'), ['b', 'a', 'c'])
  assert.deepEqual(holidayModel.reorderHolidayList(['a', 'b', 'c'], 1, 'down'), ['a', 'c', 'b'])
  assert.deepEqual(holidayModel.parseHolidaySymbols('Forex\\*, Forex/* ; Metals/XAUUSD'), ['Forex/*', 'Metals/XAUUSD'])
})

// ============================================================
// 3. Version Updates — Coverage Pie, Area Chart & Force Policy
// ============================================================
test('version: aggregates top 9 coverage slices and groups tail into Other', () => {
  const raw = Array.from({ length: 12 }, (_, idx) => ({
    version: `V1.${idx}.0`,
    deviceCount: (12 - idx) * 10
  }))
  const slices = versionModel.aggregateVersionCoverage(raw, 9, 'Other')
  assert.equal(slices.length, 10)
  assert.equal(slices[0].name, 'V1.0.0')
  assert.equal(slices[9].name, 'Other')
  // Tail = 30 + 20 + 10 = 60
  assert.equal(slices[9].value, 60)
  const pctSum = slices.reduce((acc, s) => acc + s.percentage, 0)
  assert.ok(Math.abs(pctSum - 100) < 0.1)
})

test('version: builds 24h hourly and 7d/30d daily progress area series accurately', () => {
  const nowMs = Date.UTC(2026, 6, 10, 12, 0, 0)
  const events = [
    { timestampMs: nowMs - 2 * 3600 * 1000, count: 15 },
    { timestampMs: nowMs - 1 * 3600 * 1000, count: 25 },
    { timestampMs: nowMs - 3 * 86400 * 1000, count: 40 }
  ]

  const s24 = versionModel.buildUpdateProgressSeries(events, '24h', nowMs)
  assert.equal(s24.granularity, 'hour')
  assert.equal(s24.labels.length, 24)
  assert.equal(s24.totalUpdatedInRange, 40)
  assert.equal(s24.cumulativeCounts[23], 40)

  const s7 = versionModel.buildUpdateProgressSeries(events, '7d', nowMs)
  assert.equal(s7.granularity, 'day')
  assert.equal(s7.labels.length, 7)
  assert.equal(s7.totalUpdatedInRange, 80)
})

test('version: evaluates force-update cascade, deleted-version exclusion, and scheduled push rules', () => {
  const versions = [
    { id: '1', versionId: 96, versionNumber: '1.0.0', device: 'ios', status: 'update_prompt', pushStatus: 'pushed' },
    { id: '2', versionId: 100, versionNumber: '1.1.0', device: 'ios', status: 'mandatory_update', pushStatus: 'pushed' },
    {
      id: '3',
      versionId: 102,
      versionNumber: '1.2.0',
      device: 'ios',
      status: 'update_prompt',
      pushStatus: 'pushed',
      updateContent: 'Latest 1.2.0 notes'
    }
  ]

  // Version 96 -> 102 has intermediate force version 100 => forceUpdate=true, target=102
  const forced = versionModel.evaluateClientUpdatePolicy(96, 'ios', versions)
  assert.equal(forced.needsUpdate, true)
  assert.equal(forced.forceUpdate, true)
  assert.equal(forced.targetVersion.versionId, 102)
  assert.deepEqual(forced.blockingForceVersionIds, [100])

  // Deleting version 100 removes force-update trigger
  const afterDelete = versions.map((v) => (v.versionId === 100 ? { ...v, pushStatus: 'deleted' } : v))
  const optional = versionModel.evaluateClientUpdatePolicy(96, 'ios', afterDelete)
  assert.equal(optional.needsUpdate, true)
  assert.equal(optional.forceUpdate, false)
  assert.equal(optional.targetVersion.versionId, 102)

  // Already on latest
  assert.equal(versionModel.evaluateClientUpdatePolicy(102, 'ios', versions).needsUpdate, false)

  // Scheduled push validation (local wall-clock matching DatePicker format)
  const nowMs = new Date(2026, 6, 10, 12, 0, 0).getTime()
  assert.equal(versionModel.validateScheduledPushTime('immediate', '', nowMs).valid, true)
  assert.equal(versionModel.validateScheduledPushTime('scheduled', '2026-07-10 11:00:00', nowMs).valid, false)
  assert.equal(versionModel.validateScheduledPushTime('scheduled', '2026-07-10 13:00:00', nowMs).valid, true)

  // Field editability locks
  assert.equal(versionModel.isVersionFieldEditable('pushed', 'device'), false)
  assert.equal(versionModel.isVersionFieldEditable('pushed', 'pushTime'), false)
  assert.equal(versionModel.isVersionFieldEditable('pushed', 'updateContent'), true)
  assert.equal(versionModel.isVersionFieldEditable('deleted', 'updateContent'), false)
})

// ============================================================
// 4. Structured Audit Logs — Prefix, 12 Categories, Pivot & CSV
// ============================================================
test('auditLog: enforces 12 categories and removes >3-month stale presets/ranges', () => {
  assert.equal(logModel.AUDIT_LOG_CATEGORIES.length, 12)
  assert.equal(logModel.AUDIT_TIME_PRESETS.length, 6)
  const keys = logModel.AUDIT_TIME_PRESETS.map((p) => p.key)
  assert.ok(!keys.includes('last_6_months'))
  assert.ok(!keys.includes('all_time'))

  assert.equal(logModel.validateAuditDateRange('2026-04-01', '2026-06-30').valid, true)
  assert.equal(logModel.validateAuditDateRange('2026-01-01', '2026-07-01').valid, false)
})

test('auditLog: parses [Module/Entity]: Action prefix precedence, entity pivots, filtering and CSV', () => {
  const tradeLog = logModel.parseStructuredLog({
    id: '501',
    createTime: '2026-07-01 12:30:45',
    source: 'OneZero',
    content: '[666668]: deal performed [#6175 buy 0.01 EURUSD at 1.02885]',
    type: 'trade',
    level: 'INFO'
  })
  assert.equal(tradeLog.category, 'trade')
  assert.equal(tradeLog.level, 'INFO')
  assert.equal(tradeLog.belongAccount, '666668')
  assert.equal(tradeLog.belongOrder, '6175')
  assert.equal(tradeLog.belongSymbol, 'EURUSD')
  assert.equal(tradeLog.content, '[666668]: deal performed [#6175 buy 0.01 EURUSD at 1.02885]')

  const pivots = logModel.getEntityPivots(tradeLog)
  assert.deepEqual(
    pivots.map((p) => `${p.kind}:${p.value}`),
    ['account:666668', 'order:6175', 'symbol:EURUSD']
  )

  // Prefix precedence: belongGroup > belongUser > belongOrder > belongSymbol
  const groupLog = logModel.parseStructuredLog({
    id: '502',
    createTime: '2026-07-01 12:35:00',
    createBy: 'admin1',
    remoteIp: '10.0.0.5',
    title: 'updated spread config',
    belongGroup: 'WH_USD',
    belongUser: '234123',
    belongSymbol: 'EURUSD'
  })
  assert.equal(groupLog.prefixTarget, 'WH_USD')
  assert.equal(groupLog.content, '[WH_USD]: updated spread config')
  assert.equal(groupLog.sourceIp, '10.0.0.5')

  // Fallback to [Module]: Action when no entity present
  const sysLog = logModel.parseStructuredLog({
    id: '503',
    createTime: '2026-07-01 12:40:00',
    createBy: 'admin1',
    title: 'updated holiday rule',
    requestUri: '/api/trade-core/coreApi/holiday/submit'
  })
  assert.equal(sysLog.category, 'system')
  assert.equal(sysLog.content, '[System]: updated holiday rule')

  // Filter by entity pivot + category
  const filtered = logModel.filterStructuredLogs([tradeLog, groupLog, sysLog], {
    keyword: '6175',
    categories: ['trade']
  })
  assert.equal(filtered.length, 1)
  assert.equal(filtered[0].id, '501')

  // Copy line & CSV format
  assert.equal(
    logModel.formatCopyLine(tradeLog),
    '2026-07-01 12:30:45.000, OneZero, [666668]: deal performed [#6175 buy 0.01 EURUSD at 1.02885]'
  )
  const csv = logModel.buildAuditLogCsv([tradeLog, groupLog], 'zh-CN')
  const lines = csv.split('\r\n')
  assert.equal(lines[0], '时间,等级,类别,来源,内容')
  assert.equal(lines.length, 3)
  assert.ok(lines[1].includes('2026-07-01 12:30:45.000,普通,交易,OneZero'))
  assert.ok(lines[2].includes('admin1 (10.0.0.5)'))
})

test('auditLog: CSV includes only matching visible content and protects spreadsheet formulas', () => {
  const rows = [
    logModel.parseStructuredLog({ title: 'Trade ok', level: 'INFO', type: 'trade' }),
    logModel.parseStructuredLog({ title: 'Trade failed', level: 'ERROR', type: 'trade', source: '=1+1', params: 'private' }),
    logModel.parseStructuredLog({ title: 'Funding failed', level: 'ERROR', type: 'funding' })
  ]
  const items = logModel.filterStructuredLogs(rows, { level: 'ERROR', categories: ['trade'], keyword: 'trade' })
  const csv = logModel.buildAuditLogCsv(items, 'en-US')
  assert.equal(csv, "Time,Level,Category,Source,Content\r\n'--,Error,Trade,'=1+1,[Trade]: Trade failed")
  const prefixed = logModel.buildAuditLogCsv([{ ...items[0], source: '  +1' }], 'en-US')
  assert.match(prefixed, /,'  \+1,/)
})

test('daily initialization uses the configured server offset and keeps wall-clock values intact', () => {
  const normalize = timeModel.normalizeDailyInitTime
  assert.equal(normalize('2024-08-21T16:00:00.000Z', 8), '00:00')
  assert.equal(normalize('2024-08-22T00:00:00+08:00', -5), '11:00')
  assert.equal(normalize('2024-08-21T21:05:00Z', 5.5), '02:35')
  assert.equal(normalize('09:45', 8), '09:45')
  assert.equal(normalize('invalid', 8), 'invalid')
  assert.equal(timeModel.validateDailyInitTime(normalize('24:00', 8), timeModel.createDefaultWeeklySchedule()).valid, false)
})
