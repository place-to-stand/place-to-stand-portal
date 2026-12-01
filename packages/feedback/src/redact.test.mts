import assert from 'node:assert/strict'
import { test } from 'node:test'

import { redactText, safeUrl } from './redact'

test('takes tokens, secrets and email addresses out of text', () => {
  assert.equal(
    redactText(
      'token=abc12345 {"password":"hunter2"} Bearer abcdefghijkl ada@example.com eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.SflKxwRJSMeKKF2QT4'
    ),
    'token=[removed] {"password":[removed]} Bearer [removed] [email] [token]'
  )
  assert.equal(redactText('Cannot read total'), 'Cannot read total')
})

test('keeps a page address but not its secrets', () => {
  assert.equal(
    safeUrl('https://shop.example/cart?item=4&token=abc#access_token=x'),
    'https://shop.example/cart?item=4&token=removed'
  )
  assert.equal(
    safeUrl('https://shop.example/api/x?id=1', { pathOnly: true }),
    'https://shop.example/api/x'
  )
  assert.equal(safeUrl('not a url'), '')
})
