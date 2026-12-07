import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { expect, type Page } from '@playwright/test'

/**
 * Two-factor sign-in for the browser tests: staff must set up an
 * authenticator app at their first sign-in, then enter its code at every
 * sign-in after. These helpers act as the app.
 */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function base32Bytes(secret: string) {
  let bits = ''
  for (const char of secret.replace(/[=\s]+/g, '').toUpperCase()) {
    const value = BASE32.indexOf(char)
    if (value < 0) throw new Error(`Not a base32 secret: ${char}`)
    bits += value.toString(2).padStart(5, '0')
  }
  const bytes: number[] = []
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2))
  }
  return Buffer.from(bytes)
}

/** The current 6-digit code for a TOTP secret (RFC 6238, SHA-1, 30 s). */
export function totpCode(secret: string, now = Date.now()) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)))
  const hash = createHmac('sha1', base32Bytes(secret)).update(counter).digest()
  const offset = hash[hash.length - 1] & 15
  const value = (hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000
  return String(value).padStart(6, '0')
}

/**
 * Finishes the two-factor step if the page landed on it: sets an app up
 * (returning its secret) or enters the code for `secret`. Does nothing
 * anywhere else.
 */
export async function passTwoFactor(
  page: Page,
  secret?: string
): Promise<string | undefined> {
  await page.waitForLoadState('networkidle')
  if (new URL(page.url()).pathname !== '/two-factor') return secret
  const setup = page.locator('#two-factor-setup-code')
  const code = page.locator('#two-factor-code')
  await expect(setup.or(code)).toBeVisible()
  if (await setup.isVisible()) {
    await expect(page.getByAltText(/^QR code/)).toBeVisible()
    const shown = await page.locator('p.select-all').innerText()
    const newSecret = shown.replace(/\s+/g, '')
    await setup.fill(totpCode(newSecret))
    await page.getByRole('button', { name: 'Turn on' }).click()
    await page.waitForURL(url => url.pathname !== '/two-factor')
    return newSecret
  }
  if (!secret) throw new Error('Asked for a code with no secret to make one')
  await code.fill(totpCode(secret))
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.waitForURL(url => url.pathname !== '/two-factor')
  return secret
}

/** Where global setup keeps each role's authenticator secret. */
export const secretPath = (role: string) =>
  path.join(__dirname, `.auth/${role}.totp`)

/** The authenticator secret global setup made for `role`. */
export const savedSecret = (role: string) =>
  readFileSync(secretPath(role), 'utf8').trim()

/**
 * Turns a password-level access token into a two-factor one, as `pts login`
 * does after asking for the code: Supabase's challenge and verify calls.
 */
export async function twoFactorToken(
  supabaseUrl: string,
  apikey: string,
  accessToken: string,
  secret: string
): Promise<string> {
  const headers = {
    apikey,
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }
  const user = (await (
    await fetch(`${supabaseUrl}/auth/v1/user`, { headers })
  ).json()) as { factors?: { id: string; status: string }[] }
  const factor = user.factors?.find(f => f.status === 'verified')
  if (!factor) throw new Error('No authenticator app on this account')
  const challenge = (await (
    await fetch(`${supabaseUrl}/auth/v1/factors/${factor.id}/challenge`, {
      method: 'POST',
      headers,
      body: '{}',
    })
  ).json()) as { id?: string }
  const verified = (await (
    await fetch(`${supabaseUrl}/auth/v1/factors/${factor.id}/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        challenge_id: challenge.id,
        code: totpCode(secret),
      }),
    })
  ).json()) as { access_token?: string }
  if (!verified.access_token) throw new Error('Two-factor verify failed')
  return verified.access_token
}
