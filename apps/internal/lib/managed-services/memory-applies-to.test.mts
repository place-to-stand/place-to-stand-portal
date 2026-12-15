// Run: npx tsx --test apps/internal/lib/managed-services/memory-applies-to.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  memoryAppliesTo,
  memoryFindingName,
  memoryScopeLine,
} from './memory-applies-to.ts'

const finding = {
  id: 'f1',
  number: 14,
  title: 'Untrusted CI trigger',
  job: 'SCAN',
  severity: 'HIGH',
}

test('a finding is named by its number', () => {
  assert.equal(memoryFindingName(14), 'Finding 14')
})

test('a memory tied to a finding names it before its repo and path', () => {
  assert.equal(
    memoryAppliesTo({ scope: { repo: 'pts/portal', path: 'ci' }, finding }),
    'Finding 14 Untrusted CI trigger · pts/portal · ci'
  )
  assert.equal(
    memoryAppliesTo({ scope: {}, finding }),
    'Finding 14 Untrusted CI trigger'
  )
})

test('a memory without a finding shows only its scope, or nothing', () => {
  assert.equal(
    memoryAppliesTo({ scope: { repo: 'pts/portal' }, finding: null }),
    'pts/portal'
  )
  assert.equal(memoryAppliesTo({ scope: {}, finding: null }), '')
  assert.equal(
    memoryScopeLine({ path: 'lib/auth', findingKey: 'k' }),
    'lib/auth'
  )
})
