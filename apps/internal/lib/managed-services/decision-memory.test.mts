// Run: npx tsx --test apps/internal/lib/managed-services/decision-memory.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { decisionMemory } from './decision-memory.ts'

test('a decision memory is scoped to the finding and its repo', () => {
  const m = decisionMemory(
    { key: 'scan:pts/portal:ci-untrusted', title: 'Untrusted CI trigger' },
    'FALSE_POSITIVE',
    'intended: the job only reads'
  )
  assert.equal(m.title, 'False positive: Untrusted CI trigger')
  assert.equal(m.body, 'intended: the job only reads')
  assert.deepEqual(m.scope, {
    repo: 'pts/portal',
    findingKey: 'scan:pts/portal:ci-untrusted',
  })
})

test('keys without a repo scope to the finding only; long titles are cut', () => {
  const m = decisionMemory(
    { key: 'vercel:portal:new-deployer:kris', title: 'x'.repeat(300) },
    'ACCEPTED_RISK',
    'r'
  )
  assert.deepEqual(m.scope, { findingKey: 'vercel:portal:new-deployer:kris' })
  assert.equal(m.title.length, 120)
})
