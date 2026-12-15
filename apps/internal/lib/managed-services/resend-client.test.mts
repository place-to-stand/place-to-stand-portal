// Run: npx tsx --test apps/internal/lib/managed-services/resend-client.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  ResendReadOnlyError,
  resendReadUrl,
  resendReader,
} from './resend-client.ts'
import { testResendKey } from './resend-test.ts'

const ID = '4ef9a417-02e9-4d39-ad75-9611e0fcc33c'
const FAKE_KEY = 're_test_not_a_real_key'

/** A fetch that records calls and answers with `answer(url)`. */
function spyFetch(
  answer: (url: string) => Response = () => Response.json({ data: [] })
) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetch = async (url: URL, init: RequestInit) => {
    calls.push({ url: url.toString(), init })
    return answer(url.toString())
  }
  return { calls, fetch }
}

for (const method of ['POST', 'PATCH', 'PUT', 'DELETE', 'HEAD', 'get']) {
  test(`${method} is refused before any fetch`, async () => {
    const spy = spyFetch()
    const r = resendReader(FAKE_KEY, { fetch: spy.fetch })
    for (const path of ['/emails', '/domains', `/domains/${ID}`]) {
      await assert.rejects(r.request(method, path), ResendReadOnlyError)
    }
    assert.equal(spy.calls.length, 0)
  })
}

const REFUSED = [
  '/api-keys',
  `/api-keys/${ID}`,
  '/emails/batch',
  `/emails/${ID}/cancel`,
  `/domains/${ID}/verify`,
  '/audiences',
  '/contacts',
  '/broadcasts',
  '/webhooks',
  'emails',
  '',
  '/',
  '//evil.example/emails',
  'https://evil.example/emails',
  'https://api.resend.com/emails',
  '/emails/../api-keys',
  '/emails/%2e%2e/api-keys',
  '/emails#x',
  '/emails/not-an-id',
  '/emails?foo=1',
  '/emails?limit=1000',
  `/emails?after=${ID}&before=${ID}`,
  `/domains/${ID}?limit=10`,
]

test('paths not on the allowlist are refused before any fetch', async () => {
  const spy = spyFetch()
  const r = resendReader(FAKE_KEY, { fetch: spy.fetch })
  for (const path of REFUSED) {
    await assert.rejects(
      r.get(path),
      ResendReadOnlyError,
      `expected ${JSON.stringify(path)} to be refused`
    )
    assert.throws(() => resendReadUrl('GET', path), ResendReadOnlyError)
  }
  assert.equal(spy.calls.length, 0)
})

test('allowed reads are GETs to api.resend.com with the key and no body', async () => {
  const spy = spyFetch()
  const r = resendReader(FAKE_KEY, { fetch: spy.fetch })
  for (const path of [
    '/emails?limit=1',
    `/emails/${ID}`,
    '/domains?limit=100',
    `/domains/${ID}`,
  ]) {
    assert.equal((await r.get(path)).ok, true)
  }
  assert.equal(spy.calls.length, 4)
  for (const c of spy.calls) {
    assert.ok(c.url.startsWith('https://api.resend.com/'))
    assert.equal(c.init.method, 'GET')
    assert.equal(c.init.body, undefined)
    assert.equal(c.init.redirect, 'error')
  }
})

const domains = (...names: string[]) =>
  Response.json({ data: names.map((name, i) => ({ id: `${i}`, name })) })

test('the setup test passes when the key reads and every domain is there', async () => {
  const spy = spyFetch(url =>
    url.includes('/domains')
      ? domains('mail.example.com')
      : Response.json({ data: [] })
  )
  const r = resendReader(FAKE_KEY, { fetch: spy.fetch })
  assert.equal(await testResendKey(r, ['Mail.Example.com']), null)
  assert.deepEqual(
    spy.calls.map(c => `${c.init.method} ${new URL(c.url).pathname}`),
    ['GET /domains', 'GET /emails']
  )
})

test('the setup test names a Sending access key, a rejected key and a missing domain', async () => {
  const restricted = resendReader(FAKE_KEY, {
    fetch: spyFetch(() =>
      Response.json({ name: 'restricted_api_key' }, { status: 401 })
    ).fetch,
  })
  assert.match(
    (await testResendKey(restricted, ['mail.example.com'])) ?? '',
    /Sending access.*Full access/
  )
  const rejected = resendReader(FAKE_KEY, {
    fetch: spyFetch(() =>
      Response.json({ name: 'validation_error' }, { status: 401 })
    ).fetch,
  })
  assert.equal(
    await testResendKey(rejected, ['mail.example.com']),
    'Resend: the key was rejected.'
  )
  const missing = resendReader(FAKE_KEY, {
    fetch: spyFetch(url =>
      url.includes('/domains')
        ? domains('other.example.com')
        : Response.json({ data: [] })
    ).fetch,
  })
  assert.equal(
    await testResendKey(missing, ['mail.example.com']),
    'Can’t read mail.example.com: not in this Resend account.'
  )
})

test('the setup test asks for a domain before it reads anything', async () => {
  const spy = spyFetch()
  assert.equal(
    await testResendKey(resendReader(FAKE_KEY, { fetch: spy.fetch }), []),
    'No project links anything for this service.'
  )
  assert.equal(spy.calls.length, 0)
})
