// Run: npx tsx --test apps/internal/lib/managed-services/schedule-plan.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  msPlanRuns,
  msScheduleOverlaps,
  type MsSchedule,
} from './schedule-plan.ts'

const schedule = (
  id: string,
  selection: MsSchedule['selection'],
  over: Partial<MsSchedule> = {}
): MsSchedule => ({
  id,
  selection,
  cadence: 'DAILY',
  nextRunAt: '2027-01-04T14:00:00.000Z',
  skips: [],
  forced: [],
  overlap: null,
  ...over,
})

const FULL = ['code', 'intrusion', 'health'] as MsSchedule['selection']['areas']

test('a daily changed-files code check skips on the weekly full report day', () => {
  const daily = schedule(
    'daily',
    { areas: ['code'], codeScan: 'changes' },
    { overlap: 'SKIP' }
  )
  const weekly = schedule(
    'weekly',
    { areas: FULL, codeScan: 'full' },
    { cadence: 'WEEKLY', overlap: 'RUN_BOTH' }
  )
  const runs = msPlanRuns([daily, weekly], {
    until: new Date('2027-01-11T00:00:00Z'),
  })
  const first = runs.find(
    r => r.scheduleId === 'daily' && r.at === '2027-01-04T14:00:00.000Z'
  )
  const second = runs.find(
    r => r.scheduleId === 'daily' && r.at === '2027-01-05T14:00:00.000Z'
  )
  assert.equal(first?.state, 'skipped')
  assert.equal(second?.state, 'scheduled')
})

test('a changed-files scan does not cover a full one', () => {
  const full = schedule('full', { areas: ['code'], codeScan: 'full' })
  const changes = schedule('changes', { areas: ['code'], codeScan: 'changes' })
  const [o] = msScheduleOverlaps(full, [changes])
  assert.deepEqual(o.areas, ['code'])
  assert.equal(o.covers, false)
  assert.equal(o.coveredByThis, true)
})

test('schedules on different areas do not overlap', () => {
  const code = schedule('code', { areas: ['code'], codeScan: 'full' })
  const health = schedule('health', { areas: ['health'], codeScan: 'full' })
  assert.deepEqual(msScheduleOverlaps(code, [health]), [])
})
