// Run: npx tsx --test apps/internal/lib/managed-services/finding-task.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  findingFoundIn,
  findingProjectId,
  findingTaskDraft,
} from './finding-task.ts'
import type { MsApp } from './types.ts'

const app = (over: Partial<MsApp>): MsApp => ({
  projectId: 'p',
  name: 'P',
  repos: [],
  vercel: [],
  supabase: [],
  posthog: [],
  ...over,
})
const APPS = [
  app({
    projectId: 'portal',
    name: 'Portal',
    repos: ['pts/portal'],
    vercel: [
      {
        id: 'prj_1',
        name: 'place-to-stand-portal',
        url: 'https://vercel.com/pts/place-to-stand-portal',
        teamId: null,
      },
    ],
    supabase: [
      {
        ref: 'abc',
        name: 'portal',
        url: 'https://supabase.com/dashboard/project/abc',
      },
    ],
  }),
  app({ projectId: 'site', name: 'Website', repos: ['pts/site'] }),
]

test('a finding goes on the project its repo or service belongs to', () => {
  assert.equal(findingProjectId(APPS, 'scan:pts/site:ci-untrusted'), 'site')
  assert.equal(
    findingProjectId(APPS, 'status:pts/portal:stale-pr:12'),
    'portal'
  )
  assert.equal(
    findingProjectId(APPS, 'vercel:place-to-stand-portal:new-deployer:kris'),
    'portal'
  )
  assert.equal(
    findingProjectId(APPS, 'scan:supabase-abc:rls:public.x'),
    'portal'
  )
  assert.equal(findingProjectId(APPS, 'supabase:portal:probe-paths'), 'portal')
})

test('it falls back to the only project, or none', () => {
  assert.equal(findingProjectId(APPS, 'posthog:other:x'), null)
  assert.equal(findingProjectId([APPS[1]], 'posthog:other:x'), 'site')
})

test('the draft escapes the runner’s text and links back', () => {
  const draft = findingTaskDraft(
    {
      number: 14,
      title: 'Missing <auth>',
      severity: 'needs_review',
      job: 'security_scan',
      area: 'code',
      key: 'scan:pts/portal:missing-auth',
      evidence: 'route.ts:12 has <script>',
      suggestedFix: 'Call ensureProjectAccess.',
    },
    '/managed-services/x/findings?finding=1'
  )
  assert.equal(draft.title, '#14 Missing <auth>')
  assert.match(draft.description, /Finding #14 · /)
  assert.match(draft.description, /&lt;script&gt;/)
  assert.doesNotMatch(draft.description, /<script>/)
  assert.match(draft.description, /Severity: needs review/)
  assert.match(draft.description, /findings\?finding=1/)
})

test('found in links the repo or service project when it can', () => {
  assert.deepEqual(findingFoundIn(APPS, 'scan:pts/site:ci-untrusted'), {
    label: 'pts/site',
    href: 'https://github.com/pts/site',
  })
  assert.deepEqual(findingFoundIn(APPS, 'scan:supabase-abc:rls'), {
    label: 'Supabase: portal',
    href: 'https://supabase.com/dashboard/project/abc',
  })
  assert.deepEqual(
    findingFoundIn(APPS, 'vercel:place-to-stand-portal:new-deployer:kris'),
    {
      label: 'Vercel: place-to-stand-portal',
      href: 'https://vercel.com/pts/place-to-stand-portal',
    }
  )
  assert.deepEqual(findingFoundIn(APPS, 'posthog:web:traffic-drop'), {
    label: 'PostHog: web',
    href: undefined,
  })
  assert.equal(findingFoundIn(APPS, 'scan:supabase-zzz:rls'), null)
})

test('a bare vercel.com link is not the project', () => {
  const apps = [
    app({
      vercel: [
        { id: 'prj_2', name: 'site', url: 'https://vercel.com', teamId: null },
      ],
    }),
  ]
  assert.deepEqual(findingFoundIn(apps, 'vercel:site:x'), {
    label: 'Vercel: site',
    href: undefined,
  })
})
