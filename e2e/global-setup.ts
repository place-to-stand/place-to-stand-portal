import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { chromium, type FullConfig } from '@playwright/test'
import postgres from 'postgres'

import { passTwoFactor, secretPath } from './two-factor'

/**
 * Signs in the local test users with one-time recovery links from the LOCAL
 * Supabase and saves each session. Refuses anything but a local Supabase.
 * Staff must use two-factor sign-in, so each run drops their old
 * authenticator apps and sets a new one up, as a fresh session would.
 */
const ACCOUNTS = {
  admin: process.env.E2E_ADMIN_EMAIL ?? 'ada@example.com',
  sales: process.env.E2E_SALES_EMAIL ?? 'miles@example.com',
}

function localEnv() {
  const file = path.join(__dirname, '../apps/internal/.env.local')
  const env: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (match) env[match[1]] = match[2].replace(/^"|"$/g, '')
  }
  const url = process.env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key)
    throw new Error('Local Supabase URL and service key not found')
  const host = new URL(url).hostname
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw new Error(
      `E2E sign-in only runs against a local Supabase (got ${host})`
    )
  }
  return { url, key }
}

async function signInLink(email: string) {
  const { url, key } = localEnv()
  const response = await fetch(`${url}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ type: 'recovery', email }),
  })
  const body = (await response.json()) as {
    hashed_token?: string
    properties?: { hashed_token?: string }
  }
  const token = body.properties?.hashed_token ?? body.hashed_token
  if (!response.ok || !token)
    throw new Error(`No sign-in link for ${email}: ${response.status}`)
  return token
}

/** Removes the user's authenticator apps, so setup starts fresh each run. */
async function clearTwoFactor(emails: string[]) {
  const dbUrl =
    process.env.E2E_AUTH_DATABASE_URL ??
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
  if (!['127.0.0.1', 'localhost'].includes(new URL(dbUrl).hostname)) {
    throw new Error('E2E only clears two-factor on a local database')
  }
  const sql = postgres(dbUrl, { max: 1 })
  try {
    await sql`delete from auth.mfa_factors where user_id in (select id from auth.users where lower(email) in ${sql(emails.map(email => email.toLowerCase()))})`
  } finally {
    await sql.end()
  }
}

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL ?? 'http://localhost:3003'
  // Both apps must be local: tests sign in and (with E2E_WRITES) change data.
  for (const url of [
    baseURL,
    process.env.E2E_PORTAL_URL ?? 'http://localhost:3011',
  ]) {
    const host = new URL(url).hostname
    if (host !== '127.0.0.1' && host !== 'localhost') {
      throw new Error(`E2E only runs against local apps (got ${host})`)
    }
  }
  mkdirSync(path.join(__dirname, '.auth'), { recursive: true })
  await clearTwoFactor(Object.values(ACCOUNTS))
  const browser = await chromium.launch({ channel: 'chrome' })
  for (const [role, email] of Object.entries(ACCOUNTS)) {
    const context = await browser.newContext()
    const page = await context.newPage()
    const token = await signInLink(email)
    const params = new URLSearchParams({
      token_hash: token,
      type: 'recovery',
      redirect_to: role === 'admin' ? '/my/home' : '/leads',
    })
    await page.goto(`${baseURL}/auth/confirm?${params}`)
    await page.waitForURL(
      url =>
        !url.pathname.startsWith('/auth') &&
        !url.pathname.startsWith('/sign-in'),
      { timeout: 30_000 }
    )
    const secret = await passTwoFactor(page)
    if (!secret) throw new Error(`No two-factor setup for ${email}`)
    writeFileSync(secretPath(role), secret)
    await context.storageState({
      path: path.join(__dirname, `.auth/${role}.json`),
    })
    await context.close()
  }
  await browser.close()
}
