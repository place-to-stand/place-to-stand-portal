import { expect, test } from '@playwright/test'

import { totpCode } from '../two-factor'

/**
 * Authenticator app changes send our own emails (Reference → Emails), and
 * Supabase's stock notices stay off. Reads local Supabase's Mailpit.
 * Writes: E2E_WRITES only, local only.
 */

test.skip(!process.env.E2E_WRITES, 'set E2E_WRITES=1 on a throwaway database')

const MAILPIT = 'http://127.0.0.1:54324'
const admin = process.env.E2E_ADMIN_EMAIL ?? 'ada@example.com'

async function countMail(to: string, subject: string): Promise<number> {
  const query = encodeURIComponent(`to:${to} subject:"${subject}"`)
  const response = await fetch(`${MAILPIT}/api/v1/search?query=${query}`)
  if (!response.ok) throw new Error(`Mailpit: ${response.status}`)
  const body = (await response.json()) as { messages_count: number }
  return body.messages_count
}

const ADDED = 'An authenticator app was added to your account'
const REMOVED = 'An authenticator app was removed from your account'

test('adding and removing an authenticator app each send our email', async ({
  page,
}) => {
  // Global setup set the first app up on the two-factor step.
  await expect.poll(() => countMail(admin, ADDED)).toBeGreaterThan(0)
  const added = await countMail(admin, ADDED)
  const removed = await countMail(admin, REMOVED)

  await page.goto('/my/home?account=security')
  await page.getByRole('button', { name: 'Add backup app' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add an authenticator app' })
  const secret = (
    await dialog.locator('p.select-all').innerText({ timeout: 15_000 })
  ).replace(/\s+/g, '')
  await dialog.getByLabel('6-digit code').fill(totpCode(secret))
  await dialog.getByRole('button', { name: 'Turn on' }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => countMail(admin, ADDED)).toBe(added + 1)

  const backup = page.getByRole('button', {
    name: /^Remove Authenticator app \d/,
  })
  await backup.click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(backup).toBeHidden()
  await expect.poll(() => countMail(admin, REMOVED)).toBe(removed + 1)

  // Supabase's own notices are off (supabase/config.toml).
  expect(await countMail(admin, 'A new MFA factor has been enrolled')).toBe(0)
  expect(await countMail(admin, 'MFA factor has been unenrolled')).toBe(0)
})
