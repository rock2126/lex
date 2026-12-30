const assert = require('node:assert/strict')
const { test, after, afterEach } = require('node:test')
const { createRequire, registerHooks } = require('node:module')
const { pathToFileURL } = require('node:url')
const fromClient = createRequire(require.resolve('../../lex-client/package.json'))
const { JSDOM } = fromClient('jsdom')
const { window } = new JSDOM('', { url: 'https://support.test/', pretendToBeVisual: true })
for (const key of ['window', 'document', 'Node', 'Event', 'localStorage', 'sessionStorage', 'FormData', 'File'])
  globalThis[key] = window[key]
window.HTMLElement.prototype.scrollIntoView = () => {}
window.matchMedia = () => ({ matches: false })
const React = fromClient('react')
const { render, fireEvent, screen, cleanup, act } = fromClient('@testing-library/react')

// Resolve the app runtime against the client's installed React and an offline transport.
fromClient('ts-node').register({
  transpileOnly: true,
  skipProject: true,
  compilerOptions: { module: 'CommonJS', jsx: 'react', target: 'ES2020' }
})
const requests = []
let respond
module.exports = {
  __esModule: true,
  ...React,
  default: React,
  createPortal: fromClient('react-dom').createPortal,
  async request(url, options) {
    const path = url.slice('/api/im-manager/'.length)
    requests.push({ path, ...options })
    return { success: true, data: await respond(path, options) }
  }
}
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id === '@/im/runtime' || id.endsWith('.css')) return { url: pathToFileURL(__filename).href, shortCircuit: true }
    return next(id, context)
  }
})
const { Support } = require('./Support')
const { ThreadPane } = require('./Thread')
const { supportLabels } = require('./language')
const { teamLabel } = require('./teams')
const { labels: picker } = require('./emoji/labels')
const { attachmentLabels, centerLabels, labels, widgetLabels, voiceLabels } = require('./copy')
after(() => {
  hooks.deregister()
  window.close()
})
afterEach(() => {
  cleanup()
  requests.length = 0
  window.sessionStorage.clear()
})
const locales = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'vi-VN', 'id-ID', 'th-TH', 'ms-MY']
const session = { id: 'chat', customer: 'u:test', state: 'AI', kind: 'SUPPORT', version: 2, seq: 0, updatedAt: 1700000000000 }
const widget = (locale, scope = 'user') => React.createElement(Support, { locale, scope, brand: 'Demo', onClose() {} })
function load(path) {
  if (path.endsWith('/token')) return 'temporary-guest'
  if (path.endsWith('/me')) return { id: path.startsWith('guest/') ? 'g:test' : session.customer, online: true }
  if (path.endsWith('/sessions')) return [session]
  if (path.endsWith('/policy')) return { greeting: 'Custom greeting' }
  if (path.includes('/articles?')) return [{ id: 'a', question: path.split('=')[1] + ' FAQ', answer: 'Article body' }]
  if (path.includes('/chat?')) return { session, messages: [] }
  if (path.endsWith('/messages') || path.endsWith('/attachments')) return {}
  throw new Error('Unexpected path ' + path)
}
test('each locale has complete labels, picker controls and team names', () => {
  for (const get of [attachmentLabels, centerLabels, labels, widgetLabels, voiceLabels, picker, supportLabels]) {
    for (const locale of locales) {
      const copy = get(locale)
      assert.deepEqual(Object.keys(copy).sort(), Object.keys(get('en-US')).sort())
      assert.ok(
        Object.values(copy)
          .flat()
          .every((text) => typeof text === 'string' && text.trim())
      )
    }
  }
  assert.deepEqual(
    locales.map((locale) => picker(locale).search),
    ['搜索表情', '搜尋表情', 'Search emoji', '絵文字を検索', 'Tìm biểu tượng cảm xúc', 'Cari emoji', 'ค้นหาอีโมจิ', 'Cari emoji']
  )
  assert.deepEqual(
    locales.map((locale) => teamLabel('trading', locale)),
    [
      '交易支持组',
      '交易支持組',
      'Trading support',
      '取引サポート',
      'Hỗ trợ giao dịch',
      'Dukungan perdagangan',
      'ฝ่ายสนับสนุนการซื้อขาย',
      'Sokongan dagangan'
    ]
  )
  assert.equal(teamLabel('general', true), teamLabel('general', 'zh-CN'))
  assert.equal(teamLabel('general', false), teamLabel('general', 'en-US'))
  assert.equal(teamLabel('custom', 'ja-JP'), 'custom')
})
test('switching a guest article discards stale results without opening a session or using customer APIs', async () => {
  let finish
  respond = (path) =>
    path.endsWith('vi-VN')
      ? new Promise((resolve) => {
          finish = resolve
        })
      : load(path)
  const app = render(widget('en-US', 'guest'))
  fireEvent.click(await screen.findByText('en-US FAQ'))
  screen.getByText('Article body')
  app.rerender(widget('vi-VN', 'guest'))
  await act(async () => {})
  app.rerender(widget('ja-JP', 'guest'))
  await screen.findByText('ja-JP FAQ')
  await act(async () => finish([{ id: 'old', question: 'Stale', answer: 'Old' }]))
  assert.equal(screen.queryByText('Stale'), null)
  assert.equal(screen.queryByText('Article body'), null)
  assert.ok(requests.every(({ path, needToken }) => path.startsWith('guest/') && !needToken))
  assert.deepEqual(
    requests.filter((r) => r.method !== 'GET').map((r) => r.path),
    ['guest/token']
  )
})
test('switching the active chat refreshes FAQs, preserves the draft and sends the new language', async () => {
  respond = load
  const app = render(widget('en-US'))
  await screen.findByText('Custom greeting')
  fireEvent.click(screen.getByText('Messages'))
  fireEvent.click(app.container.querySelector('.im-row'))
  await screen.findByText('en-US FAQ')
  const input = screen.getByLabelText('Write a message')
  fireEvent.change(input, { target: { value: 'Original text' } })
  app.rerender(widget('ja-JP'))
  await screen.findByText('ja-JP FAQ')
  assert.equal(screen.getByLabelText('メッセージを入力').value, 'Original text')
  assert.equal(screen.queryByText('en-US FAQ'), null)
  assert.ok(requests.every(({ method }) => method === 'GET'))
  await act(async () => fireEvent.click(screen.getByLabelText('送信')))
  const writes = requests.filter(({ method }) => method === 'POST')
  assert.equal(writes.length, 1)
  assert.equal(writes[0].path, 'user/sessions/chat/messages')
  assert.equal(writes[0].data.body, 'Original text')
  assert.equal(writes[0].data.language, 'ja-JP')
})
test('emoji names are searchable in all five additional locales', () => {
  const { catalog, search } = require('./emoji/model')
  const data = require('./emoji/catalog.json')
  for (const [locale, term] of Object.entries({
    'ja-JP': 'サムズアップ',
    'vi-VN': 'dấu ra hiệu đồng ý',
    'id-ID': 'jempol ke atas',
    'th-TH': 'ชูนิ้วโป้งขึ้น',
    'ms-MY': 'simbol bagus'
  })) {
    const items = catalog(data, locale)
    const found = search(items, term)[0]
    assert.equal(found?.glyph, '👍')
    assert.equal(found.name, term)
  }
})
const thread = (locale, scope = 'user', initial = session) =>
  React.createElement(ThreadPane, {
    locale,
    scope,
    initial,
    identity: scope === 'desk' ? 'u:desk' : initial.customer,
    deskId: scope === 'desk' ? 'u:desk' : undefined,
    onChange() {}
  })
