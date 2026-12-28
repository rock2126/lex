const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const dayjs = require('dayjs')
const fs = require('node:fs')
const helpers = {}
const js = ts.transpileModule(fs.readFileSync('src/pages/admin/message/comp/messageForm.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
}).outputText
new Function('exports', 'require', js)(helpers, require)
const { sendRequest, englishFirst, hasTemplateContent } = helpers
const draft = {
  title: ' Notice ',
  content: ' Message ',
  immediateSend: 'IMMEDIATE',
  recipientType: 'CUSTOMER',
  userUid: ['9007199254740993', '123', '123'],
  accountGroupId: ['123'],
  clientGroupIds: ['234'],
  scheduledTime: dayjs().subtract(1, 'day')
}
test('only the active recipient field is submitted and large IDs survive', () => {
  const base = { title: 'Notice', content: 'Message', immediateSend: 'IMMEDIATE' }
  assert.deepEqual(sendRequest(draft), { ...base, recipientType: 'CUSTOMER', userUid: '9007199254740993,123' })
  assert.deepEqual(sendRequest({ ...draft, recipientType: 'ACCOUNT_TYPE' }), {
    ...base,
    recipientType: 'ACCOUNT_TYPE',
    accountGroupId: '123'
  })
  assert.deepEqual(sendRequest({ ...draft, recipientType: 'CLIENT_GROUP' }), {
    ...base,
    recipientType: 'CLIENT_GROUP',
    clientGroupIds: '234'
  })
})
test('all clients requires an explicit confirmation, with no previous targeting sent', () => {
  const all = { ...draft, recipientType: 'ALL_USERS' }
  assert.equal(sendRequest(all), undefined)
  assert.deepEqual(sendRequest({ ...all, confirmAll: true }), {
    title: 'Notice',
    content: 'Message',
    immediateSend: 'IMMEDIATE',
    recipientType: 'ALL_USERS'
  })
})
test('rejects empty, unsupported, imprecise and malformed selections and blank content', () => {
  for (const userUid of [undefined, [], ['1,2'], ['0'], ['abc'], [Number.MAX_SAFE_INTEGER + 1], ['9223372036854775808']])
    assert.equal(sendRequest({ ...draft, userUid }), undefined)
  for (const values of [{ title: '  ' }, { content: '\n' }, { recipientType: 'UNKNOWN' }, { immediateSend: 'later' }])
    assert.equal(sendRequest({ ...draft, ...values }), undefined)
})
test('scheduled sends require a future minute and preserve time including midnight boundaries', () => {
  const scheduled = { ...draft, immediateSend: 'SCHEDULED' }
  for (const scheduledTime of [undefined, draft.scheduledTime, dayjs().startOf('minute'), dayjs('bad')])
    assert.equal(sendRequest({ ...scheduled, scheduledTime }), undefined)
  assert.equal(sendRequest({ ...scheduled, scheduledTime: dayjs('2099-12-31T23:59:31') }).scheduledTime, '2099-12-31 23:59:00')
})
test('the primary template is English and existing translations are retained without relabeling', () => {
  const tw = { language: 'zh-TW', title: '通知', content: '原文' }
  const en = { language: 'en-US', title: 'Notice', content: 'Body' }
  assert.deepEqual(englishFirst([tw, en]), [en, tw])
  assert.deepEqual(englishFirst([tw]), [{ language: 'en-US', title: '', content: '' }, tw])
  for (const value of ['', '   ', '<p><br/></p>', '<p>&nbsp;\u200B</p>']) assert.equal(hasTemplateContent(value), false)
  assert.equal(hasTemplateContent('<p>Message</p>'), true)
})
