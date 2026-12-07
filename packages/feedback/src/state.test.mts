import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Shot } from './compose'
import { initialState, MAX_SHOTS, reducer, type WidgetState } from './state'

const open = () => reducer(initialState, { kind: 'open' })
const shot = (): Shot => ({ canvas: {} as HTMLCanvasElement, unit: 1 })
const captured = (state: WidgetState) =>
  reducer(state, {
    kind: 'captured',
    token: state.capture!.token,
    shot: shot(),
  })

test('opening takes the first screenshot by itself', () => {
  const state = open()
  assert.equal(state.view, 'form')
  assert.deepEqual(state.capture, { token: 1, auto: true })
  const next = captured(state)
  assert.equal(next.shots.length, 1)
  assert.equal(next.shots[0]?.auto, true)
  assert.equal(next.capture, null)
})

test('a capture from an earlier open is ignored', () => {
  const first = open()
  const second = reducer(reducer(first, { kind: 'close' }), { kind: 'open' })
  const stale = reducer(second, { kind: 'captured', token: 1, shot: null })
  assert.equal(stale, second)
  const fresh = reducer(second, { kind: 'captured', token: 2, shot: null })
  assert.equal(fresh.captureFailed, true)
  assert.equal(fresh.shots.length, 0)
})

test('opening again retakes the automatic screenshot but keeps the rest', () => {
  let state = captured(open())
  state = reducer(state, { kind: 'tuck' })
  state = captured(reducer(state, { kind: 'take' }))
  assert.equal(
    state.view,
    'form',
    'a screenshot from the bar brings the panel back'
  )
  assert.equal(state.shots.length, 2)
  state = reducer(reducer(state, { kind: 'close' }), { kind: 'open' })
  assert.equal(state.shots.length, 1, 'the old automatic one went')
  assert.equal(state.shots[0]?.auto, false)
  assert.equal(state.capture, null, 'nothing retaken when shots were kept')
})

test('marking up the automatic screenshot keeps it', () => {
  let state = captured(open())
  const key = state.shots[0]!.key
  state = reducer(state, { kind: 'markup', key })
  assert.equal(state.view, 'editing')
  state = reducer(state, {
    kind: 'markupDone',
    marks: [{ kind: 'box', x: 0, y: 0, w: 9, h: 9 }],
  })
  assert.equal(state.shots[0]?.auto, false)
  state = reducer(reducer(state, { kind: 'close' }), { kind: 'open' })
  assert.equal(state.shots.length, 1)
})

test('no more than the most images a report can carry', () => {
  let state = captured(open())
  state = reducer(state, {
    kind: 'addShots',
    shots: Array.from({ length: 10 }, shot),
    source: 'upload',
  })
  assert.equal(state.shots.length, MAX_SHOTS)
  assert.equal(reducer(state, { kind: 'take' }), state)
  const keys = new Set(state.shots.map(item => item.key))
  assert.equal(keys.size, MAX_SHOTS, 'every picture has its own key')
})

test('removing a picture leaves the others', () => {
  let state = reducer(captured(open()), {
    kind: 'addShots',
    shots: [shot(), shot()],
    source: 'upload',
  })
  const [first, second] = state.shots
  state = reducer(state, { kind: 'removeShot', key: second!.key })
  assert.deepEqual(
    state.shots.map(item => item.key),
    [first!.key, state.shots[1]!.key]
  )
  assert.equal(state.shots.length, 2)
})

test('cancel throws the draft away; close keeps it', () => {
  let state = reducer(captured(open()), {
    kind: 'edit',
    patch: { message: 'Hi', email: 'a@example.com' },
  })
  state = reducer(state, {
    kind: 'addShots',
    shots: [shot()],
    source: 'upload',
  })
  const closed = reducer(reducer(state, { kind: 'close' }), { kind: 'open' })
  assert.equal(closed.message, 'Hi')
  assert.equal(closed.shots.length, 1)
  const discarded = reducer(reducer(state, { kind: 'discard' }), {
    kind: 'open',
  })
  assert.equal(discarded.message, '')
  assert.equal(discarded.shots.length, 0)
  assert.equal(discarded.email, 'a@example.com', 'the email is remembered')
})

test('a saved draft comes back only into an untouched widget', () => {
  const draft = {
    type: 'request' as const,
    message: 'Saved',
    startedAt: 500,
    email: '',
    includeConsole: true,
    shots: [
      {
        key: 7,
        source: 'upload' as const,
        auto: false,
        shot: shot(),
        marks: [],
      },
    ],
    tucked: true,
  }
  const restored = reducer(initialState, { kind: 'restore', draft })
  assert.equal(restored.view, 'tucked', 'the bar comes back after a reload')
  assert.equal(restored.message, 'Saved')
  assert.equal(restored.nextKey, 8)
  const busy = reducer(open(), { kind: 'edit', patch: { message: 'Typing' } })
  assert.equal(reducer(busy, { kind: 'restore', draft }), busy)
})

test('a report that lands after the panel closed stays out of sight', () => {
  let state = reducer(open(), { kind: 'edit', patch: { message: 'Hi' } })
  const token = state.token
  state = reducer(reducer(state, { kind: 'sending' }), { kind: 'close' })
  state = reducer(state, { kind: 'sent', token, id: 'x' })
  assert.equal(state.view, 'closed')
  // It did arrive, so the next open starts empty.
  assert.equal(reducer(state, { kind: 'open' }).message, '')
})

test('a report from an earlier open leaves the new one alone', () => {
  let state = reducer(open(), { kind: 'edit', patch: { message: 'First' } })
  const token = state.token
  state = reducer(reducer(state, { kind: 'sending' }), { kind: 'close' })
  state = reducer(state, { kind: 'open' })
  state = reducer(state, { kind: 'edit', patch: { message: 'Second' } })
  const after = reducer(state, { kind: 'sent', token, id: 'x' })
  assert.equal(after, state)
  assert.equal(
    reducer(state, { kind: 'sendFailed', token, error: 'no' }),
    state
  )
})

test('a report keeps when it began across closes, and a fresh one starts again', () => {
  let state = reducer(initialState, { kind: 'open', at: 1000 })
  assert.equal(state.startedAt, 1000)
  state = { ...state, message: 'Cart total wrong' }
  state = reducer(reducer(state, { kind: 'close' }), { kind: 'open', at: 9000 })
  assert.equal(state.startedAt, 1000)
  state = reducer(state, { kind: 'discard' })
  state = reducer(state, { kind: 'open', at: 12000 })
  assert.equal(state.startedAt, 12000)
})
