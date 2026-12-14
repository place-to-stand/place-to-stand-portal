// Run: npx tsx --test lib/managed-services/finding-key.test.mts (from apps/internal)
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { msFollowupRequest } from './constants.ts'
import { msKeyLabel } from './finding-key.ts'

test('a key ending in a file is named by the file', () => {
  assert.equal(
    msKeyLabel('scan:example/shop:sql-injection:src/db/query.ts'),
    'src/db/query.ts'
  )
})

test('a grouped lead is named by its rule, with its files when known', () => {
  const key = 'scan:example/shop:missing-auth-check:*'
  assert.equal(msKeyLabel(key), 'missing-auth-check')
  assert.equal(msKeyLabel(key, 3), 'missing-auth-check (3 files)')
  assert.equal(msKeyLabel(key, 1), 'missing-auth-check (1 file)')
})

test('a key with nothing to name falls back to the key', () => {
  assert.equal(msKeyLabel('*'), '*')
  assert.equal(msKeyLabel('scan:'), 'scan:')
})

test('a re-verify follow-up on a grouped lead is never titled *', () => {
  assert.equal(
    msFollowupRequest(
      'verify_lead scan:example/shop:open-redirect:*',
      () => undefined
    ),
    'Re-verify: open-redirect'
  )
})
