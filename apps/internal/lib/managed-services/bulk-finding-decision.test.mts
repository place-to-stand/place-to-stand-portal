// Run: npx tsx --test apps/internal/lib/managed-services/bulk-finding-decision.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  decideFindingsTogether,
  parseBulkFindingDecision,
  parseMakeTasksInput,
} from './bulk-finding-decision.ts'
import {
  FIXED_NEEDS_PR,
  IGNORED_NEEDS_REASON,
} from './finding-decision-form.ts'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'

const decision = (over: Record<string, unknown> = {}) => ({
  status: 'FALSE_POSITIVE',
  prUrl: '',
  note: 'intended: the job only reads',
  riskExpiresOn: '',
  saveAsMemory: false,
  ...over,
})
const input = (ids: string[], over: Record<string, unknown> = {}) => ({
  selection: { kind: 'ids', ids },
  decision: decision(over),
})

test('ticked ids and the decision come back, each id once', () => {
  const parsed = parseBulkFindingDecision(input([A, B, A]))
  assert.ok(!('error' in parsed))
  assert.deepEqual(parsed.ids, [A, B])
  assert.equal(parsed.decision.status, 'FALSE_POSITIVE')
})

test('fixed in production needs a PR or a note, as in the sheet', () => {
  assert.deepEqual(
    parseBulkFindingDecision(
      input([A], { status: 'FIXED_IN_PRODUCTION', note: '' })
    ),
    { error: FIXED_NEEDS_PR }
  )
  const withPr = parseBulkFindingDecision(
    input([A], {
      status: 'FIXED_IN_PRODUCTION',
      note: '',
      prUrl: 'https://github.com/o/r/pull/1',
    })
  )
  assert.ok(!('error' in withPr))
})

test('an ignored decision needs a reason', () => {
  assert.deepEqual(
    parseBulkFindingDecision(input([A], { status: 'ACCEPTED_RISK', note: '' })),
    { error: IGNORED_NEEDS_REASON }
  )
})

test('only the statuses a person picks', () => {
  const parsed = parseBulkFindingDecision(input([A], { status: 'RESOLVED' }))
  assert.ok('error' in parsed)
  assert.match(parsed.error, /^Choose open/)
})

test('every match, no ids or a bad id is refused', () => {
  for (const bad of [
    { selection: { kind: 'matching', params: {} }, decision: decision() },
    input([]),
    input(['not-a-uuid']),
  ]) {
    assert.deepEqual(parseBulkFindingDecision(bad), {
      error: 'Invalid request.',
    })
  }
})

/** A stand-in transaction: commits only if the work finishes. */
function fakeDb() {
  const committed: string[] = []
  let calls = 0
  return {
    committed,
    calls: () => calls,
    transaction: async (work: (tx: string[]) => Promise<void>) => {
      calls += 1
      const tx: string[] = []
      await work(tx)
      committed.push(...tx)
    },
  }
}

test('every finding is decided in one transaction', async () => {
  const db = fakeDb()
  const result = await decideFindingsTogether(
    [A, B, C],
    db.transaction,
    async (tx, id) => tx.push(id)
  )
  assert.deepEqual(result, { done: 3, failed: [], warnings: [] })
  assert.equal(db.calls(), 1)
  assert.deepEqual(db.committed, [A, B, C])
})

test('one refusal rolls them all back and gives its reason', async () => {
  const db = fakeDb()
  const result = await decideFindingsTogether(
    [A, B, C],
    db.transaction,
    async (tx, id) => {
      if (id === B) throw new Error('This finding no longer exists.')
      tx.push(id)
    }
  )
  assert.deepEqual(result, {
    done: 0,
    failed: [],
    warnings: [],
    error: 'This finding no longer exists.',
  })
  assert.deepEqual(db.committed, [])
})

test('make tasks: one assignee and due date for every task, or neither', () => {
  const selection = { kind: 'ids', ids: [A, B, A] }
  assert.deepEqual(
    parseMakeTasksInput({ selection, assigneeId: C, dueOn: '2026-12-20' }),
    { ids: [A, B], assigneeId: C, dueOn: '2026-12-20' }
  )
  assert.deepEqual(parseMakeTasksInput({ selection }), {
    ids: [A, B],
    assigneeId: null,
    dueOn: null,
  })
  assert.deepEqual(
    parseMakeTasksInput({ selection, assigneeId: null, dueOn: '' }),
    { ids: [A, B], assigneeId: null, dueOn: null }
  )
  assert.equal(parseMakeTasksInput({ selection, dueOn: 'Friday' }), null)
  assert.equal(parseMakeTasksInput({ selection, assigneeId: 'kris' }), null)
  assert.equal(
    parseMakeTasksInput({ selection: { kind: 'matching', params: {} } }),
    null
  )
})
