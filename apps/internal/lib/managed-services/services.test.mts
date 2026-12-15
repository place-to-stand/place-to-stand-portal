// Run: npx tsx --test apps/internal/lib/managed-services/services.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  MS_SERVICE_VALUES,
  MS_SERVICES,
  MS_TOKEN_LIFETIME_DAYS,
} from './services.ts'

/** Services whose keys can't be set to expire: the row says when to replace it instead. */
const NO_EXPIRY = new Set(['RESEND'])

test('every service asks for a token that expires with the replace-by date', () => {
  for (const service of MS_SERVICE_VALUES) {
    const expiration = MS_SERVICES[service].settings.find(
      setting => setting.label === 'Expiration'
    )
    if (NO_EXPIRY.has(service)) {
      assert.match(
        expiration?.value ?? '',
        new RegExp(`replace it every ${MS_TOKEN_LIFETIME_DAYS} days`),
        `${service} doesn't say to replace its key every ${MS_TOKEN_LIFETIME_DAYS} days`
      )
      continue
    }
    assert.equal(
      expiration?.value,
      `${MS_TOKEN_LIFETIME_DAYS} days`,
      `${service} has no ${MS_TOKEN_LIFETIME_DAYS}-day Expiration setting`
    )
  }
})

test('Resend asks for Full access and says it is only read with', () => {
  const permission = MS_SERVICES.RESEND.settings.find(
    setting => setting.label === 'Permission'
  )
  assert.deepEqual(permission?.chips, ['Full access'])
  assert.match(permission?.value ?? '', /only ever read/)
})
