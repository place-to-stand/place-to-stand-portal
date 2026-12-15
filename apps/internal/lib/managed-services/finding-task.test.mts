// Run: npx tsx --test apps/internal/lib/managed-services/finding-task.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  bulkTaskProject,
  findingTaskFields,
  findingTaskOptionsSchema,
  findingFoundIn,
  findingProjectId,
  findingTaskDraft,
  findingsTaskDraft,
} from './finding-task.ts'
import { msAwaitsReview, msTaskDoneAwaitingFix } from './finding-tasked.ts'
import type { MsApp } from './types.ts'

const app = (over: Partial<MsApp>): MsApp => ({
  projectId: 'p',
  name: 'P',
  repos: [],
  vercel: [],
  supabase: [],
  posthog: [],
  resend: [],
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
  app({
    projectId: 'site',
    name: 'Website',
    repos: ['pts/site'],
    resend: [{ name: 'mail.example.com' }],
  }),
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

test('the draft escapes the runner’s text', () => {
  const draft = findingTaskDraft({
    number: 14,
    title: 'Missing <auth>',
    severity: 'needs_review',
    job: 'security_scan',
    area: 'code',
    key: 'scan:pts/portal:missing-auth',
    evidence: 'route.ts:12 has <script>',
    suggestedFix: 'Call ensureProjectAccess.',
  })
  assert.equal(draft.title, '#14 Missing <auth>')
  assert.match(draft.description, /Finding #14 · /)
  assert.match(draft.description, /&lt;script&gt;/)
  assert.doesNotMatch(draft.description, /<script>/)
  assert.match(draft.description, /Severity: needs review/)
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
  assert.deepEqual(
    findingFoundIn(APPS, 'resend:mail-example-com:undelivered'),
    { label: 'Resend: mail.example.com', href: undefined }
  )
  assert.equal(
    findingProjectId(APPS, 'resend:mail-example-com:undelivered'),
    'site'
  )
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

test('bulk tasks go on the project the finding is about', () => {
  const projects = [{ id: 'p1' }, { id: 'p2' }]
  assert.deepEqual(
    bulkTaskProject({ task: null, suggestedProjectId: 'p2', projects }),
    { projectId: 'p2' }
  )
})

test('bulk tasks skip a finding that is a task already', () => {
  assert.deepEqual(
    bulkTaskProject({
      task: { id: 't1' },
      suggestedProjectId: 'p1',
      projects: [{ id: 'p1' }],
    }),
    { error: 'It is already a task.' }
  )
})

test('bulk tasks skip a finding whose project is unclear', () => {
  const projects = [{ id: 'p1' }, { id: 'p2' }]
  for (const suggestedProjectId of [null, 'gone']) {
    assert.deepEqual(
      bulkTaskProject({ task: null, suggestedProjectId, projects }),
      { error: 'Open it to pick the project for its task.' }
    )
  }
})

test('a finding task gets the person and date picked, or neither', () => {
  assert.deepEqual(
    findingTaskFields({ assigneeId: 'u1', dueOn: '2026-12-20' }),
    {
      assigneeIds: ['u1'],
      dueOn: '2026-12-20',
    }
  )
  for (const none of [{}, { assigneeId: null, dueOn: null }, { dueOn: '' }]) {
    assert.deepEqual(findingTaskFields(none), { assigneeIds: [], dueOn: null })
  }
})

test('a finding task’s due date is a calendar day or empty', () => {
  const ok = (dueOn: unknown) =>
    findingTaskOptionsSchema.safeParse({ dueOn }).success
  assert.ok(ok('2026-12-20'))
  assert.ok(ok(''))
  assert.ok(ok(null))
  assert.ok(ok(undefined))
  assert.ok(!ok('next week'))
  assert.ok(!ok('2026-12-20T00:00:00Z'))
})

const FINDING = {
  number: 15,
  title: 'Session <data>',
  severity: 'medium',
  job: 'code',
  area: 'code',
  key: 'scan:pts/portal:session',
  evidence: 'proxy.ts:106',
  suggestedFix: null,
}

test('one task for several findings names them all, a section each, escaped', () => {
  const draft = findingsTaskDraft([
    FINDING,
    { ...FINDING, number: 17, title: 'Password max' },
  ])
  assert.equal(
    draft.title,
    'Fix 2 findings: #15 Session <data>, #17 Password max'
  )
  assert.match(draft.description, /<h2>#15 Session &lt;data&gt;<\/h2>/)
  assert.match(draft.description, /<h2>#17 Password max<\/h2>/)
  assert.doesNotMatch(draft.description, /Suggested fix/)
})

test('one finding on its own keeps the single-finding draft', () => {
  const draft = findingsTaskDraft([FINDING])
  assert.equal(draft.title, '#15 Session <data>')
})

test('a long shared title is clipped', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    ...FINDING,
    number: i + 1,
    title: 'A fairly long finding title',
  }))
  const { title } = findingsTaskDraft(many)
  assert.ok(title.length <= 120)
  assert.ok(title.endsWith('…'))
})

const TASK = { id: 't', status: 'IN_PROGRESS', assignee: null, assignees: 0 }

test('a tasked Open finding is out of To review; an untasked one is in', () => {
  assert.equal(msAwaitsReview({ status: 'OPEN', liveTask: null }), true)
  assert.equal(msAwaitsReview({ status: 'OPEN', liveTask: TASK }), false)
  assert.equal(msAwaitsReview({ status: 'OPEN', tasked: true }), false)
  assert.equal(
    msAwaitsReview({ status: 'FIXED_IN_PRODUCTION', liveTask: null }),
    false
  )
})

test('a Done task on an Open finding is back to review, to mark it fixed', () => {
  assert.equal(
    msAwaitsReview({ status: 'OPEN', liveTask: { ...TASK, status: 'DONE' } }),
    true
  )
  const done = { ...TASK, status: 'DONE' }
  assert.equal(msTaskDoneAwaitingFix({ status: 'OPEN', liveTask: done }), true)
  assert.equal(msTaskDoneAwaitingFix({ status: 'OPEN', liveTask: TASK }), false)
  assert.equal(
    msTaskDoneAwaitingFix({ status: 'RESOLVED', liveTask: done }),
    false
  )
})
