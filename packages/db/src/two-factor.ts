import { sql, type SQL } from 'drizzle-orm'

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
 * - Neither applies against a Supabase running on this machine (local
 *   development): see `isLocalSupabaseUrl`.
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

/** The only hosts a local Supabase (`supabase start`) answers on. */
const LOCAL_SUPABASE_HOSTS: readonly string[] = ['localhost', '127.0.0.1']

/**
 * True when the app's Supabase runs on this machine, which only happens in
 * local development: a deployed portal can't reach a database on localhost.
 * Read from the URL the app already signs in against, so there is no setting
 * to switch it, and any other host (or a URL that doesn't parse) is not local.
 */
export function isLocalSupabaseUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const { protocol, hostname } = new URL(url)
    return (
      (protocol === 'http:' || protocol === 'https:') &&
      LOCAL_SUPABASE_HOSTS.includes(hostname)
    )
  } catch {
    return false
  }
}

/**
 * The step a session still owes. `aal` comes from a token whose signature has
 * been checked; `hasTwoFactor` and `role` from the database; `supabaseUrl` is
 * the app's own Supabase URL, and a local one owes nothing.
 */
export function twoFactorStep({
  role,
  hasTwoFactor,
  aal,
  supabaseUrl,
}: {
  role: string
  hasTwoFactor: boolean
  aal: unknown
  supabaseUrl: string
}): SignInStep | null {
  if (isLocalSupabaseUrl(supabaseUrl)) return null
  if (hasTwoFactor) return aal === 'aal2' ? null : 'code'
  return twoFactorRequired(role) ? 'setup' : null
}

/** Where a session that owes a step goes, coming back to `next` after. */
export function twoFactorPath(next?: string | null): string {
  return next && next !== '/'
    ? `/two-factor?redirect=${encodeURIComponent(next)}`
    : '/two-factor'
}