test('selected deposit keeps its amount and order number while changing language, with no sharing until confirmation', async () => {
  const order = { id: '9007199254740993', orderNo: '000001', amount: '0.000000123456789', currency: 'USD', status: '1' }
  respond = (path, { method }) => (path.endsWith('/deposits') && method === 'GET' ? [order] : load(path))
  const app = render(thread('zh-CN'))
  fireEvent.click(screen.getByLabelText('文件'))
  fireEvent.click(screen.getByText('入金订单'))
  fireEvent.click(await screen.findByText('待支付'))
  app.rerender(thread('zh-TW'))
  screen.getByText('待付款')
  screen.getByText('確認分享')
  app.rerender(thread('th-TH'))
  screen.getByText('รอชำระเงิน')
  screen.getByText('ฝากเงิน · 000001')
  screen.getByText('0.000000123456789 USD')
  screen.getByText('ยืนยันการแชร์')
  assert.ok(requests.every(({ method }) => method === 'GET'))
  assert.equal(requests.filter(({ path }) => path.endsWith('/deposits')).length, 1)
})
test('guest attachments use the current language and never offer order or account actions', async () => {
  respond = load
  const guest = { ...session, customer: 'g:test' }
  const app = render(thread('zh-CN', 'guest', guest))
  fireEvent.click(screen.getByLabelText('文件'))
  assert.equal(screen.queryByText('入金订单'), null)
  fireEvent.click(screen.getByText('录音'))
  screen.getByText(voiceLabels('zh-CN').unsupported)
  app.rerender(thread('id-ID', 'guest', guest))
  screen.getByText(voiceLabels('id-ID').unsupported)
  const input = app.container.querySelector('input[type="file"]')
  fireEvent.change(input, { target: { files: [new File(['image'], 'demo.jpg', { type: 'image/jpeg' })] } })
  app.rerender(thread('ms-MY', 'guest', guest))
  await act(async () => fireEvent.click(screen.getByLabelText('Hantar')))
  const sends = requests.filter(({ method }) => method === 'POST')
  assert.equal(sends.length, 1)
  assert.equal(sends[0].path, 'guest/sessions/chat/attachments')
  assert.equal(sends[0].data.get('language'), 'ms-MY')
  assert.equal(sends[0].data.get('file').name, 'demo.jpg')
  assert.ok(requests.every(({ path, needToken }) => path.startsWith('guest/') && !needToken))
})
test('desk preset resolutions switch language and free text stays intact', async () => {
  const human = { ...session, state: 'HUMAN', agent: 'u:desk' }
  respond = () => ({ session: human, messages: [] })
  const app = render(thread('en-US', 'desk', human))
  fireEvent.click(screen.getByText('Resolve'))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: screen.getByText('Customer confirmed resolution').value } })
  app.rerender(thread('zh-TW', 'desk', human))
  assert.equal(screen.getByLabelText('處理結果').selectedOptions[0].textContent, '客戶確認解決')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: screen.getByText('其他').value } })
  fireEvent.change(screen.getByPlaceholderText('處理結果（僅團隊可見）'), { target: { value: 'Do not translate' } })
  app.rerender(thread('zh-CN', 'desk', human))
  assert.equal(screen.getByPlaceholderText('处理结果（仅团队可见）').value, 'Do not translate')
  fireEvent.click(screen.getByText('取消'))
  fireEvent.change(screen.getByLabelText('输入消息'), { target: { value: 'Desk reply' } })
  await act(async () => fireEvent.click(screen.getByLabelText('发送')))
  assert.equal('language' in requests.find(({ method }) => method === 'POST').data, false)
})
const waiting = { ...session, state: 'WAITING', reason: 'AGENT_OFFLINE', agent: null }
const deskThread = (presence, options = {}) => React.cloneElement(thread('zh-CN', 'desk', waiting), { deskPresence: presence, ...options })
const actions = () => requests.filter(({ path }) => path.endsWith('/actions')).map(({ data }) => data.action)
test('a timed-out seat only goes online on explicit claim, in a single versioned request', async () => {
  let current = waiting
  let refreshed = 0
  respond = (path) => {
    if (!path.endsWith('/actions')) return { session: current, messages: [] }
    return (current = { ...current, state: 'HUMAN', agent: 'u:desk', version: 3 })
  }
  const app = render(deskThread('offline', { refreshDeskPresence: () => refreshed++ }))
  assert.match(screen.getByRole('status').textContent, /离线/)
  app.rerender(deskThread('offline', { locale: 'zh-TW' }))
  assert.ok(screen.getByText('上線並接單'))
  app.rerender(deskThread('offline', { locale: 'en-US', refreshDeskPresence: () => refreshed++ }))
  assert.deepEqual(actions(), [])
  await act(async () => fireEvent.click(screen.getByText('Go online and claim')))
  assert.deepEqual(actions(), ['claimOnline'])
  assert.equal(requests.find(({ path }) => path.endsWith('/actions')).data.version, waiting.version)
  assert.equal(
    requests.some(({ path }) => path.endsWith('/presence')),
    false
  )
  assert.equal(refreshed, 1)
  assert.ok(screen.getByRole('textbox'))
})
test('capacity and unavailable errors give a localized explanation and retry the claim itself', async () => {
  let current = waiting
  respond = (path) => {
    if (!path.endsWith('/actions')) return { session: current, messages: [] }
    if (actions().length === 1) throw Error('AGENT_AT_CAPACITY')
    if (actions().length === 2) throw Error('AGENT_UNAVAILABLE')
    return (current = { ...current, state: 'HUMAN', agent: 'u:desk', version: 3 })
  }
  render(deskThread('online'))
  await act(async () => fireEvent.click(screen.getByText('接单')))
  assert.match(screen.getByRole('alert').textContent, /接待上限/)
  await act(async () => fireEvent.click(screen.getByText('重新接单')))
  assert.doesNotMatch(screen.getByRole('alert').textContent, /AGENT_|请求未完成/)
  await act(async () => fireEvent.click(screen.getByText('重新接单')))
  assert.deepEqual(actions(), ['claim', 'claim', 'claim'])
  assert.equal(screen.queryByRole('alert'), null)
  assert.ok(screen.getByRole('textbox'))
})
test('a server-side presence change requires a fresh explicit click and respects busy/away', async () => {
  respond = (path) => {
    if (path.endsWith('/actions')) throw Error('AGENT_OFFLINE')
    return { session: waiting, messages: [] }
  }
  const app = render(deskThread('online'))
  await act(async () => fireEvent.click(screen.getByText('接单')))
  assert.ok(screen.getByText('上线并接单'))
  assert.deepEqual(actions(), ['claim'])
  for (const [presence, text] of [
    ['busy', '忙碌'],
    ['away', '暂离']
  ]) {
    app.rerender(deskThread(presence))
    assert.ok(screen.getByRole('status').textContent.includes(text))
    assert.equal(screen.getByText('接单').disabled, true)
  }
  assert.deepEqual(actions(), ['claim'])
})
test('a lost assignment race cannot be retried as a takeover', async () => {
  let current = waiting
  respond = (path) => {
    if (!path.endsWith('/actions')) return { session: current, messages: [] }
    current = { ...current, state: 'HUMAN', agent: 'u:other', version: 3 }
    throw Error('STATE_CHANGED')
  }
  render(deskThread('offline'))
  await act(async () => fireEvent.click(screen.getByText('上线并接单')))
  assert.deepEqual(actions(), ['claimOnline'])
  assert.equal(screen.queryByRole('button', { name: /接单|接管/ }), null)
  assert.equal(screen.queryByRole('textbox'), null)
})
test('rating and unsent feedback survive a locale change', async () => {
  const { Survey } = require('./Survey')
  const survey = (locale) => React.createElement(Survey, { locale, scope: 'user', sessionId: 'chat', version: 2 })
  respond = () => ({ score: 0 })
  const app = render(survey('zh-CN'))
  fireEvent.click(await screen.findByLabelText('4/5'))
  fireEvent.click(screen.getByText('未解决'))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Unexpected delay' } })
  app.rerender(survey('zh-TW'))
  assert.equal(screen.getByText('未解決').getAttribute('aria-checked'), 'true')
  assert.equal(screen.getByRole('textbox').value, 'Unexpected delay')
  fireEvent.click(screen.getByText('提交評價'))
  await screen.findByText('感謝你的 4 星評價')
  assert.deepEqual(
    requests.filter(({ method }) => method === 'POST').map(({ data }) => data),
    [{ score: 4, solved: 'no', comment: 'Unexpected delay', version: 2 }]
  )
})
test('customers see only public names while voice labels and errors switch languages', async () => {
  const human = { ...session, state: 'HUMAN', agent: 'u:desk' }
  respond = (path) => {
    if (path.includes('/transcript')) return { state: 'UNSUPPORTED' }
    if (path.includes('/chat?'))
      return {
        session: human,
        agentName: 'Alex',
        team: 'deposit',
        readSeq: 1,
        messages: [
          {
            seq: 1,
            author: 'u:desk',
            authorName: 'Alex',
            kind: 'AGENT',
            body: 'Original content',
            createdAt: 1700000000000,
            attachment: { name: 'voice.webm', mediaType: 'audio/webm', size: 100 }
          }
        ]
      }
    return load(path)
  }
  const app = render(widget('en-US'))
  await screen.findByText('Custom greeting')
  fireEvent.click(screen.getByText('Messages'))
  fireEvent.click(app.container.querySelector('.im-row'))
  await screen.findByText('Alex')
  assert.doesNotMatch(app.container.textContent, /Funds support/)
  fireEvent.click(screen.getByText('Transcribe'))
  await screen.findByText(supportLabels('en-US').unsupported)
  app.rerender(widget('vi-VN'))
  await screen.findByText('Alex')
  assert.doesNotMatch(app.container.textContent, /Hỗ trợ nạp và rút tiền/)
  screen.getByText('Phát tin nhắn thoại')
  screen.getByText(supportLabels('vi-VN').unsupported)
  screen.getByText('Original content')
  assert.equal(requests.filter(({ path }) => path.includes('/transcript')).length, 1)
})
test('retrying failed localized help does not close the chat or discard a pending file', async () => {
  let failed = false
  respond = (path) => {
    if (!failed && path.endsWith('ja-JP')) {
      failed = true
      throw Error('NETWORK_ERROR')
    }
    return load(path)
  }
  const app = render(widget('en-US'))
  await screen.findByText('Custom greeting')
  fireEvent.click(screen.getByText('Messages'))
  fireEvent.click(app.container.querySelector('.im-row'))
  fireEvent.change(app.container.querySelector('input[type="file"]'), {
    target: { files: [new File(['image'], 'demo.jpg', { type: 'image/jpeg' })] }
  })
  app.rerender(widget('ja-JP'))
  await screen.findByText('処理できませんでした')
  await act(async () => fireEvent.click(screen.getByText('再試行')))
  screen.getByText(/demo.jpg/)
  assert.equal(screen.queryByRole('alert'), null)
  assert.equal(requests.filter(({ path }) => path.endsWith('ja-JP')).length, 2)
})
test('contact input and a direct conversation survive language changes without changing the peer language', async () => {
  const direct = { ...session, kind: 'DIRECT', state: 'DIRECT', peer: 'u:friend' }
  respond = (path) => {
    if (path.endsWith('/contacts')) return direct
    if (path.includes('/chat?')) return { session: direct, messages: [] }
    return load(path)
  }
  const app = render(widget('en-US'))
  await screen.findByText('Custom greeting')
  fireEvent.click(screen.getByText('Messages'))
  fireEvent.change(screen.getByLabelText('Invitation code'), { target: { value: 'example-invite' } })
  app.rerender(widget('zh-TW'))
  assert.equal(screen.getByLabelText('邀請碼').value, 'example-invite')
  fireEvent.click(screen.getByText('接受邀請'))
  fireEvent.change(await screen.findByLabelText('輸入訊息'), { target: { value: 'Direct text' } })
  app.rerender(widget('en-US'))
  assert.equal(screen.getByLabelText('Write a message').value, 'Direct text')
  await act(async () => fireEvent.click(screen.getByLabelText('Send')))
  const message = requests.find(({ path }) => path.endsWith('/messages'))
  assert.equal(message.data.body, 'Direct text')
  assert.equal('language' in message.data, false)
  assert.equal(screen.queryByText('Deposit order'), null)
})
test('the open picker updates its controls and localized item names without losing the chat draft', async () => {
  respond = load
  const app = render(thread('en-US'))
  fireEvent.change(screen.getByLabelText('Write a message'), { target: { value: 'Hello' } })
  fireEvent.click(screen.getByLabelText('Emoji'))
  await screen.findByLabelText('👍 thumbs up')
  app.rerender(thread('ja-JP'))
  screen.getByLabelText('絵文字を検索')
  await screen.findByLabelText('👍 サムズアップ')
  assert.equal(screen.getByLabelText('メッセージを入力').value, 'Hello')
})

