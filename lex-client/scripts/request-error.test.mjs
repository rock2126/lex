import assert from 'node:assert/strict'
import test from 'node:test'

import { classifyRequestError } from '../src/utils/requestError.ts'

test('axios ECONNABORTED and timeout messages are classified as timeout even when error.request exists', () => {
  assert.deepEqual(classifyRequestError({ code: 'ECONNABORTED', message: 'timeout of 10000ms exceeded', request: {} }), {
    isTimeout: true,
    isNetworkError: false
  })
  assert.deepEqual(classifyRequestError({ message: 'timeout exceeded', request: {} }), {
    isTimeout: true,
    isNetworkError: false
  })
  assert.deepEqual(classifyRequestError({ response: { status: 504 } }), {
    isTimeout: true,
    isNetworkError: false
  })
})

test('network failures without response are classified as network errors', () => {
  assert.deepEqual(classifyRequestError({ code: 'ERR_NETWORK', message: 'Network Error', request: {} }), {
    isTimeout: false,
    isNetworkError: true
  })
  assert.deepEqual(classifyRequestError({ request: {} }), {
    isTimeout: false,
    isNetworkError: true
  })
})

test('explicit HTTP business/server errors are neither timeout nor network error', () => {
  assert.deepEqual(classifyRequestError({ response: { status: 400, data: { msg: 'Insufficient margin' } } }), {
    isTimeout: false,
    isNetworkError: false
  })
  assert.deepEqual(classifyRequestError({ response: { status: 500 } }), {
    isTimeout: false,
    isNetworkError: false
  })
})
