// Run: npx tsx --test apps/internal/lib/managed-services/reach.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { msReachLine, msReachProblems } from './reach.ts'

test('clone gaps come first, then status findings, then bare services', () => {
  const problems = msReachProblems({
    runHealth: {
      coverage: {
        files: { done: 1, total: 2 },
        gaps: [
          { label: 'acme/api', reason: 'not scanned: clone failed' },
          { label: 'Batch 3', reason: 'timed out' },
        ],
      },
    },
    findingTitles: [
      'Repository not reachable: acme/api',
      'Repository not reachable: acme/web',
    ],
    jobs: [
      { job: 'code', ok: true, unreachable: ['GitHub'] },
      { job: 'health', ok: true, unreachable: ['Supabase', 'Supabase'] },
    ],
  })
  assert.deepEqual(problems.map(msReachLine), [
    'acme/api: GitHub, not scanned (clone failed)',
    'acme/web: GitHub, not reachable',
    'Supabase: not reachable',
  ])
})

test('falls back to the services the jobs name', () => {
  const problems = msReachProblems({
    runHealth: null,
    findingTitles: [],
    jobs: [{ job: 'code', ok: true, unreachable: ['GitHub'] }],
  })
  assert.deepEqual(problems.map(msReachLine), ['GitHub: not reachable'])
})

test('nothing to show when the run reached everything', () => {
  assert.deepEqual(
    msReachProblems({ runHealth: {}, findingTitles: [], jobs: [] }),
    []
  )
})
