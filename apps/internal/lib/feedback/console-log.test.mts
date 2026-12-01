import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parseConsoleLog, summarizeConsoleLog } from './console-log'

test('keeps entries and takes secrets out again', () => {
  const entries = parseConsoleLog(
    JSON.stringify([
      {
        level: 'error',
        message: 'Failed for ada@example.com with token=abc123secret',
        stack: 'Error: x\n    at f (app.js:1:2)',
        at: '2026-11-30T20:00:00.000Z',
        count: 3,
      },
      { level: 'request', message: '500 https://example.com/api/x', count: 1 },
    ])
  )
  assert.ok(entries)
  assert.equal(entries.length, 2)
  assert.equal(entries[0]?.message, 'Failed for [email] with token=[removed]')
  assert.equal(entries[0]?.count, 3)
  assert.equal(entries[1]?.stack, null)
  assert.equal(entries[1]?.at, null)
  assert.equal(summarizeConsoleLog(entries), '3 errors, 1 failed request')
})

test('drops anything that is not a log, without refusing the report', () => {
  assert.equal(parseConsoleLog(null), null)
  assert.equal(parseConsoleLog('not json'), null)
  assert.equal(parseConsoleLog('{"level":"error"}'), null)
  assert.equal(parseConsoleLog('[{"level":"debug","message":"x"}]'), null)
  assert.equal(parseConsoleLog('x'.repeat(140 * 1024)), null)
})

test('keeps only the last 50 lines and clips long ones', () => {
  const many = Array.from({ length: 80 }, (_, index) => ({
    level: 'warn',
    message: `${index} ${'w'.repeat(2000)}`,
    count: 1,
  }))
  const entries = parseConsoleLog(JSON.stringify(many).slice(0, 64 * 1024))
  // Too long as a whole: dropped. A shorter set is kept and clipped.
  assert.equal(entries, null)
  const fewer = parseConsoleLog(
    JSON.stringify(
      Array.from({ length: 60 }, (_, index) => ({
        level: 'warn',
        message: `line ${index}`,
      }))
    )
  )
  assert.equal(fewer?.length, 50)
  assert.equal(fewer?.[0]?.message, 'line 10')
  const long = parseConsoleLog(
    JSON.stringify([{ level: 'error', message: 'e'.repeat(5000) }])
  )
  assert.equal(long?.[0]?.message.length, 1000)
})
