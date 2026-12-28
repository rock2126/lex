const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function setup(response) {
  const calls = []
  const http = {
    wave3Get: async (url) => {
      calls.push(['GET', url])
      return response
    },
    wave3Mutate: async (url, method, body) => {
      calls.push([method, url, body])
      return response
    }
  }
  const source = fs.readFileSync(require.resolve('../src/services/api/settings/integrations.ts'), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } })
  const api = {}
  new Function('exports', 'require', outputText)(api, (name) => (name === '@/services/api/security/http' ? http : require(name)))
  return { api, calls }
}

const base = '/api/blade-system/integrations'
const id = '90071992547409931'
const managerKeyId = '90071992547409933'
const broker = { name: 'Alpha', managerKeyId, trading: true, copyTrading: false, enabled: true }
const node = { name: 'North', url: 'wss://one.example/ws', weight: 10, enabled: true }
const cluster = { name: 'Main', region: 'East', enabled: true, nodes: [node] }

test('broker and cluster writes preserve string IDs and use only the server revision for subsequent operations', async () => {
  for (const [path, value] of [
    ['brokers', broker],
    ['clusters', cluster]
  ]) {
    const saved = { id, revision: 6, updatedAt: '2026-01-01', value }
    const response = { success: true, data: [saved] }
    const { api, calls } = setup(response)
    const collection = api[path]
    const [existing] = await collection.list()
    response.data = { ...saved, revision: 7 }
    await collection.save(value)
    const disabled = { ...value, enabled: false }
    const updated = await collection.save(disabled, existing)
    response.data = true
    await collection.remove(updated)
    assert.deepEqual(calls, [
      ['GET', base + '/' + path],
      ['POST', base + '/' + path + '/save', { revision: 0, value }],
      ['POST', base + '/' + path + '/save', { id, revision: 6, value: disabled }],
      ['POST', base + '/' + path + '/remove', { id, revision: 7 }]
    ])
  }
})

test('publishing sends only the saved revision, keeping all device charts and documents in the draft', async () => {
  const value = {
    name: 'Brand',
    themeColor: '#112233',
    defaultGroupId: id,
    defaultSymbols: ['GBPUSD'],
    charts: { pc: [], app: [{ symbol: 'GBPUSD', period: 'M1' }], web: [{ symbol: 'GBPUSD', period: 'D1' }] },
    documents: { risk: 'risk', privacy: 'privacy', disclaimer: 'disclaimer' }
  }
  const draft = { id, revision: 3, value }
  const response = { success: true, data: { draft } }
  const { api, calls } = setup(response)
  const previous = await api.getPersonalization()
  response.data = { ...draft, revision: 4 }
  const saved = await api.saveDraft(value, previous.draft)
  await api.publishDraft(saved)
  assert.deepEqual(calls, [
    ['GET', base + '/personalization'],
    ['POST', base + '/personalization/save', { id, revision: 3, value }],
    ['POST', base + '/personalization/publish', { id, revision: 4 }]
  ])
})

test('conflicts, failed deletes and unavailable key lists do not report success', async () => {
  const { api } = setup({ success: false, status: 409 })
  await assert.rejects(api.publishDraft({ id, revision: 2 }), /刷新/)
  await assert.rejects(api.getManagerKeys())
  await assert.rejects(setup({ success: true, data: false }).api.clusters.remove({ id, revision: 2 }))
})

test('trading requires a matching authorized Manager key and copy trading requires trading', () => {
  const { api } = setup()
  const keys = [{ id: managerKeyId, allowTradeRequest: true }]
  assert.equal(api.brokerError({ ...broker, copyTrading: true }, keys), undefined)
  assert.ok(api.brokerError(broker, []))
  assert.ok(api.brokerError(broker, [{ id: managerKeyId, allowTradeRequest: false }]))
  assert.ok(api.brokerError({ ...broker, trading: false, copyTrading: true }, keys))
})

test('broker and node URLs reject credentials and invalid protocols, and nodes reject queries and fragments', () => {
  const { api } = setup()
  assert.equal(api.validUrl('https://one.example/path?q=1'), true)
  assert.equal(api.validUrl(node.url, true), true)
  assert.equal(api.validUrl(node.url), false)
  for (const url of [
    'http://one.example',
    'https:one.example',
    'https://user@one.example',
    'https://one.example:0',
    'https://one.example/' + 'a'.repeat(1024)
  ]) {
    assert.equal(api.validUrl(url), false)
    assert.equal(api.validUrl(url, true), false)
  }
  for (const suffix of ['?', '?q=1', '#', '#fragment']) assert.equal(api.validUrl(node.url + suffix, true), false)
})

test('clusters require distinct node names and URLs and at least one active node when enabled', () => {
  const { api } = setup()
  const inactive = { ...node, enabled: false }
  assert.equal(api.clusterError(cluster), undefined)
  assert.equal(api.clusterError({ ...cluster, enabled: false, nodes: [inactive] }), undefined)
  for (const nodes of [
    [],
    [inactive],
    [node, { ...node, name: 'South' }],
    [node, { ...node, name: ' north ', url: 'https://two.example' }]
  ]) {
    assert.ok(api.clusterError({ ...cluster, nodes }))
  }
})

test('empty BladeX edition objects do not suppress the first save', async () => {
  const response = { success: true, data: { draft: {}, published: {} } }
  const { api, calls } = setup(response)
  const editions = await api.getPersonalization()
  assert.equal(editions.draft, undefined)
  assert.equal(editions.published, undefined)
  await api.saveDraft({ name: 'Demo', defaultGroupId: '' }, editions.draft)
  assert.equal(calls[1][2].revision, 0)
  assert.equal(calls[1][2].value.defaultGroupId, undefined)
})
