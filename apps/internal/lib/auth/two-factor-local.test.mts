// Run: npx tsx --test apps/internal/lib/auth/two-factor-local.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  isLocalSupabaseUrl,
  twoFactorStep,
  type SignInStep,
} from '@pts/db/two-factor'

const LOCAL_URLS = [
  'http://127.0.0.1:54321',
  'http://localhost:54321',
  'http://127.0.0.1:54421/',
  'http://LOCALHOST:54321',
  'https://localhost',
]

// Anything that isn't Supabase on this machine: hosted projects, custom
// domains, look-alikes that only contain a local name, other private
// addresses, and values that aren't a usable URL at all.
const NOT_LOCAL_URLS = [
  'https://abcdefghijklmnop.supabase.co',
  'https://auth.placetostandagency.com',
  'https://localhost.example.com',
  'https://127.0.0.1.nip.io',
  'https://example.com/localhost',
  'https://localhost@example.com',
  'https://example.com?host=127.0.0.1',
  'http://localhost.',
  'http://127.0.0.2:54321',
  'http://0.0.0.0:54321',
  'http://[::1]:54321',
  'http://10.0.0.5:54321',
  'http://192.168.1.20:54321',
  'http://host.docker.internal:54321',
  'ftp://localhost',
  'localhost:54321',
  '127.0.0.1',
  'not a url',
  '',
]

const SESSIONS: Array<{
  role: string
  hasTwoFactor: boolean
  aal: unknown
  hosted: SignInStep | null
}> = [
  { role: 'ADMIN', hasTwoFactor: false, aal: 'aal1', hosted: 'setup' },
  { role: 'SALES', hasTwoFactor: false, aal: 'aal1', hosted: 'setup' },
  { role: 'ADMIN', hasTwoFactor: true, aal: 'aal1', hosted: 'code' },
  { role: 'SALES', hasTwoFactor: true, aal: undefined, hosted: 'code' },
  { role: 'CLIENT', hasTwoFactor: true, aal: 'aal1', hosted: 'code' },
  { role: 'CLIENT', hasTwoFactor: false, aal: 'aal1', hosted: null },
  { role: 'ADMIN', hasTwoFactor: true, aal: 'aal2', hosted: null },
]

test('only localhost and 127.0.0.1 count as a local Supabase', () => {
  for (const url of LOCAL_URLS) {
    assert.equal(isLocalSupabaseUrl(url), true, url)
  }
  for (const url of NOT_LOCAL_URLS) {
    assert.equal(isLocalSupabaseUrl(url), false, url)
  }
  assert.equal(isLocalSupabaseUrl(null), false)
  assert.equal(isLocalSupabaseUrl(undefined), false)
})

test('a local Supabase owes no two-factor step', () => {
  for (const url of LOCAL_URLS) {
    for (const { role, hasTwoFactor, aal } of SESSIONS) {
      assert.equal(
        twoFactorStep({ role, hasTwoFactor, aal, supabaseUrl: url }),
        null,
        `${url} ${role} ${hasTwoFactor} ${String(aal)}`
      )
    }
  }
})

test('any other Supabase URL still requires two-factor', () => {
  for (const url of NOT_LOCAL_URLS) {
    for (const { role, hasTwoFactor, aal, hosted } of SESSIONS) {
      assert.equal(
        twoFactorStep({ role, hasTwoFactor, aal, supabaseUrl: url }),
        hosted,
        `${url} ${role} ${hasTwoFactor} ${String(aal)}`
      )
    }
  }
})
