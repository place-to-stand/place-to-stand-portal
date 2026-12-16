// Run: npx tsx --test apps/internal/lib/list-columns/columns.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  isDefaultListView,
  listColumnsFor,
  listColumnsMinWidth,
  parseListViewSettings,
  resolveListColumns,
  type ListColumn,
} from './columns.ts'

const columns: ListColumn[] = [
  { id: 'name', label: 'Name', width: 240 },
  { id: 'tags', label: 'Tags', width: 160 },
  { id: 'hours', label: 'Hours', width: 120, minWidth: 80 },
  { id: 'people', label: 'People', width: 80 },
  { id: 'notes', label: 'Notes', width: 200, hiddenByDefault: true },
]

const ids = (list: { id: string }[]) => list.map(column => column.id)

test('no settings: default order, default visibility and widths', () => {
  const resolved = resolveListColumns(columns, undefined)
  assert.deepEqual(ids(resolved), ['name', 'tags', 'hours', 'people', 'notes'])
  assert.deepEqual(
    resolved.map(column => column.visible),
    [true, true, true, true, false]
  )
  assert.equal(resolved[0]?.currentWidth, 240)
  assert.equal(resolved[1]?.currentWidth, 160)
  assert.equal(resolved[1]?.resized, false)
})

test('saved order wins, the first column included', () => {
  const resolved = resolveListColumns(columns, {
    order: ['people', 'name', 'tags', 'hours', 'notes'],
  })
  assert.deepEqual(ids(resolved), ['people', 'name', 'tags', 'hours', 'notes'])
})

test('an order saved without the first column puts it back first', () => {
  // Layouts saved while the first column was fixed don't name it.
  const resolved = resolveListColumns(columns, {
    order: ['people', 'tags', 'hours', 'notes'],
  })
  assert.deepEqual(ids(resolved), ['name', 'people', 'tags', 'hours', 'notes'])
})

test('unknown ids drop; a column missing from the order lands after its default neighbour', () => {
  const resolved = resolveListColumns(columns, {
    order: ['people', 'gone', 'tags', 'notes'],
  })
  // hours follows tags by default.
  assert.deepEqual(ids(resolved), ['name', 'people', 'tags', 'hours', 'notes'])
})

test('a new first movable column goes to the front', () => {
  const resolved = resolveListColumns(columns, {
    order: ['hours', 'people', 'notes'],
  })
  assert.deepEqual(ids(resolved), ['name', 'tags', 'hours', 'people', 'notes'])
})

test('visibility: saved choices win, the first column included', () => {
  const resolved = resolveListColumns(columns, {
    visibility: { name: false, tags: false, notes: true },
  })
  assert.deepEqual(
    resolved.map(column => column.visible),
    [false, false, true, true, true]
  )
})

test('widths clamp to the column minimum; the first column resizes too', () => {
  const resolved = resolveListColumns(columns, {
    widths: { hours: 20, tags: 300, name: 500 },
  })
  assert.equal(resolved.find(c => c.id === 'hours')?.currentWidth, 80)
  assert.equal(resolved.find(c => c.id === 'tags')?.currentWidth, 300)
  assert.equal(resolved.find(c => c.id === 'tags')?.resized, true)
  assert.equal(resolved.find(c => c.id === 'name')?.currentWidth, 500)
  assert.equal(resolved.find(c => c.id === 'name')?.resized, true)
})

test('min width adds shown columns and extra', () => {
  const resolved = resolveListColumns(columns, undefined)
  assert.equal(listColumnsMinWidth(resolved, 32), 32 + 240 + 160 + 120 + 80)
})

test('parse rejects junk and extra keys', () => {
  assert.deepEqual(parseListViewSettings(null), {})
  assert.deepEqual(parseListViewSettings({ order: 'x' }), {})
  assert.deepEqual(parseListViewSettings({ extra: 1 }), {})
  assert.deepEqual(parseListViewSettings({ widths: { tags: 'x' } }), {})
  assert.deepEqual(parseListViewSettings({ order: ['tags'] }), {
    order: ['tags'],
  })
})

test('one bad field costs only that field; widths are clamped', () => {
  assert.deepEqual(
    parseListViewSettings({
      order: ['tags'],
      visibility: 'junk',
      widths: { tags: 10, hours: 5000, people: 99.6, 'Bad id': 100 },
    }),
    {
      order: ['tags'],
      widths: { tags: 56, hours: 960, people: 100 },
    }
  )
})

test('a required column always shows but still moves', () => {
  const withRequired: ListColumn[] = [
    ...columns,
    { id: 'lead', label: 'Lead', width: 200, required: true },
  ]
  const resolved = resolveListColumns(withRequired, {
    order: ['lead', 'tags', 'hours', 'people', 'notes'],
    visibility: { lead: false },
  })
  assert.equal(resolved[1]?.id, 'lead')
  assert.equal(resolved[1]?.visible, true)
})

test('isDefaultListView spots settings that change nothing', () => {
  assert.equal(isDefaultListView(columns, {}), true)
  assert.equal(
    isDefaultListView(columns, {
      order: ['tags', 'hours', 'people', 'notes'],
      visibility: { tags: true },
      widths: { tags: 160 },
    }),
    true
  )
  assert.equal(isDefaultListView(columns, { widths: { tags: 161 } }), false)
  assert.equal(
    isDefaultListView(columns, { visibility: { notes: true } }),
    false
  )
})

test('hiding every column still shows the first one', () => {
  const columns = listColumnsFor([
    { id: 'name', label: 'Name', width: 120 },
    { id: 'notes', label: 'Notes', width: 300 },
    { id: 'when', label: 'When', width: 100, show: false },
  ])
  assert.deepEqual(ids(columns), ['name', 'notes'])
  const resolved = resolveListColumns(columns, {
    visibility: { name: false, notes: false },
  })
  assert.deepEqual(
    resolved.map(column => [column.id, column.visible]),
    [
      ['name', true],
      ['notes', false],
    ]
  )
})
