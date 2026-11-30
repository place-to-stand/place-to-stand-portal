import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Mark } from './annotate'
import {
  handleAt,
  markAt,
  markBounds,
  moveMark,
  resizeMark,
  type Measure,
} from './marks'

const measure: Measure = mark => ({ x: mark.x, y: mark.y, w: 50, h: 20 })
const box: Mark = { kind: 'box', x: 100, y: 100, w: 100, h: 50 }
const arrow: Mark = { kind: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0 }

test('a box is grabbed by its outline, not its middle', () => {
  assert.equal(markAt([box], { x: 101, y: 120 }, 6, measure), 0)
  assert.equal(markAt([box], { x: 150, y: 125 }, 6, measure), -1)
  assert.equal(markAt([box], { x: 300, y: 300 }, 6, measure), -1)
})

test('the topmost mark wins, and arrows and text are hit along their length', () => {
  const text: Mark = { kind: 'text', x: 40, y: -5, text: 'hi' }
  assert.equal(markAt([arrow, text], { x: 50, y: 2 }, 6, measure), 1)
  assert.equal(markAt([arrow], { x: 50, y: 5 }, 6, measure), 0)
  assert.equal(markAt([arrow], { x: 50, y: 20 }, 6, measure), -1)
})

test('moving shifts every point of a mark', () => {
  const pen: Mark = {
    kind: 'pen',
    points: [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ],
  }
  assert.deepEqual(moveMark(pen, 5, -5), {
    kind: 'pen',
    points: [
      { x: 5, y: -5 },
      { x: 15, y: 5 },
    ],
  })
  assert.deepEqual(markBounds(moveMark(box, 10, 10), measure), {
    x: 110,
    y: 110,
    w: 100,
    h: 50,
  })
})

test('resizing a box keeps the opposite corner where it was', () => {
  assert.equal(handleAt(box, { x: 102, y: 98 }, 6), 'nw')
  const resized = resizeMark(box, 'nw', { x: 50, y: 60 })
  assert.deepEqual(markBounds(resized, measure), {
    x: 50,
    y: 60,
    w: 150,
    h: 90,
  })
  // Dragged past the far corner, it turns inside out and stays tidy.
  const flipped = resizeMark(box, 'se', { x: 80, y: 90 })
  assert.deepEqual(markBounds(flipped, measure), { x: 80, y: 90, w: 20, h: 10 })
})

test('an arrow is resized by either end', () => {
  assert.equal(handleAt(arrow, { x: 99, y: 1 }, 6), 'end')
  assert.deepEqual(resizeMark(arrow, 'start', { x: 5, y: 40 }), {
    kind: 'arrow',
    x1: 5,
    y1: 40,
    x2: 100,
    y2: 0,
  })
})
