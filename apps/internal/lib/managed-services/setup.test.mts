// Run: npx tsx --test apps/internal/lib/managed-services/setup.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  msNeededServices,
  msServiceState,
  msTargetsChangedAt,
} from './setup.ts'
import type { MsApp } from './types.ts'

const passed = {
  service: 'GITHUB' as const,
  tokenHint: 'abcd',
  tokenSavedAt: '2026-12-01 10:00:00+00',
  testedAt: '2026-12-02 10:00:00+00',
  testError: null,
}

test('a pass from before the targets changed asks for another test', () => {
  assert.equal(
    msServiceState(passed, true, '2026-12-10 09:00:00.5+00'),
    'stale'
  )
  assert.equal(
    msServiceState(passed, true, '2026-12-01T09:00:00Z'),
    'connected'
  )
  assert.equal(msServiceState(passed, true), 'connected')
})

test('a failed test stays failing, whenever the targets changed', () => {
  const failing = { ...passed, testError: 'acme/web: no access' }
  assert.equal(msServiceState(failing, true, '2026-12-10T00:00:00Z'), 'failing')
  assert.equal(
    msServiceState({ ...passed, testedAt: null }, true, '2026-12-10T00:00:00Z'),
    'untested'
  )
  assert.equal(msServiceState(undefined, true), 'missing')
  assert.equal(msServiceState(undefined, false), 'unused')
})

test('targets change when a project joins or a link is made', () => {
  const apps = [
    {
      projectId: 'p1',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
      posthog: [],
    },
    {
      projectId: 'p2',
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-11T00:00:00Z',
      posthog: [{ id: '1', name: 'Web' }],
      resend: [{ name: 'mail.example.com' }],
    },
  ]
  const repos = [
    {
      projectId: 'p1',
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
    {
      projectId: 'p2',
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z',
    },
    // A project the contract doesn't monitor.
    {
      projectId: 'p9',
      createdAt: '2026-12-20T00:00:00Z',
      updatedAt: '2026-12-20T00:00:00Z',
    },
  ]
  const links = [
    {
      projectId: 'p1',
      provider: 'VERCEL',
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-11-15T00:00:00Z',
    },
  ]
  assert.deepEqual(msTargetsChangedAt(apps, repos, links), {
    // p2 joined Dec 10 with a repo linked long before.
    GITHUB: '2026-12-10T00:00:00Z',
    // Relinked (restored) Nov 15.
    VERCEL: '2026-11-15T00:00:00Z',
    POSTHOG: '2026-12-11T00:00:00Z',
    RESEND: '2026-12-11T00:00:00Z',
  })
})

test('Resend is needed once a project names a sending domain', () => {
  const app: MsApp = {
    projectId: 'p',
    name: 'P',
    repos: ['acme/web'],
    vercel: [],
    supabase: [],
    posthog: [],
    resend: [],
  }
  assert.deepEqual(msNeededServices([app]), ['GITHUB'])
  assert.deepEqual(
    msNeededServices([{ ...app, resend: [{ name: 'mail.example.com' }] }]),
    ['GITHUB', 'RESEND']
  )
})
