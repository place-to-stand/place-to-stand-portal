// Run: npx tsx --test apps/internal/lib/managed-services/title-case.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { toTitleCase } from './title-case.ts'

test('capitalises each word and keeps acronyms', () => {
  assert.equal(
    toTitleCase('Overly permissive RLS policy'),
    'Overly Permissive RLS Policy'
  )
})

test('keeps minor words lower case in the middle', () => {
  assert.equal(
    toTitleCase('8 moderate advisories in production dependencies'),
    '8 Moderate Advisories in Production Dependencies'
  )
  assert.equal(
    toTitleCase('missing auth check on the admin route'),
    'Missing Auth Check on the Admin Route'
  )
})

test('capitalises minor words when first or last', () => {
  assert.equal(toTitleCase('the token to rely on'), 'The Token to Rely On')
})

test('leaves words with capitals, digits or symbols as written', () => {
  assert.equal(
    toTitleCase('outdated package.json pins for OAuth in #244'),
    'Outdated package.json Pins for OAuth in #244'
  )
  assert.equal(toTitleCase('no CSRF token'), 'No CSRF Token')
})

test('keeps spacing and handles empty input', () => {
  assert.equal(toTitleCase('  two  words '), '  Two  Words ')
  assert.equal(toTitleCase(''), '')
})
