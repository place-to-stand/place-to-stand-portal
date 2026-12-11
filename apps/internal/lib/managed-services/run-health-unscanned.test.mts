import assert from 'node:assert/strict'
import { test } from 'node:test'

import { msUnreachableNote, msUnscannedRepos } from './run-health.ts'

const health = {
  phases: [],
  coverage: {
    files: { done: 10, total: 12 },
    gaps: [
      {
        label: 'acme/runner',
        reason:
          'not scanned: the GitHub token has no access to this repository',
      },
      { label: 'site API code', reason: 'timed out, 4 files not reviewed' },
    ],
    notes: [],
  },
} as unknown as Parameters<typeof msUnscannedRepos>[0]

test('unscanned repos come from the clone gaps only', () => {
  assert.deepEqual(msUnscannedRepos(health), ['acme/runner'])
  assert.deepEqual(msUnscannedRepos(null), [])
})

test('the note names the repo GitHub couldn’t reach, without a rating', () => {
  const note = msUnreachableNote(
    { area: 'code', unreachable: ['GitHub'] },
    'Code',
    ['acme/runner']
  )
  assert.equal(
    note,
    'Code: GitHub couldn’t reach acme/runner, so it wasn’t scanned.'
  )
  assert.doesNotMatch(note, /Yellow/)
})

test('without a repo it says what couldn’t be reached', () => {
  assert.equal(
    msUnreachableNote(
      { area: 'health', unreachable: ['PostHog'] },
      'Health',
      []
    ),
    'Health: PostHog couldn’t be reached, so part of it wasn’t checked.'
  )
})
