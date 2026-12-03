// Run: npx tsx --test apps/internal/lib/managed-services/report-state.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { msLatestReportId, msReportState } from './report-state.ts'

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

test('older reports are archived; the latest is in review until all decided', () => {
  assert.equal(msReportState(runs[0], 'b', 3), 'ARCHIVED')
  assert.equal(msReportState(runs[1], 'b', 3), 'IN_REVIEW')
  assert.equal(msReportState(runs[1], 'b', 0), 'REVIEWED')
  assert.equal(msReportState(runs[2], 'b', 0), 'RUNNING')
  assert.equal(msReportState({ id: 'x', status: 'FAILED' }, 'b', 0), 'FAILED')
})
