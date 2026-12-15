// Run: npx tsx --test apps/internal/lib/managed-services/services.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  MS_SERVICE_VALUES,
  MS_SERVICES,
  MS_TOKEN_LIFETIME_DAYS,
} from './services.ts'

test('every service asks for a token that expires with the replace-by date', () => {
  for (const service of MS_SERVICE_VALUES) {
    const expiration = MS_SERVICES[service].settings.find(
      setting => setting.label === 'Expiration'
    )
    assert.equal(
      expiration?.value,
      `${MS_TOKEN_LIFETIME_DAYS} days`,
      `${service} has no ${MS_TOKEN_LIFETIME_DAYS}-day Expiration setting`
    )
  }
})
