import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from '@playwright/test'

import { expectHealthy } from './helpers'

/**
 * Settings → Business takes a light-mode and a dark-mode logo and icon. Each
 * version shows on its own ground: the app follows the theme, sign-in and
 * email use the dark one, the invoice PDF the light one, and the icon is the
 * browser tab icon. Puts the page back to no images afterwards.
 */
test.skip(!process.env.E2E_WRITES, 'set E2E_WRITES=1 on a throwaway database')
test.describe.configure({ mode: 'serial' })

const portal = process.env.E2E_PORTAL_URL ?? 'http://localhost:3011'

/**
 * A PNG of random pixels just under the 256 KB limit, so four of them in one
 * save test the action's body size limit.
 */
async function bigPng(browser: Browser, side: number) {
  const page = await browser.newPage()
  const base64 = await page.evaluate(size => {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')!
    const pixels = context.createImageData(size, size)
    for (let i = 0; i < pixels.data.length; i++) {
      pixels.data[i] = i % 4 === 3 ? 255 : Math.floor(Math.random() * 256)
    }
    context.putImageData(pixels, 0, 0)
    return canvas.toDataURL('image/png').split(',')[1]
  }, side)
  await page.close()
  const buffer = Buffer.from(base64, 'base64')
  expect(buffer.length).toBeGreaterThan(200 * 1024)
  expect(buffer.length).toBeLessThan(256 * 1024)
  return { name: 'big.png', mimeType: 'image/png', buffer }
}

/** File inputs in slot order: logo, logo dark, icon, icon dark. */
const slot = (page: Page, index: number) =>
  page.locator('input[type="file"]').nth(index)

/**
 * Whether the sample invoice PDF embeds an image. Polled: each server bundle
 * keeps the business for up to a minute after a save (identity.ts).
 */
const pdfHasImage = (request: APIRequestContext) => async () =>
  /\/Subtype\s*\/Image/.test(
    Buffer.from(
      await (
        await request.get('/api/templates/pdf/invoice?variant=paid')
      ).body()
    ).toString('latin1')
  )

async function save(page: Page) {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate(value => localStorage.setItem('theme', value), theme)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(
    theme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/
  )
}

const sidebarLogo = (page: Page, kind: string) =>
  page.locator(
    `[data-sidebar="header"] img[src*="/api/public/business/${kind}?"]`
  )

let iconBytes: Buffer

test('uploads light and dark logos and icons', async ({ page, browser }) => {
  // Four near-limit files in one save (about 1.3 MB as base64).
  const light = await bigPng(browser, 270)
  const dark = await bigPng(browser, 270)
  const icon = await bigPng(browser, 270)
  const iconDark = await bigPng(browser, 270)
  iconBytes = icon.buffer

  await page.goto('/settings/business')
  // The file inputs only react once the form has hydrated.
  await page.waitForLoadState('networkidle')
  await expectHealthy(page)
  for (const label of [
    'Logo, light mode',
    'Logo, dark mode',
    'Icon, light mode',
    'Icon, dark mode',
  ]) {
    await expect(page.locator('label').filter({ hasText: label })).toBeVisible()
  }
  await slot(page, 0).setInputFiles(light)
  await slot(page, 1).setInputFiles(dark)
  await slot(page, 2).setInputFiles(icon)
  await slot(page, 3).setInputFiles(iconDark)
  await save(page)

  await page.reload()
  // Each slot shows its own image.
  await expect(page.getByAltText('Logo, light mode preview')).toHaveAttribute(
    'src',
    /\/api\/public\/business\/logo\?v=/
  )
  await expect(page.getByAltText('Logo, dark mode preview')).toHaveAttribute(
    'src',
    /\/api\/public\/business\/logo-dark\?v=/
  )
  await expect(page.getByAltText('Icon, light mode preview')).toBeVisible()
  await expect(page.getByAltText('Icon, dark mode preview')).toHaveAttribute(
    'src',
    /\/api\/public\/business\/icon-dark\?v=/
  )
})

test('the sidebar logo follows the theme', async ({ page }) => {
  await page.goto('/my/home')
  await setTheme(page, 'light')
  await expect(sidebarLogo(page, 'logo')).toBeVisible()
  await expect(sidebarLogo(page, 'logo-dark')).toBeHidden()

  // The collapsed-sidebar icon stays hidden in both themes: only the logo.
  await expect(sidebarLogo(page, 'icon')).toBeHidden()
  await expect(sidebarLogo(page, 'icon-dark')).toBeHidden()

  await setTheme(page, 'dark')
  await expect(sidebarLogo(page, 'logo-dark')).toBeVisible()
  await expect(sidebarLogo(page, 'logo')).toBeHidden()
  await expect(sidebarLogo(page, 'icon')).toBeHidden()
  await expect(sidebarLogo(page, 'icon-dark')).toBeHidden()
  await setTheme(page, 'light')
})

test('each image is served; an unknown one is not', async ({ request }) => {
  for (const kind of ['logo', 'logo-dark', 'icon', 'icon-dark']) {
    const response = await request.get(`/api/public/business/${kind}`)
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toBe('image/png')
  }
  expect((await request.get('/api/public/business/other')).status()).toBe(404)
})

