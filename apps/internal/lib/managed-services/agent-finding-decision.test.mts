// Run: npx tsx --test lib/managed-services/agent-finding-decision.test.mts (from apps/internal)
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  agentDecisionInput,
  MEMORY_IGNORED_ONLY,
  RISK_DATE_ACCEPTED_ONLY,
} from './agent-finding-decision.ts'
import { parseBulkFindingDecision } from './bulk-finding-decision.ts'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'

/** The agent's decision, checked by the bulk bar's own parser. */
function parsed(ids: string[], d: Parameters<typeof agentDecisionInput>[1]) {
  const built = agentDecisionInput(ids, d)
  if ('error' in built) return built
  return parseBulkFindingDecision(built.input)
}

test('a false positive with a reason becomes the bulk decision', () => {
  const result = parsed([A, B, A], {
    status: 'FALSE_POSITIVE',
    reason: 'the route checks the session first',
  })
  assert.ok(!('error' in result))
  assert.deepEqual(result.ids, [A, B])
  assert.deepEqual(result.decision, {
    status: 'FALSE_POSITIVE',
    prUrl: '',
    note: 'the route checks the session first',
    riskExpiresOn: '',
    saveAsMemory: false,
  })
})

test('fixed in production keeps its PR', () => {
  const result = parsed([A], {
    status: 'FIXED_IN_PRODUCTION',
    reason: 'merged and deployed',
    prUrl: 'https://example.com/pulls/1',
  })
  assert.ok(!('error' in result))
  assert.equal(result.decision.prUrl, 'https://example.com/pulls/1')
})

test('a PR link that is not https is refused, as in the sheet', () => {
  const result = parsed([A], {
    status: 'FIXED_IN_PRODUCTION',
    reason: 'merged',
    prUrl: 'example.com/pulls/1',
  })
  assert.ok('error' in result)
})

test('reopening is status OPEN with a reason', () => {
  const result = parsed([A], { status: 'OPEN', reason: 'seen in prod again' })
  assert.ok(!('error' in result))
  assert.equal(result.decision.status, 'OPEN')
})

test('statuses only runs set are refused', () => {
  for (const status of ['RESOLVED', 'NOT_REPRODUCED'] as const) {
    const result = parsed([A], { status, reason: 'gone' })
    assert.ok('error' in result, status)
  }
})

test('a review date belongs to accepted risk only', () => {
  assert.deepEqual(
    agentDecisionInput([A], {
      status: 'FALSE_POSITIVE',
      reason: 'wrong',
      riskExpiresOn: '2027-01-01',
    }),
    { error: RISK_DATE_ACCEPTED_ONLY }
  )
})

test('an accepted risk review date out of range is refused', () => {
  const result = parsed([A], {
    status: 'ACCEPTED_RISK',
    reason: 'internal tool only',
    riskExpiresOn: '2000-01-01',
  })
  assert.ok('error' in result)
})

test('saving the reason as a memory is for ignored findings only', () => {
  assert.deepEqual(
    agentDecisionInput([A], {
      status: 'FIXED_IN_PRODUCTION',
      reason: 'deployed',
      saveAsMemory: true,
    }),
    { error: MEMORY_IGNORED_ONLY }
  )
  const result = parsed([A], {
    status: 'ACCEPTED_RISK',
    reason: 'internal tool only',
    saveAsMemory: true,
  })
  assert.ok(!('error' in result))
  assert.equal(result.decision.saveAsMemory, true)
})
