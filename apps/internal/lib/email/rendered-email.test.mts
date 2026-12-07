// Run: npx tsx --test apps/internal/lib/email/rendered-email.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isRenderedEmail, twoFactorChangedEmail } from '@pts/email'

const made = () =>
  twoFactorChangedEmail({
    change: 'added',
    destination: 'https://portal.example.com',
    replyTo: 'hello@example.com',
  })

test('a template’s email is accepted as made', () => {
  assert.equal(isRenderedEmail(made()), true)
})

test('a copy with a swapped body is refused', () => {
  const copy = { ...made(), html: '<p>anything</p>' }
  assert.equal(isRenderedEmail(copy), false)
})

test('a made email cannot be changed in place', () => {
  const email = made() as { html: string }
  assert.throws(() => {
    email.html = '<p>anything</p>'
  })
})

test('a plain object is refused', () => {
  assert.equal(isRenderedEmail({ subject: 's', text: 't', html: 'h' }), false)
})
