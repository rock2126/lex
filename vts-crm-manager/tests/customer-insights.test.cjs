const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const test = require('node:test')
const ts = require('typescript')
const dayjs = require('dayjs')

const file = path.join(__dirname, '../src/pages/admin/customer/insights/model.ts')
const mod = new Module(file, module)
mod.paths = module.paths
mod._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  }).outputText,
  file
)
const { completeTrend, distribution } = mod.exports

test('trend fills missing calendar days without obscuring actual counts', () => {
  const raw = { day: '2024-02-29', registrations: 4, openingCustomers: 2, tradingCustomers: 3 }
  const result = completeTrend(dayjs('2024-02-28'), dayjs('2024-03-01'), [raw])
  assert.deepEqual(
    result.map((v) => v.day),
    ['2024-02-28', '2024-02-29', '2024-03-01']
  )
  assert.deepEqual(result[1], raw)
  assert.equal(result[0].tradingCustomers, 0)
  assert.equal(completeTrend(dayjs('2024-01-01'), dayjs('2025-01-01'), []).length, 0)
})
test('distribution keeps the full customer denominator and missing labels', () => {
  const rows = Array.from({ length: 10 }, () => ({ customers: 1 }))
  const data = distribution(rows, 10, 'rest', 'unknown')
  assert.equal(data[0].label, 'unknown')
  assert.deepEqual(data.at(-1), { label: 'rest', customers: 2, percent: 20 })
  assert.deepEqual(distribution([], 0, 'rest', 'unknown'), [])
})
