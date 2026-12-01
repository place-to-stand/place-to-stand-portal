import assert from 'node:assert/strict'
import { test } from 'node:test'

import { initialState, reducer } from './state'

const open = () => reducer(initialState, { kind: 'open' })

test('opening starts a capture and attaches the screenshot for bugs', () => {
  const state = open()
  assert.equal(state.view, 'form')
  assert.deepEqual(state.shot, { status: 'capturing', token: 1 })
  assert.equal(state.includeShot, true)
})

test('requests and questions start without the screenshot until switched on', () => {
  let state = reducer(open(), { kind: 'edit', patch: { type: 'request' } })
  assert.equal(state.includeShot, false)
  state = reducer(state, { kind: 'edit', patch: { includeShot: true } })
  state = reducer(state, { kind: 'edit', patch: { type: 'question' } })
  assert.equal(state.includeShot, true, 'a switch the visitor set stays')
})

test('a capture from an earlier open is ignored', () => {
  const first = open()
  const closed = reducer(first, { kind: 'close' })
  const second = reducer(closed, { kind: 'open' })
  const stale = reducer(second, { kind: 'captured', token: 1, shot: null })
  assert.equal(stale.shot.status, 'capturing')
  const fresh = reducer(second, { kind: 'captured', token: 2, shot: null })
  assert.equal(fresh.shot.status, 'failed')
})

test('an unsent message comes back; a sent one does not', () => {
  let state = reducer(open(), { kind: 'edit', patch: { message: 'Hi' } })
  state = reducer(reducer(state, { kind: 'close' }), { kind: 'open' })
  assert.equal(state.message, 'Hi')
  state = reducer(state, { kind: 'sent', id: 'x' })
  state = reducer(reducer(state, { kind: 'close' }), { kind: 'open' })
  assert.equal(state.message, '')
})