test('public chat masks internal staff and department fields even for an older service response', async () => {
  const human = { ...session, state: 'HUMAN', agent: 'u:123', seq: 2 }
  respond = (path, opts) => {
    if (path.endsWith('/sessions')) return opts.method === 'POST' ? human : [human]
    if (path.includes('/chat?'))
      return {
        session: human,
        agentName: '管理员',
        team: '交易支持组',
        readSeq: 2,
        messages: ['Administrator', '主管坐席'].map((authorName, index) => ({
          seq: index + 1,
          kind: 'AGENT',
          authorName,
          author: 'u:123',
          body: 'Answer ' + (index + 1),
          createdAt: 1700000000000 + index
        }))
      }
    return load(path)
  }
  const app = render(widget('zh-CN'))
  await screen.findByText('Custom greeting')
  fireEvent.click(app.container.querySelector('.im-recent'))
  await screen.findByText('Answer 2')
  assert.equal(app.container.querySelector('.im-title h2').textContent, 'Demo 客服')
  assert.doesNotMatch(app.container.textContent, /管理员|交易支持组|Administrator|主管坐席|u:123/)
  const agentCaptions = app.container.querySelectorAll('.im-log article[data-kind="AGENT"] > small:first-child')
  assert.equal(agentCaptions.length, 2)
  for (const row of agentCaptions) assert.ok(row.textContent.startsWith('Demo 客服'))
  app.rerender(widget('en-US'))
  await screen.findByText('Demo Support')
  assert.doesNotMatch(app.container.textContent, /管理员|交易支持组|Administrator|主管坐席|u:123/)
})
