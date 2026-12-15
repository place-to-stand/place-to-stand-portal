// Run: npx tsx --test apps/internal/lib/dnd/board-scroll-anchor.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parseScrollAnchor } from './board-scroll-anchor.ts'

test('an old save is a bare offset', () => {
  assert.deepEqual(parseScrollAnchor('480'), { top: 480 })
  assert.deepEqual(parseScrollAnchor('12.5'), { top: 12.5 })
})

test('a new save names the first card on screen', () => {
  assert.deepEqual(
    parseScrollAnchor(JSON.stringify({ top: 9000, card: 'a', offset: 40 })),
    { top: 9000, card: 'a', offset: 40 }
  )
})

test('a card without its offset is only an offset', () => {
  assert.deepEqual(
    parseScrollAnchor(JSON.stringify({ top: 9000, card: 'a' })),
    {
      top: 9000,
    }
  )
})

test('nothing, junk and bad numbers restore nothing', () => {
  assert.equal(parseScrollAnchor(null), null)
  assert.equal(parseScrollAnchor(''), null)
  assert.equal(parseScrollAnchor('{oops'), null)
  assert.equal(parseScrollAnchor(JSON.stringify({ top: 'x' })), null)
  assert.equal(parseScrollAnchor('NaN'), null)
})
