import assert from 'node:assert/strict'
import { test } from 'node:test'

import { submissionHandledLabel, submissionRowState } from './state.ts'

const base = {
  kind: 'contact' as const,
  status: 'completed' as const,
  spamReason: null,
  leadId: null,
  acknowledgedAt: null,
}

test('spam wins, then lead, then closed, then new', () => {
  assert.equal(
    submissionRowState({ ...base, spamReason: 'marked', leadId: 'x' }),
    'spam'
  )
  assert.equal(
    submissionRowState({ ...base, leadId: 'x', acknowledgedAt: 't' }),
    'lead'
  )
  assert.equal(submissionRowState({ ...base, acknowledgedAt: 't' }), 'closed')
  assert.equal(submissionRowState(base), 'new')
})

test('an audit still in progress has no state until someone acts', () => {
  const audit = {
    ...base,
    kind: 'audit' as const,
    status: 'in_progress' as const,
  }
  assert.equal(submissionRowState(audit), null)
  assert.equal(submissionRowState({ ...audit, acknowledgedAt: 't' }), 'closed')
})

test('who did it', () => {
  assert.equal(
    submissionHandledLabel('lead', 'Ada'),
    'Turned into a lead by Ada'
  )
  assert.equal(submissionHandledLabel('spam', 'Ada'), 'Marked as spam by Ada')
  assert.equal(submissionHandledLabel('closed', 'Ada'), 'Closed by Ada')
  assert.equal(submissionHandledLabel('new', 'Ada'), null)
  assert.equal(submissionHandledLabel('spam', null), null)
})
