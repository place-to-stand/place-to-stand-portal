import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  businessImagePaths,
  pickBusinessImage,
  type BusinessImages,
} from '@pts/db/business'
import {
  pngSizeForSvg,
  rasterSize,
  svgSize,
  withPngCache,
} from '@pts/db/business-images'
import {
  DEFAULT_EMAIL_BRAND,
  emailBrandFor,
  passwordChangedEmail,
} from '@pts/email'

const none: BusinessImages = {
  logo: null,
  'logo-dark': null,
  icon: null,
  'icon-dark': null,
}

test('each ground takes its own version, else the other one', () => {
  const both = { ...none, logo: 'image/png', 'logo-dark': 'image/svg+xml' }
  assert.equal(pickBusinessImage(both, 'logo', 'light'), 'logo')
  assert.equal(pickBusinessImage(both, 'logo', 'dark'), 'logo-dark')

  const lightOnly = { ...none, icon: 'image/png' }
  assert.equal(pickBusinessImage(lightOnly, 'icon', 'dark'), 'icon')

  const darkOnly = { ...none, 'icon-dark': 'image/png' }
  assert.equal(pickBusinessImage(darkOnly, 'icon', 'light'), 'icon-dark')

  assert.equal(pickBusinessImage(none, 'logo', 'light'), null)

  // Grounds that never change take only their own version.
  const exact = { fallback: false }
  assert.equal(pickBusinessImage(lightOnly, 'icon', 'dark', exact), null)
  assert.equal(pickBusinessImage(darkOnly, 'icon', 'light', exact), null)
  assert.equal(pickBusinessImage(both, 'logo', 'dark', exact), 'logo-dark')
})

test('image paths are versioned and resolved for both grounds', () => {
  const paths = businessImagePaths(
    { ...none, 'logo-dark': 'image/png' },
    '2026-12-02 10:00:00+00',
    'https://portal.example'
  )
  const dark =
    'https://portal.example/api/public/business/logo-dark?v=2026-12-02%2010%3A00%3A00%2B00'
  assert.deepEqual(paths.logo, { light: dark, dark, brand: dark })
  assert.equal(paths.icon, null)

  // With only a light-mode logo, always-dark grounds get none.
  const light = businessImagePaths({ ...none, logo: 'image/png' }, null)
  assert.deepEqual(light.logo, {
    light: '/api/public/business/logo',
    dark: '/api/public/business/logo',
    brand: null,
  })
})

test('reads PNG and JPEG sizes from the file header', () => {
  const png = new Uint8Array(24)
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const view = new DataView(png.buffer)
  view.setUint32(8, 13)
  view.setUint32(12, 0x49484452)
  view.setUint32(16, 640)
  view.setUint32(20, 160)
  assert.deepEqual(rasterSize(png, 'image/png'), { width: 640, height: 160 })

  // SOI, an APP0 segment, then SOF0 with height 90 and width 300.
  const jpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11,
    0x08, 0x00, 0x5a, 0x01, 0x2c, 0x03, 0x00, 0x00, 0x00, 0x00,
  ])
  assert.deepEqual(rasterSize(jpeg, 'image/jpeg'), { width: 300, height: 90 })

  assert.equal(rasterSize(new Uint8Array(8), 'image/png'), null)
  assert.equal(rasterSize(new Uint8Array([0, 1, 2, 3]), 'image/jpeg'), null)
})

test('the email masthead shows an uploaded logo in place of the name', () => {
  const brand = emailBrandFor({
    name: 'Northwind Studio',
    website: null,
    websiteLabel: null,
    logo: {
      url: 'https://portal.example/api/public/business/logo-dark?v=1',
      width: 400,
      height: 100,
    },
  })
  const { html } = passwordChangedEmail({
    destination: 'internal',
    replyTo: 'hello@northwind.example',
    brand,
  })
  assert.match(
    html,
    /<img src="https:\/\/portal\.example\/api\/public\/business\/logo-dark\?v=1" alt="Northwind Studio" width="112" height="28"/
  )

  const plain = passwordChangedEmail({
    destination: 'internal',
    replyTo: 'hello@northwind.example',
    brand: DEFAULT_EMAIL_BRAND,
  })
  assert.doesNotMatch(plain.html, /api\/public\/business/)
})

test('an SVG takes its size from the viewBox, else width and height', () => {
  const svg = (attrs: string) =>
    new TextEncoder().encode(
      `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" ${attrs}><rect/></svg>`
    )
  assert.deepEqual(svgSize(svg('viewBox="0 0 400 100"')), {
    width: 400,
    height: 100,
  })
  assert.deepEqual(svgSize(svg('width="120px" height="40"')), {
    width: 120,
    height: 40,
  })
  assert.deepEqual(svgSize(svg('width="100%" viewBox="0,0,30,10"')), {
    width: 30,
    height: 10,
  })
  assert.equal(svgSize(svg('width="100%"')), null)
  assert.equal(svgSize(new TextEncoder().encode('not an svg')), null)
})

test('an SVG is drawn 192px tall as a logo, centred in 512px as an icon', () => {
  const wide = new TextEncoder().encode('<svg viewBox="0 0 400 100"></svg>')
  assert.deepEqual(pngSizeForSvg(wide, 'logo'), {
    width: 768,
    height: 192,
    drawWidth: 768,
    drawHeight: 192,
  })
  assert.deepEqual(pngSizeForSvg(wide, 'icon'), {
    width: 512,
    height: 512,
    drawWidth: 512,
    drawHeight: 128,
  })
  // A very wide logo is capped at 1536px.
  const banner = new TextEncoder().encode('<svg viewBox="0 0 2000 100"></svg>')
  assert.deepEqual(pngSizeForSvg(banner, 'logo'), {
    width: 1536,
    height: 77,
    drawWidth: 1536,
    drawHeight: 77,
  })
})

test('each SVG is drawn once, and a failed drawing is tried again', async () => {
  let calls = 0
  let fail = true
  const render = withPngCache(async () => {
    calls += 1
    if (fail) throw new Error('boom')
    return new Uint8Array([calls])
  })
  const size = { width: 4, height: 2, drawWidth: 4, drawHeight: 2 }
  await assert.rejects(render('data:image/svg+xml;base64,AA==', size))
  fail = false
  // Let the failed drawing leave the cache.
  await new Promise(resolve => setTimeout(resolve, 0))
  const first = await render('data:image/svg+xml;base64,AA==', size)
  const again = await render('data:image/svg+xml;base64,AA==', size)
  assert.equal(first, again)
  assert.equal(calls, 2)
  await render('data:image/svg+xml;base64,AQ==', size)
  assert.equal(calls, 3)
})