test('the tab and home-screen icons are the uploaded icon', async ({
  request,
}) => {
  for (const path of ['/icon', '/apple-icon', `${portal}/icon`]) {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    expect(response.headers()['x-favicon-source']).toBe('uploaded')
    // A dev server draws a DEV band over it, so only a production build
    // serves the uploaded bytes as they are.
    if (response.headers()['x-favicon-band'] !== 'dev') {
      expect(Buffer.from(await response.body()).equals(iconBytes)).toBe(true)
    }
  }
})

test('sign-in shows the dark-mode logo in both portals', async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: undefined })
  const page = await context.newPage()
  for (const url of ['/sign-in', `${portal}/sign-in`]) {
    // Polled: each server keeps the business for up to a minute after a save.
    const logo = page.locator('img[src*="/api/public/business/logo-dark?"]')
    await expect
      .poll(
        async () => {
          await page.goto(url)
          return logo.count()
        },
        { timeout: 75_000, intervals: [2_000] }
      )
      .toBe(1)
    await expectHealthy(page)
    await expect(logo).toBeVisible()
    await expect(
      page.locator('img[src*="/api/public/business/logo?"]')
    ).toHaveCount(0)
  }
  await context.close()
})

test('the client portal header shows the uploaded logo', async ({ page }) => {
  await page.goto(`${portal}/`)
  await expectHealthy(page)
  await expect(
    page
      .locator(
        'header img[src^="http://localhost:3003/api/public/business/logo?"]'
      )
      .first()
  ).toBeVisible()
})

test('emails carry the dark-mode logo and the PDF embeds the light one', async ({
  page,
  request,
}) => {
  await page.goto('/reference/templates/emails')
  await expectHealthy(page)
  const html = await page.content()
  expect(html).toContain('/api/public/business/logo-dark?v=')

  await expect
    .poll(pdfHasImage(request), { timeout: 75_000, intervals: [2_000] })
    .toBe(true)
})

test.setTimeout(120_000)

test('without a dark-mode logo, sign-in shows the name, not the light one', async ({
  page,
  browser,
}) => {
  await page.goto('/settings/business')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Edit logo, dark mode' }).click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await save(page)

  // In the app, dark mode falls back to the light-mode logo.
  await page.goto('/my/home')
  await setTheme(page, 'dark')
  await expect(sidebarLogo(page, 'logo')).toBeVisible()
  await setTheme(page, 'light')

  // Sign-in is always dark: a light-mode logo could vanish there.
  const context = await browser.newContext({ storageState: undefined })
  const signIn = await context.newPage()
  await expect
    .poll(
      async () => {
        await signIn.goto('/sign-in')
        return signIn.locator('img[src*="/api/public/business/logo"]').count()
      },
      { timeout: 75_000, intervals: [2_000] }
    )
    .toBe(0)
  await context.close()
})

test('an SVG is kept as uploaded, and drawn to PNG for emails and PDFs', async ({
  page,
  request,
}) => {
  // viewBox only, no width or height: the size comes from the viewBox.
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100"><rect width="400" height="100" fill="#e0603a"/></svg>'
  )
  await page.goto('/settings/business')
  await page.waitForLoadState('networkidle')
  await expect(
    page
      .getByText('Wide. SVG preferred, or PNG, JPEG or WebP. Up to 256 KB.')
      .first()
  ).toBeVisible()
  for (const index of [0, 1]) {
    await slot(page, index).setInputFiles({
      name: 'logo.svg',
      mimeType: 'image/svg+xml',
      buffer: svg,
    })
  }
  await save(page)

  // The app gets the SVG itself.
  const original = await request.get('/api/public/business/logo')
  expect(original.headers()['content-type']).toBe('image/svg+xml')
  expect((await original.body()).equals(svg)).toBe(true)

  // Mail clients get a PNG, 192px tall in the logo's own shape.
  const response = await request.get('/api/public/business/logo-dark/png')
  expect(response.headers()['content-type']).toBe('image/png')
  const png = await response.body()
  expect(png.readUInt32BE(16)).toBe(768)
  expect(png.readUInt32BE(20)).toBe(192)

  // Emails link to that PNG; the invoice PDF embeds the drawn logo.
  await expect
    .poll(
      async () => {
        await page.goto('/reference/templates/emails')
        return (await page.content()).includes(
          '/api/public/business/logo-dark/png?v='
        )
      },
      { timeout: 75_000, intervals: [2_000] }
    )
    .toBe(true)
  await expect
    .poll(pdfHasImage(request), { timeout: 75_000, intervals: [2_000] })
    .toBe(true)
})

test('removing every image puts the name back', async ({ page, request }) => {
  await page.goto('/settings/business')
  await page.waitForLoadState('networkidle')
  for (const label of [
    'logo, light mode',
    'logo, dark mode',
    'icon, light mode',
    'icon, dark mode',
  ]) {
    await page.getByRole('button', { name: `Edit ${label}` }).click()
    await page.getByRole('menuitem', { name: 'Remove' }).click()
  }
  await save(page)
  await page.goto('/my/home')
  await expect(page.locator('[data-sidebar="header"] img')).toHaveCount(0)
  for (const kind of ['logo', 'logo-dark', 'icon', 'icon-dark']) {
    const response = await request.get(`/api/public/business/${kind}`)
    expect(response.status()).toBe(404)
  }

  await expect
    .poll(pdfHasImage(request), { timeout: 75_000, intervals: [2_000] })
    .toBe(false)
})
