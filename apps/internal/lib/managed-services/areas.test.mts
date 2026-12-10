// Run: npx tsx --test apps/internal/lib/managed-services/areas.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { msReportAreas, msReviewByArea, type MsAreaItem } from './areas.ts'

const JOBS = [
  { job: 'code', ok: true, rating: 'green' },
  { job: 'intrusion', ok: true, rating: 'green' },
  { job: 'health', ok: true, rating: 'green' },
]

const item = (
  area: string,
  kind: MsAreaItem['kind'],
  status: MsAreaItem['status'],
  severity = 'medium'
): MsAreaItem => ({ job: area, key: `${area}:x`, area, kind, severity, status })

test('the review counts split by area as the lists do, and add up to them', () => {
  const review = [
    { job: 'code', key: 'a', area: 'code', inRun: true },
    { job: 'code', key: 'b', area: 'code', inRun: true },
    { job: 'code', key: 'c', area: 'code', inRun: false },
    { job: 'log_trace', key: 'x:attack', area: null, inRun: true },
    { job: 'log_trace', key: 'x:slow', area: null, inRun: false },
  ]
  const byArea = msReviewByArea(review)
  assert.deepEqual(byArea, {
    code: { thisReport: 2, earlier: 1 },
    intrusion: { thisReport: 1, earlier: 0 },
    health: { thisReport: 0, earlier: 1 },
  })
  const areas = Object.values(byArea)
  assert.equal(
    areas.reduce((n, a) => n + a.thisReport, 0),
    review.filter(f => f.inRun).length
  )
  assert.equal(
    areas.reduce((n, a) => n + a.earlier, 0),
    review.filter(f => !f.inRun).length
  )
})

test('the latest report keeps what it raised and counts what is left to review', () => {
  // This report raised a confirmed finding and a flag, both still open, a
  // fix waiting, and one accepted risk.
  const own = [
    item('code', 'FINDING', 'OPEN'),
    item('code', 'FLAGGED', 'OPEN'),
    item('code', 'FINDING', 'FIXED_IN_PRODUCTION', 'high'),
    item('code', 'FINDING', 'ACCEPTED_RISK', 'high'),
  ]
  // What grades now: the open and fixed ones, plus one from an earlier report.
  const live = [...own.slice(0, 3), item('code', 'FINDING', 'OPEN')]
  const [code] = msReportAreas(JOBS, own, live)
  assert.deepEqual(code.inRun, { findings: 3, flagged: 1 })
  assert.equal(code.toReview, 3)
  // A fix waiting for the next report still grades (and makes Code red).
  assert.equal(code.findings, 3)
  assert.equal(code.rating, 'RED')
})

test('a report that is not the latest counts what it raised, no review', () => {
  const [code] = msReportAreas(
    JOBS,
    [item('code', 'FINDING', 'ACCEPTED_RISK')],
    null
  )
  assert.equal(code.findings, 1)
  assert.equal(code.inRun, undefined)
  assert.equal(code.toReview, undefined)
})

test('a tasked finding still grades but is not left to review', () => {
  const own = [item('code', 'FINDING', 'OPEN', 'high')]
  const live = [{ ...own[0], tasked: true }, item('code', 'FINDING', 'OPEN')]
  const [code] = msReportAreas(JOBS, own, live)
  assert.equal(code.toReview, 1)
  assert.equal(code.findings, 2)
  assert.equal(code.rating, 'RED')
})
