// Run: npx tsx --test apps/internal/lib/assignees/people-in-all.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { peopleInAll } from './people-in-all.ts'

const person = (id: string) => ({ id, name: id, avatarUrl: null })

test('only people every list offers, in the first list’s order', () => {
  assert.deepEqual(
    peopleInAll([
      [person('b'), person('a'), person('c')],
      [person('a'), person('b')],
      [person('b'), person('a'), person('d')],
    ]).map(p => p.id),
    ['b', 'a']
  )
})

test('one list is itself; none is nobody', () => {
  assert.deepEqual(
    peopleInAll([[person('a')]]).map(p => p.id),
    ['a']
  )
  assert.deepEqual(peopleInAll([]), [])
})
