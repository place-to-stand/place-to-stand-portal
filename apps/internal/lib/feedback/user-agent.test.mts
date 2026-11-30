import assert from 'node:assert/strict'
import { test } from 'node:test'

import { describeUserAgent } from './user-agent'

test('names the browser and system people use', () => {
  assert.equal(
    describeUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    ),
    'Chrome 131 · macOS'
  )
  assert.equal(
    describeUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
    ),
    'Edge 131 · Windows'
  )
  assert.equal(
    describeUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    ),
    'Safari 18 · iOS'
  )
  assert.equal(
    describeUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:133.0) Gecko/20100101 Firefox/133.0'
    ),
    'Firefox 133 · macOS'
  )
})

test('says nothing for an empty or unknown agent', () => {
  assert.equal(describeUserAgent(null), null)
  assert.equal(describeUserAgent('curl/8.4.0'), null)
})
