// Run: npx tsx --test apps/internal/lib/managed-services/grades.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { msReportAreas, msSeverityRating, type MsAreaItem } from './areas.ts'
import { msRunGrades, msSavedGrades, msWithSavedGrades } from './grades.ts'

const JOBS = [
  { job: 'code', ok: true, rating: 'red' },
  { job: 'intrusion', ok: true, rating: 'green' },
  { job: 'health', ok: false },
]

const item = (
  id: string,
  severity: string,
  status: MsAreaItem['status'] = 'OPEN',
  kind: MsAreaItem['kind'] = 'FINDING',
  area = 'code'
): MsAreaItem => ({
  id,
  job: area,
  key: `${area}:${id}`,
  area,
  kind,
  severity,
  status,
})

test('one severity mapping: red, critical and high are Red, low is Green', () => {
  for (const s of ['red', 'critical', 'high', 'HIGH']) {
    assert.equal(msSeverityRating(s), 'RED', s)
  }
  for (const s of ['medium', 'yellow', 'needs_review', 'unknown']) {
    assert.equal(msSeverityRating(s), 'YELLOW', s)
  }
  assert.equal(msSeverityRating('low'), 'GREEN')
  assert.equal(msSeverityRating('Low'), 'GREEN')
})

test('a saved grade counts only undecided confirmed findings, and names them', () => {
  const grades = msRunGrades(
    JOBS,
    [
      item('a', 'medium'),
      item('b', 'low', 'FIXED_IN_PRODUCTION'),
      item('c', 'critical', 'ACCEPTED_RISK'),
      item('d', 'high', 'OPEN', 'FLAGGED'),
    ],
    'ingest',
    '2026-12-22T00:00:00.000Z'
  )
  const [code, intrusion, health] = grades.areas
  assert.equal(code.rating, 'YELLOW')
  assert.deepEqual(code.findingIds, ['a', 'b'])
  // The runner's own rating is kept for reference, not graded.
  assert.equal(code.runnerRating, 'RED')
  assert.equal(intrusion.rating, 'GREEN')
  assert.deepEqual(intrusion.findingIds, [])
  // An area that didn't complete has no grade.
  assert.equal(health.rating, null)
})

test('only low findings grade Green; an unreachable service makes it Yellow', () => {
  const low = msRunGrades(JOBS, [item('a', 'low')], 'ingest', 'now')
  assert.equal(low.areas[0].rating, 'GREEN')
  assert.deepEqual(low.areas[0].findingIds, ['a'])
  const unreachable = msRunGrades(
    [{ job: 'code', ok: true, rating: 'yellow', unreachable: ['Supabase'] }],
    [],
    'ingest',
    'now'
  )
  assert.equal(unreachable.areas[0].rating, 'YELLOW')
  assert.deepEqual(unreachable.areas[0].unreachable, ['Supabase'])
})

test('an older report shows its saved grade, whatever was decided since', () => {
  const saved = msRunGrades(JOBS, [item('a', 'critical')], 'ingest', 'now')
  // Since then the critical finding was accepted: the report keeps Red.
  const own = [item('a', 'critical', 'ACCEPTED_RISK')]
  const areas = msWithSavedGrades(
    msReportAreas(JOBS, own, null),
    msSavedGrades(JSON.parse(JSON.stringify(saved)))
  )
  assert.equal(areas[0].rating, 'RED')
  assert.equal(areas[0].findings, 1)
})

test('the latest report grades live by the same rule as the saved grade', () => {
  const items = [
    item('a', 'low'),
    item('b', 'medium', 'OPEN', 'FINDING', 'intrusion'),
  ]
  const live = msReportAreas(JOBS, items, items)
  const saved = msRunGrades(JOBS, items, 'ingest', 'now')
  assert.deepEqual(
    live.map(a => a.rating),
    saved.areas.map(a => a.rating)
  )
})

test('a report with no saved grade (a failed run) shows none', () => {
  const areas = msWithSavedGrades(msReportAreas(JOBS, [], null), null)
  assert.deepEqual(
    areas.map(a => a.rating),
    [null, null, null]
  )
  assert.equal(msSavedGrades(null), null)
  assert.equal(msSavedGrades({ areas: 'x' }), null)
})
