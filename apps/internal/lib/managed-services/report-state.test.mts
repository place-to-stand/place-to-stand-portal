// Run: npx tsx --test apps/internal/lib/managed-services/report-state.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  msLatestReportId,
  msReportState,
  msReviewStarted,
} from './report-state.ts'

const runs = [
  {
    id: 'a',
    kind: 'full_report',
    status: 'COMPLETED' as const,
    startedAt: '2026-11-25T10:00:00Z',
  },
  {
    id: 'b',
    kind: 'full_report',
    status: 'COMPLETED' as const,
    startedAt: '2026-11-30T10:00:00Z',
  },
  {
    id: 'c',
    kind: 'full_report',
    status: 'RUNNING' as const,
    startedAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'd',
    kind: 'status',
    status: 'COMPLETED' as const,
    startedAt: '2026-12-02T10:00:00Z',
  },
]

test('the latest report is the newest completed full report', () => {
  assert.equal(msLatestReportId(runs), 'b')
  assert.equal(msLatestReportId([]), null)
})

test('older reports are stale; the latest is in review until all decided', () => {
  assert.equal(msReportState(runs[0], 'b', 3), 'STALE')
  assert.equal(msReportState(runs[1], 'b', 3), 'IN_REVIEW')
  assert.equal(msReportState(runs[1], 'b', 0), 'REVIEWED')
  assert.equal(msReportState(runs[2], 'b', 0), 'RUNNING')
  assert.equal(msReportState({ id: 'x', status: 'FAILED' }, 'b', 0), 'FAILED')
})

test('the latest report is New until someone starts reviewing it', () => {
  assert.equal(msReportState(runs[1], 'b', 3, false), 'NEW')
  assert.equal(msReportState(runs[1], 'b', 3, true), 'IN_REVIEW')
  // Nothing to review: reviewed, not new.
  assert.equal(msReportState(runs[1], 'b', 0, false), 'REVIEWED')
  assert.equal(msReportState(runs[0], 'b', 3, false), 'STALE')
})

test('a review starts with Start review or a decision after the report', () => {
  const report = { reviewStartedAt: null, completedAt: '2026-12-02T10:00:00Z' }
  assert.equal(msReviewStarted(report, null), false)
  assert.equal(msReviewStarted(report, '2026-12-01T09:00:00Z'), false)
  assert.equal(msReviewStarted(report, '2026-12-02T11:00:00Z'), true)
  assert.equal(
    msReviewStarted(
      { ...report, reviewStartedAt: '2026-12-02T10:30:00Z' },
      null
    ),
    true
  )
})
