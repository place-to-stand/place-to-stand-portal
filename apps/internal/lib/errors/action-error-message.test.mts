// Run: npx tsx --test apps/internal/lib/errors/action-error-message.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { actionErrorMessage } from './action-error-message.ts'
import { createRequire } from 'node:module'

// The helper is loaded as CommonJS; require the classes the same way so
// instanceof sees one copy of them.
const { BadRequestError, NotFoundError } = createRequire(import.meta.url)(
  '@pts/server/http-errors'
) as typeof import('@pts/server/http-errors')

test('our own errors pass their message through', () => {
  assert.equal(
    actionErrorMessage(
      new NotFoundError('This finding no longer exists.'),
      'x'
    ),
    'This finding no longer exists.'
  )
  assert.equal(
    actionErrorMessage(new BadRequestError('Refresh and try again.'), 'x'),
    'Refresh and try again.'
  )
})

test('anything else gets the fallback, never its own text', () => {
  const dbError = new Error(
    'duplicate key value violates unique constraint "invoices_pkey"'
  )
  assert.equal(
    actionErrorMessage(dbError, 'Unable to void invoice.'),
    'Unable to void invoice.'
  )
  assert.equal(actionErrorMessage('boom', 'Unable to save.'), 'Unable to save.')
  assert.equal(
    actionErrorMessage(undefined, 'Unable to save.'),
    'Unable to save.'
  )
})
