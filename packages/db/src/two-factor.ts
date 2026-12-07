import { sql, type SQL } from 'drizzle-orm'

import type { DbClient } from './client'

/**
 * Two-factor sign-in, in one place for both portals and the token surfaces.
 *
 * Supabase Auth stores the factors (`auth.mfa_factors`) and stamps each
 * session token with its assurance level: `aal1` after a password, an email
 * link or Google, `aal2` once a code from an authenticator app was checked.
 * The portals decide what that means:
 *
 * - Anyone with an authenticator app set up must enter a code before the
 *   session counts (`code`).
 * - Staff must set one up before they can use either portal (`setup`).
 *   Client portal users may, and need not.
 */

/** Roles that must use two-factor sign-in. */
export const TWO_FACTOR_REQUIRED_ROLES: readonly string[] = ['ADMIN', 'SALES']

/** True for a role that must use two-factor sign-in. */
export const twoFactorRequired = (role: string | null | undefined): boolean =>
  TWO_FACTOR_REQUIRED_ROLES.includes(role ?? '')

/** What a signed-in session still owes before it counts: nothing, a code, or setting an app up. */
export type SignInStep = 'code' | 'setup'

/**
 * The user (correlated on `userIdSql`) has a verified authenticator app.
 * Only TOTP counts: it is the one factor the portals let people add.
 */
export const hasTwoFactorSql = (userIdSql: SQL): SQL<boolean> =>
  sql<boolean>`exists (select 1 from auth.mfa_factors f where f.user_id = ${userIdSql} and f.factor_type = 'totp' and f.status = 'verified')`

/**
 * The user verified an authenticator app in the last ten minutes, on the
 * database clock. Verifying is what stamps `updated_at`, so this is how a
 * "you added an app" notice proves the change the browser says it made.
 */
export async function addedTwoFactorRecently(
  db: DbClient,
  userId: string
): Promise<boolean> {
  const [row] = await db.execute<{ ok: boolean }>(
    sql`select exists (select 1 from auth.mfa_factors f where f.user_id = ${userId}::uuid and f.factor_type = 'totp' and f.status = 'verified' and f.updated_at > now() - interval '10 minutes') as ok`
  )
  return row?.ok === true
}

/**
 * The step a session still owes. `aal` comes from a token whose signature has
 * been checked; `hasTwoFactor` and `role` from the database.
 */
export function twoFactorStep({
  role,
  hasTwoFactor,
  aal,
}: {
  role: string
  hasTwoFactor: boolean
  aal: unknown
}): SignInStep | null {
  if (hasTwoFactor) return aal === 'aal2' ? null : 'code'
  return twoFactorRequired(role) ? 'setup' : null
}

/** Where a session that owes a step goes, coming back to `next` after. */
export function twoFactorPath(next?: string | null): string {
  return next && next !== '/'
    ? `/two-factor?redirect=${encodeURIComponent(next)}`
    : '/two-factor'
}
