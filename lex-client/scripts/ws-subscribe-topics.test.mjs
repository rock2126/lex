import assert from 'node:assert/strict'
import test from 'node:test'

import { buildMessageSubscribeTopics, buildSymbolSubscribeTopic, splitValidTopicIds } from '../src/utils/wsSubscribeTopics.ts'

test('splitValidTopicIds splits comma-separated IDs, deduplicates, and drops invalid segments', () => {
  assert.deepEqual(splitValidTopicIds('101, 102, 101, , undefined, null, bad/id, has space'), ['101', '102'])
  assert.deepEqual(splitValidTopicIds([201, '202', '', null, undefined, '201']), ['201', '202'])
  assert.deepEqual(splitValidTopicIds(''), [])
  assert.deepEqual(splitValidTopicIds(undefined), [])
})

test('buildMessageSubscribeTopics omits empty/undefined IDs and splits comma-separated multi-IDs', () => {
  assert.deepEqual(
    buildMessageSubscribeTopics({
      tenant_id: '000000',
      user_id: '1123598821738675201',
      role_id: '101, 102, 101, , undefined',
      dept_id: '',
      post_id: undefined
    }),
    ['/000000/public/1', '/000000/role/101', '/000000/role/102', '/000000/user/1123598821738675201']
  )

  assert.deepEqual(
    buildMessageSubscribeTopics({
      user_id: '42',
      role_id: 'null',
      dept_id: '201,202',
      post_id: '301'
    }),
    ['/000000/public/1', '/000000/dept/201', '/000000/dept/202', '/000000/post/301', '/000000/user/42']
  )

  assert.deepEqual(buildMessageSubscribeTopics({ user_id: undefined, role_id: '101' }), [])
  assert.deepEqual(buildMessageSubscribeTopics({ user_id: 'undefined', role_id: '101' }), [])
})

test('buildSymbolSubscribeTopic skips symbols missing both accountGroupId and quoteSourceCode', () => {
  assert.equal(buildSymbolSubscribeTopic('depth', { symbol: 'EURUSD', accountGroupId: '1' }), '/000000/depth/EURUSD/1')
  assert.equal(buildSymbolSubscribeTopic('symbol', { symbol: 'EURUSD', quoteSourceCode: 'mt5' }), '/000000/symbol/mt5/EURUSD')
  assert.equal(buildSymbolSubscribeTopic('depth', { symbol: 'EURUSD' }), '')
  assert.equal(buildSymbolSubscribeTopic('symbol', { symbol: 'EURUSD', accountGroupId: 'undefined' }), '')
  assert.equal(buildSymbolSubscribeTopic('symbol', { symbol: '', quoteSourceCode: 'mt5' }), '')
})
