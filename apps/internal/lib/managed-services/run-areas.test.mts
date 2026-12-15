// Run: npx tsx --test apps/internal/lib/managed-services/run-areas.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  msAreasOfKind,
  msCoversFinding,
  msRunCoverage,
  msRunKindLabel,
  msRunKindOf,
  msScheduleSelection,
  msSelectionLabel,
  msSourceOf,
} from './run-areas.ts'

test('a run kind is full_report or its areas; older kinds map to areas', () => {
  assert.equal(msRunKindOf(['code', 'intrusion', 'health']), 'full_report')
  assert.equal(msRunKindOf(['intrusion', 'health']), 'health+intrusion')
  assert.deepEqual(msAreasOfKind('health+intrusion'), ['intrusion', 'health'])
  assert.deepEqual(msAreasOfKind('full_report'), [
    'code',
    'intrusion',
    'health',
  ])
  assert.deepEqual(msAreasOfKind('status'), ['code'])
  assert.deepEqual(msAreasOfKind('log_trace'), ['intrusion', 'health'])
})

test('labels name areas, the scan depth when code scans changed files only', () => {
  assert.equal(msRunKindLabel('full_report'), 'Full report')
  assert.equal(msRunKindLabel('code', 'changes'), 'Code (changed files)')
  assert.equal(msRunKindLabel('health+intrusion'), 'Intrusion + Health')
  assert.equal(msRunKindLabel('log_trace'), 'Health & intrusion')
  assert.equal(
    msSelectionLabel({ areas: ['intrusion'], codeScan: 'changes' }),
    'Intrusion'
  )
})

test('older schedules: a status check without a scan scans changed files only', () => {
  assert.deepEqual(msScheduleSelection(['status'], 'full'), {
    areas: ['code'],
    codeScan: 'changes',
  })
  assert.deepEqual(
    msScheduleSelection(['security_scan', 'log_trace'], 'full'),
    {
      areas: ['code', 'intrusion', 'health'],
      codeScan: 'full',
    }
  )
  assert.deepEqual(msScheduleSelection(['code', 'health'], 'changes'), {
    areas: ['code', 'health'],
    codeScan: 'changes',
  })
})

test('sources come from the key', () => {
  assert.equal(msSourceOf('scan:o/r:rls-disabled:x.sql'), 'scan')
  assert.equal(msSourceOf('vercel:app:new-deployer:kris'), 'vercel')
  assert.equal(msSourceOf('resend:mail-example-com:undelivered'), 'resend')
  assert.equal(msSourceOf('mystery:x'), null)
})

test('a health run that read Resend covers its findings; one that did not, doesn’t', () => {
  const read = msRunCoverage([
    { job: 'health', ok: true, sources: ['vercel', 'resend'] },
  ])
  const unread = msRunCoverage([
    { job: 'health', ok: true, sources: ['vercel'] },
  ])
  const finding = {
    area: 'health' as const,
    key: 'resend:mail-example-com:undelivered',
    scanFact: false,
  }
  assert.equal(msCoversFinding(read, finding), true)
  assert.equal(msCoversFinding(unread, finding), false)
})

test('a run covers a finding when it ran its area and read its source', () => {
  const coverage = msRunCoverage([
    { job: 'code', ok: true, sources: ['scan', 'status'], scanMode: 'full' },
    { job: 'health', ok: false },
  ])
  const covers = (area: 'code' | 'health', key: string, scanFact = false) =>
    msCoversFinding(coverage, { area, key, scanFact })
  assert.equal(covers('code', 'scan:o/r:rule'), true)
  assert.equal(covers('code', 'status:o/r:stale-pr:1'), true)
  // Vercel wasn't reached: its deploy changes weren't checked.
  assert.equal(covers('code', 'vercel:app:new-deployer:x'), false)
  // Health didn't complete.
  assert.equal(covers('health', 'posthog:app:traffic-drop'), false)
})

test('a changed-files scan covers scan facts, not judged scan findings', () => {
  const coverage = msRunCoverage([
    { job: 'code', ok: true, sources: ['scan'], scanMode: 'changes' },
  ])
  assert.equal(
    msCoversFinding(coverage, {
      area: 'code',
      key: 'scan:o/r:rule',
      scanFact: false,
    }),
    false
  )
  assert.equal(
    msCoversFinding(coverage, {
      area: 'code',
      key: 'scan:o/r:dep',
      scanFact: true,
    }),
    true
  )
})

test('runs before areas cover what their job read', () => {
  const coverage = msRunCoverage([
    { job: 'status', ok: true },
    { job: 'log_trace', ok: true },
  ])
  const covers = (area: 'code' | 'intrusion', key: string) =>
    msCoversFinding(coverage, { area, key, scanFact: false })
  assert.equal(covers('code', 'status:o/r:stale-pr:1'), true)
  assert.equal(covers('code', 'vercel:app:new-deployer:x'), true)
  assert.equal(covers('code', 'scan:o/r:rule'), false)
  assert.equal(covers('intrusion', 'supabase:db:probe-paths'), true)
})
