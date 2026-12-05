// Run: npx tsx --test apps/internal/lib/managed-services/finding-reopen.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { reopenNote, reopenReason } from './finding-reopen.ts'

const NOW = new Date('2026-12-02T12:00:00.000Z')
const RECENT = '2026-11-20T12:00:00.000Z'
const LONG_AGO = '2026-08-01T12:00:00.000Z'

const existing = (over: Partial<Parameters<typeof reopenReason>[0]> = {}) => ({
  status: 'ACCEPTED_RISK' as const,
  severity: 'high',
  files: ['a.sql'],
  decidedAt: RECENT,
  decisionNote: 'server-side only',
  ...over,
})
const seen = (over: Partial<Parameters<typeof reopenReason>[1]> = {}) => ({
  severity: 'high',
  files: ['a.sql'],
  kind: 'FINDING' as const,
  ...over,
})

test('an accepted risk seen unchanged stays accepted', () => {
  assert.equal(reopenReason(existing(), seen(), 'FINDING', NOW), null)
})

test('a false positive seen unchanged stays closed', () => {
  assert.equal(
    reopenReason(
      existing({ status: 'FALSE_POSITIVE' }),
      seen(),
      'FINDING',
      NOW
    ),
    null
  )
})

test('resolved and not-reproduced findings reopen when seen', () => {
  assert.ok(reopenReason(existing({ status: 'RESOLVED' }), seen(), null, NOW))
  assert.ok(
    reopenReason(existing({ status: 'NOT_REPRODUCED' }), seen(), null, NOW)
  )
})

test('an open finding is left alone', () => {
  assert.equal(
    reopenReason(existing({ status: 'OPEN' }), seen(), null, NOW),
    null
  )
})

test('an accepted risk past 90 days comes back for review', () => {
  assert.match(
    reopenReason(existing({ decidedAt: LONG_AGO }), seen(), 'FINDING', NOW) ??
      '',
    /due for review on 2026-10-30/
  )
})

test('a false positive never expires', () => {
  assert.equal(
    reopenReason(
      existing({ status: 'FALSE_POSITIVE', decidedAt: LONG_AGO }),
      seen(),
      'FINDING',
      NOW
    ),
    null
  )
})

test('a decided finding reopens when it gets more severe', () => {
  assert.match(
    reopenReason(existing(), seen({ severity: 'critical' }), 'FINDING', NOW) ??
      '',
    /high to critical/
  )
  assert.equal(
    reopenReason(existing(), seen({ severity: 'medium' }), 'FINDING', NOW),
    null
  )
})

test('a decided finding reopens when it spreads to another file', () => {
  assert.match(
    reopenReason(
      existing(),
      seen({ files: ['a.sql', 'b.sql'] }),
      'FINDING',
      NOW
    ) ?? '',
    /also covers b\.sql/
  )
})

test('files recorded before tracking began do not reopen it', () => {
  assert.equal(
    reopenReason(
      existing({ files: null }),
      seen({ files: ['b.sql'] }),
      'FINDING',
      NOW
    ),
    null
  )
})

test('a false positive that is now confirmed reopens', () => {
  assert.match(
    reopenReason(
      existing({ status: 'FALSE_POSITIVE' }),
      seen({ kind: 'FINDING' }),
      'FLAGGED',
      NOW
    ) ?? '',
    /now confirmed/
  )
})

test('the reopen note keeps the earlier decision', () => {
  assert.equal(
    reopenNote('it was seen again.', 'fixed in #12'),
    'Reopened automatically: it was seen again. Earlier: fixed in #12'
  )
  assert.equal(reopenNote('x'.repeat(3000), null).length, 2000)
  assert.equal(
    reopenNote('it was seen again.', 'Closed automatically: not seen.'),
    'Reopened automatically: it was seen again.'
  )
})

test('a finding fixed in production but seen again stays as it is', () => {
  assert.equal(
    reopenReason(
      existing({ status: 'FIXED_IN_PRODUCTION' }),
      seen(),
      'FINDING',
      NOW
    ),
    null
  )
})

test('an accepted risk with its own review date uses that date', () => {
  // Past the contract's 90 days, but its own date is still ahead.
  assert.equal(
    reopenReason(
      existing({ decidedAt: LONG_AGO, riskExpiresOn: '2027-01-15' }),
      seen(),
      'FINDING',
      NOW
    ),
    null
  )
  // Its own date passed, though the contract's 90 days haven't.
  assert.match(
    reopenReason(
      existing({
        decidedAt: '2026-11-20T12:00:00.000Z',
        riskExpiresOn: '2026-12-01',
      }),
      seen(),
      'FINDING',
      NOW
    ) ?? '',
    /due for review on 2026-12-01/
  )
})
