// Run: npx tsx --test apps/internal/lib/mcp/two-factor-approvals-utils.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { twoFactorStep } from '@pts/db/two-factor'

import {
  APPROVAL_WINDOW_MS,
  MAX_APPROVALS,
  MAX_SESSIONS,
  OAUTH_APPROVALS_KEY,
  approvalClaimedBy,
  readRecord,
  withApproval,
  withClaimedSession,
  type OAuthSession,
} from './two-factor-approvals-utils.ts'

const now = new Date('2026-12-01T12:00:00.000Z')
const later = (ms: number) => new Date(now.getTime() + ms)
const session = (id: string, ms: number): OAuthSession => ({
  id,
  createdAt: later(ms),
})
const empty = { approvals: [], sessions: [] }
const approved = withApproval(empty, 'claude', now)

const HOSTED = 'https://abcdefghijklmnop.supabase.co'

test('the first session of the app after a page approval claims it', () => {
  const real = session('real', 1_000)
  const claimed = approvalClaimedBy(approved, 'claude', real, [real])
  assert.equal(claimed?.clientId, 'claude')
})

test('a second session after the same approval does not', () => {
  const real = session('real', 1_000)
  const sneaky = session('sneaky', 20_000)
  assert.equal(
    approvalClaimedBy(approved, 'claude', sneaky, [real, sneaky]),
    null
  )
})

test('no approval, another app, or a session long after: no', () => {
  const real = session('real', 1_000)
  assert.equal(approvalClaimedBy(empty, 'claude', real, [real]), null)
  assert.equal(approvalClaimedBy(approved, 'other', real, [real]), null)
  const late = session('late', APPROVAL_WINDOW_MS + 60_000)
  assert.equal(approvalClaimedBy(approved, 'claude', late, [late]), null)
})

test('a session begun even a second before the approval does not claim it', () => {
  const early = session('early', -1_000)
  assert.equal(approvalClaimedBy(approved, 'claude', early, [early]), null)
})

test('an app that first calls long after connecting still counts', () => {
  const real = session('real', 1_000)
  // No request time is involved: only when the session began.
  assert.ok(approvalClaimedBy(approved, 'claude', real, [real]))
})

test('a session from before the approval neither claims it nor blocks it', () => {
  const before = session('before', -60_000)
  const real = session('real', 1_000)
  assert.equal(
    approvalClaimedBy(approved, 'claude', before, [before, real]),
    null
  )
  assert.ok(approvalClaimedBy(approved, 'claude', real, [before, real]))
})

test('a session that claimed an earlier approval does not block the next', () => {
  const first = session('first', -2_000)
  const second = session('second', 1_000)
  const record = { ...approved, sessions: ['first'] }
  assert.ok(approvalClaimedBy(record, 'claude', second, [first, second]))
})

test('a claimed approval is used up; the session is kept, signed-out ones pruned', () => {
  const real = session('real', 1_000)
  const record = { ...approved, sessions: ['old', 'gone'] }
  const claimed = approvalClaimedBy(record, 'claude', real, [real])
  assert.ok(claimed)
  const after = withClaimedSession(record, 'real', claimed, id => id !== 'gone')
  assert.deepEqual(after.sessions, ['old', 'real'])
  assert.equal(after.approvals.length, 0)
})

test('reads only well-formed entries and keeps the lists short', () => {
  assert.deepEqual(readRecord(null), empty)
  assert.deepEqual(
    readRecord({
      [OAUTH_APPROVALS_KEY]: {
        approvals: [{ clientId: 'a', at: now.toISOString() }, { at: 'x' }, 7],
        sessions: ['s', 3],
      },
    }),
    { approvals: [{ clientId: 'a', at: now.toISOString() }], sessions: ['s'] }
  )
  let record = readRecord(null)
  for (let n = 0; n < MAX_APPROVALS + 5; n += 1) {
    record = withApproval(record, String(n), now)
  }
  assert.equal(record.approvals.length, MAX_APPROVALS)
  assert.equal(
    withApproval(record, 'x', later(APPROVAL_WINDOW_MS + 60_000)).approvals
      .length,
    1
  )
  for (let n = 0; n < MAX_SESSIONS + 5; n += 1) {
    record = withClaimedSession(
      record,
      `s${n}`,
      record.approvals[0],
      () => true
    )
  }
  assert.equal(record.sessions.length, MAX_SESSIONS)
  assert.equal(record.sessions.at(-1), `s${MAX_SESSIONS + 4}`)
})

test('two-factor steps: code when an app is set up, setup for staff only', () => {
  assert.equal(
    twoFactorStep({
      role: 'CLIENT',
      hasTwoFactor: false,
      aal: 'aal1',
      supabaseUrl: HOSTED,
    }),
    null
  )
  assert.equal(
    twoFactorStep({
      role: 'ADMIN',
      hasTwoFactor: false,
      aal: 'aal1',
      supabaseUrl: HOSTED,
    }),
    'setup'
  )
  assert.equal(
    twoFactorStep({
      role: 'SALES',
      hasTwoFactor: false,
      aal: 'aal2',
      supabaseUrl: HOSTED,
    }),
    'setup'
  )
  assert.equal(
    twoFactorStep({
      role: 'CLIENT',
      hasTwoFactor: true,
      aal: 'aal1',
      supabaseUrl: HOSTED,
    }),
    'code'
  )
  assert.equal(
    twoFactorStep({
      role: 'ADMIN',
      hasTwoFactor: true,
      aal: undefined,
      supabaseUrl: HOSTED,
    }),
    'code'
  )
  assert.equal(
    twoFactorStep({
      role: 'ADMIN',
      hasTwoFactor: true,
      aal: 'aal2',
      supabaseUrl: HOSTED,
    }),
    null
  )
})
