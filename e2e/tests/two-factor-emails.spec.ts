import { readFileSync } from 'node:fs'
import path from 'node:path'

import { expect, test } from '@playwright/test'

import { totpCode } from '../two-factor'

/**
 * Authenticator app changes send our own emails (Reference → Emails), and
 * Supabase's stock notices stay off. The database records each change
 * (triggers on auth.mfa_factors) and the every-minute job mails it; this
 * runs the job itself, with CRON_SECRET from apps/internal/.env.local.
 * Reads local Supabase's Mailpit. Writes: E2E_WRITES only, local only.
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

function cronSecret(): string {
  const file = path.join(__dirname, '../../apps/internal/.env.local')
  const match = readFileSync(file, 'utf8').match(/^CRON_SECRET=(.+)$/m)
  if (!match) throw new Error('Set CRON_SECRET in apps/internal/.env.local')
  return match[1].replace(/^"|"$/g, '')
}

/**
 * Runs the every-minute job until it has nothing left: each run sends one
 * notice per person, so a person's older notice can take a run first.
 */
async function runNoticeJob(baseURL: string | undefined) {
  for (let run = 0; run < 5; run++) {
    const response = await fetch(`${baseURL}/api/cron/security-notices`, {
      headers: { Authorization: `Bearer ${cronSecret()}` },
    })
    expect(response.ok).toBe(true)
    const { data } = (await response.json()) as { data: { sent: number } }
    if (data.sent === 0) return
  }
}

const ADDED = 'An authenticator app was added to your account'
const REMOVED = 'An authenticator app was removed from your account'

test('adding and removing an authenticator app each send our email', async ({
  page,
  baseURL,
}) => {
  await runNoticeJob(baseURL)
  const added = await countMail(admin, ADDED)
  const removed = await countMail(admin, REMOVED)

  // Global setup leaves the admin with no app (a local Supabase asks for
  // none): set one up, then a backup, from Account → Security.
  await page.goto('/my/home?account=security')
  for (const button of ['Set up', 'Add backup app']) {
    await page.getByRole('button', { name: button }).click()
    const dialog = page.getByRole('dialog', {
      name: 'Add an authenticator app',
    })
    const secret = (
      await dialog.locator('p.select-all').innerText({ timeout: 15_000 })
    ).replace(/\s+/g, '')
    await dialog.getByLabel('6-digit code').fill(totpCode(secret))
    await dialog.getByRole('button', { name: 'Turn on' }).click()
    await expect(dialog).toBeHidden()
  }
  await runNoticeJob(baseURL)
  await expect.poll(() => countMail(admin, ADDED)).toBe(added + 2)

  const backup = page.getByRole('button', {
    name: /^Remove Authenticator app \d/,
  })
  await backup.click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(backup).toBeHidden()
  await runNoticeJob(baseURL)
  await expect.poll(() => countMail(admin, REMOVED)).toBe(removed + 1)

  // Supabase's own notices are off (supabase/config.toml).
  expect(await countMail(admin, 'A new MFA factor has been enrolled')).toBe(0)
  expect(await countMail(admin, 'MFA factor has been unenrolled')).toBe(0)
})
