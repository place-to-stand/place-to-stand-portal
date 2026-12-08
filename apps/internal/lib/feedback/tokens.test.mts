// Run: npx tsx --test apps/internal/lib/feedback/tokens.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { feedbackHandledLabel, feedbackRowState } from './tokens.ts'

const base = {
  spamReason: null,
  taskId: null,
  taskStatus: null,
  taskArchived: false,
  handledAt: null,
}

test('a report is New until someone handles it', () => {
  assert.equal(feedbackRowState(base), 'new')
  assert.equal(
    feedbackRowState({ ...base, handledAt: '2026-12-07T00:00:00Z' }),
    'closed'
  )
})

test('its task decides between Task and Done', () => {
  const task = { ...base, taskId: 't', handledAt: '2026-12-07T00:00:00Z' }
  assert.equal(feedbackRowState({ ...task, taskStatus: 'IN_PROGRESS' }), 'task')
  assert.equal(feedbackRowState({ ...task, taskStatus: 'DONE' }), 'done')
  assert.equal(
    feedbackRowState({ ...task, taskStatus: 'ON_DECK', taskArchived: true }),
    'done'
  )
})

test('spam wins over everything', () => {
  assert.equal(
    feedbackRowState({ ...base, spamReason: 'marked', taskId: 't' }),
    'spam'
  )
})

test('a done report still says who turned it into a task', () => {
  assert.equal(
    feedbackHandledLabel('done', 'Ada Lovelace'),
    'Turned into a task by Ada Lovelace'
  )
})
