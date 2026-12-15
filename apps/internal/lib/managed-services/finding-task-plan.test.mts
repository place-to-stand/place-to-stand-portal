// Run: npx tsx --test apps/internal/lib/managed-services/finding-task-plan.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { findingsAreAbout, planFindingTasks } from './finding-task-plan.ts'

const finding = (
  id: string,
  suggestedProjectId: string | null,
  task: unknown = null
) => ({
  id,
  task,
  suggestedProjectId,
  projects: [{ id: 'web' }, { id: 'api' }],
})

const ids = (groups: { findings: { id: string }[] }[]) =>
  groups.map(g => g.findings.map(f => f.id))

test('one task per project groups findings by the project they are about', () => {
  const details = [
    finding('a', 'web'),
    finding('b', 'api'),
    finding('c', 'web'),
  ]
  const plan = planFindingTasks(['a', 'b', 'c'], details, 'project')
  assert.deepEqual(
    plan.groups.map(g => g.projectId),
    ['web', 'api']
  )
  assert.deepEqual(ids(plan.groups), [['a', 'c'], ['b']])
  assert.deepEqual(plan.failed, [])
})

test('one task per project skips findings it cannot place', () => {
  const plan = planFindingTasks(
    ['a', 'b'],
    [finding('a', null), finding('b', 'web')],
    'project'
  )
  assert.deepEqual(ids(plan.groups), [['b']])
  assert.deepEqual(plan.failed, [
    { id: 'a', error: 'Open it to pick the project for its task.' },
  ])
})

test('one task for all goes on the project most findings are about', () => {
  const details = [
    finding('a', 'api'),
    finding('b', 'web'),
    finding('c', 'web'),
    finding('d', null),
  ]
  const plan = planFindingTasks(['a', 'b', 'c', 'd'], details, 'all')
  assert.equal(plan.groups.length, 1)
  assert.equal(plan.groups[0].projectId, 'web')
  // Unplaced findings join the one task, after the placed ones.
  assert.deepEqual(ids(plan.groups), [['b', 'c', 'a', 'd']])
})

test('one task for all: the first project listed wins a tie', () => {
  const plan = planFindingTasks(
    ['a', 'b'],
    [finding('a', 'api'), finding('b', 'web')],
    'all'
  )
  assert.equal(plan.groups[0].projectId, 'api')
})

test('one task for all uses the project picked when the findings are about it', () => {
  const details = [
    finding('a', 'api'),
    finding('b', 'web'),
    finding('c', 'web'),
  ]
  assert.equal(
    planFindingTasks(['a', 'b', 'c'], details, 'all', 'api').groups[0]
      .projectId,
    'api'
  )
  // A project none is about is ignored.
  assert.equal(
    planFindingTasks(['a', 'b', 'c'], details, 'all', 'other').groups[0]
      .projectId,
    'web'
  )
})

test('one task for all with no placeable finding makes no task', () => {
  const plan = planFindingTasks(['a'], [finding('a', null)], 'all', 'web')
  assert.deepEqual(plan.groups, [])
  assert.deepEqual(plan.failed, [
    { id: 'a', error: 'Open it to pick the project for its task.' },
  ])
})

test('findings that are gone or already tasks are skipped with why', () => {
  for (const together of ['all', 'project'] as const) {
    const plan = planFindingTasks(
      ['gone', 'tasked', 'tasked-unplaced', 'ok'],
      [
        null,
        finding('tasked', 'web', { id: 't' }),
        finding('tasked-unplaced', null, { id: 't' }),
        finding('ok', 'web'),
      ],
      together
    )
    assert.deepEqual(ids(plan.groups), [['ok']])
    assert.deepEqual(plan.failed, [
      { id: 'gone', error: 'This finding no longer exists.' },
      { id: 'tasked', error: 'It is already a task.' },
      { id: 'tasked-unplaced', error: 'It is already a task.' },
    ])
  }
})

test('findingsAreAbout: only a project a placeable finding is about', () => {
  const details = [finding('a', 'web'), finding('b', 'api', { id: 't' }), null]
  assert.equal(findingsAreAbout(details, 'web'), true)
  assert.equal(findingsAreAbout(details, 'api'), false)
  assert.equal(findingsAreAbout(details, 'other'), false)
})
