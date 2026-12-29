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

test('client groups, malformed scopes and owner-only scheduled actions stay distinct', () => {
  const info = {
    id: '9007199254740993',
    createUser: '33',
    recipientType: 'CLIENT_GROUP',
    clientGroupIds: '9007199254740994,42',
    immediateSend: 'SCHEDULED',
    scheduledTime: '2099-12-31 23:59:00',
    status: 'SENDING'
  }
  assert.equal(helpers.recipientIds(info), info.clientGroupIds)
  assert.equal(helpers.hasAudience(info), true)
  for (const override of [{ recipientType: 'UNKNOWN' }, { recipientType: 'ALL_USERS' }, { clientGroupIds: '1,' }, { userUid: '9' }]) {
    assert.equal(helpers.hasAudience({ ...info, ...override }), false)
  }
  assert.equal(helpers.canManageSchedule(info, '33'), true)
  assert.equal(helpers.canManageSchedule(info, '34'), false)
  for (const override of [
    { status: 'SUCCESS' },
    { status: 'CANCELLED' },
    { immediateSend: 'IMMEDIATE' },
    { scheduledTime: '2001-01-01' }
  ]) {
    assert.equal(helpers.canManageSchedule({ ...info, ...override }, '33'), false)
  }
})

test('length limits include programmatic template fills and differ by channel', () => {
  const valid = { ...draft, title: 'a'.repeat(64), content: 'b'.repeat(255) }
  assert.ok(sendRequest(valid))
  assert.equal(sendRequest({ ...valid, title: valid.title + 'a' }), undefined)
  assert.equal(sendRequest({ ...valid, content: valid.content + 'b' }), undefined)
  assert.ok(sendRequest({ ...valid, title: 'a'.repeat(512), content: 'b'.repeat(256) }, true))
  assert.equal(sendRequest({ ...valid, title: 'a'.repeat(513) }, true), undefined)
  assert.equal(sendRequest({ ...valid, title: 'a\nb' }, true), undefined)
})

test('the actual send form submits edits only to update, copies preserve groups, views never send', async () => {
  const calls = []
  function load(path, modules) {
    const out = {}
    const code = ts.transpileModule(fs.readFileSync('src/' + path, 'utf8'), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
    }).outputText
    new Function('exports', 'require', code)(out, (name) => modules[name] || (name.startsWith('@') ? {} : require(name)))
    return out
  }
  const api = {
    '@/utils/request': {
      request: async (path, options) => {
        calls.push({ path, ...options })
        return { success: true }
      }
    }
  }
  const send = load('pages/admin/message/comp/SendModal.tsx', {
    'react/jsx-runtime': { jsx: (tag, props) => props, jsxs: (tag, props) => props },
    react: { useRef: (current) => ({ current }) },
    '@umijs/max': { useIntl: () => ({ locale: 'en-US', formatMessage: ({ id }) => id }), useAccess: () => ({ canAction: () => true }) },
    '@ant-design/pro-components': { ProFormRadio: {} },
    ahooks: { useRequest: () => ({}) },
    antd: { Form: { useForm: () => [{}], useWatch: () => 'CLIENT_GROUP' }, message: { info: () => {} } },
    '@/constants/enum': { getEnum: () => ({ enumToOptions: () => [] }) },
    '@/services/api/message/messageSend': load('services/api/message/messageSend/index.ts', api),
    '@/services/api/email/emailSend': load('services/api/email/emailSend/index.ts', api),
    './messageForm': helpers
  }).default
  const info = {
    id: '9007199254740993',
    title: 'Notice',
    content: 'Body',
    recipientType: 'CLIENT_GROUP',
    clientGroupIds: '9007199254740995,7',
    immediateSend: 'SCHEDULED',
    scheduledTime: '2099-12-31 23:59:00'
  }
  const { deriveNotificationStatus } = load('pages/admin/message/notification/logic.ts', {})
  assert.equal(deriveNotificationStatus({ ...info, status: 'FAIL' }), 'FAILED')
  assert.equal(deriveNotificationStatus({ ...info, status: 'SUCCESS' }), 'PUBLISHED')
  assert.equal(deriveNotificationStatus({ ...info, status: 'UNKNOWN' }), 'UNKNOWN')
  assert.equal(deriveNotificationStatus({ ...info, status: 'SENDING', scheduledTime: '2001-01-01' }), 'PENDING')
  const props = { info, reload: () => {}, onClose: () => {} }
  for (const channel of ['email', 'station-msg']) {
    const view = send({ ...props, channel })
    assert.equal(await view.onFinish(view.initialValues), false)
    const edit = send({ ...props, channel, mode: 'edit' })
    assert.equal(await edit.onFinish({ ...edit.initialValues, immediateSend: 'IMMEDIATE' }), false)
    assert.equal(await edit.onFinish(edit.initialValues), true)
  }
  const copy = send({ ...props, channel: 'station-msg', mode: 'copy' })
  assert.equal(await copy.onFinish(copy.initialValues), true)
  assert.deepEqual(
    calls.map(({ path }) => path),
    [
      '/api/blade-email/emailApi/emailSend/update',
      '/api/blade-message/message/messageSend/update',
      '/api/blade-message/message/messageSend/save'
    ]
  )
  assert.deepEqual(
    calls.map(({ data }) => data.id),
    [info.id, info.id, undefined]
  )
  for (const { data } of calls) {
    assert.equal(data.recipientType, 'CLIENT_GROUP')
    assert.equal(data.clientGroupIds, info.clientGroupIds)
  }
})
