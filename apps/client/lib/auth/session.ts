import { personAvatarSql, personNameSql } from '@pts/db/names'
import 'server-only'

import { cache } from 'react'
import { redirect } from 'next/navigation'
import { and, eq, isNull, sql } from 'drizzle-orm'

import { db } from '@/lib/db'
import { users } from '@pts/db/schema'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import { getEnv } from '@/lib/env.server'
import {
  hasTwoFactorSql,
  twoFactorPath,
  twoFactorStep,
  type SignInStep,
} from '@pts/db/two-factor'

export type AppUser = {
  id: string
  email: string
  full_name: string | null
  role: 'ADMIN' | 'SALES' | 'CLIENT'
  avatar_url: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  onboarding_completed_at: string | null
}
type SignInResolution = {
  user: AppUser | null
  /** Set when the session still owes a two-factor step; `user` is then not to be trusted with anything. */
  step: SignInStep | null
}

const SIGNED_OUT: SignInResolution = { user: null, step: null }

/**
 * The signed-in user, or null. A session that still owes a two-factor step
 * (`@pts/db/two-factor`) counts as signed out here; pages send it on to
 * `/two-factor` (`requireUser`).
 */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  const { user, step } = await resolveSignIn()
  return step ? null : user
})

/** The two-factor step the current session still owes, if any. */
export const getSignInStep = cache(
  async (): Promise<SignInStep | null> => (await resolveSignIn()).step
)

const resolveSignIn = cache(async (): Promise<SignInResolution> => {
  const supabase = getSupabaseServerClient()

  // getClaims() verifies the session JWT's signature and expiry. With the
  // project on asymmetric signing keys (ES256) that happens in-process against
  // a JWKS cached for 10 minutes — no round trip to Supabase Auth per request.
  // With an HS256 secret it falls back to getUser() internally. Either way
  // the only claim trusted here is `sub`; role, disabled and deleted state
  // come from our own
  // users row below, on every request.
  const { data, error } = await supabase.auth.getClaims()

  if (error && error.name !== 'AuthSessionMissingError') {
    console.error('Failed to resolve Supabase session', error)
  }

  const authUserId = data?.claims.sub
  if (error || !authUserId) {
    return SIGNED_OUT
  }

  try {
    if (!(await sessionIsLive(data.claims.session_id, authUserId))) {
      return SIGNED_OUT
    }
    const [profile] = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: personNameSql,
        // The role in force this month: a scheduled role change counts from
        // its month even before the internal portal's cron writes it to
        // users.role.
        role: sql<
          AppUser['role']
        >`coalesce(user_role_as_of(${users.id}, date_trunc('month', timezone('utc', now()))::date), ${users.role})`,
        avatarUrl: personAvatarSql,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        deletedAt: users.deletedAt,
        onboardingCompletedAt: users.onboardingCompletedAt,
        hasTwoFactor: hasTwoFactorSql(sql.raw('"users"."id"')),
      })
      .from(users)
      .where(
        and(
          eq(users.id, authUserId),
          isNull(users.deletedAt),
          // Disabled users are rejected on every request, which also ends any
          // session that existed before the account was disabled.
          isNull(users.disabledAt)
        )
      )
      .limit(1)

    if (!profile) {
      return SIGNED_OUT
    }

    const user: AppUser = {
      id: profile.id,
      email: profile.email,
      role: profile.role,
      avatar_url: profile.avatarUrl ?? null,
      full_name: profile.fullName ?? null,
      created_at: profile.createdAt,
      updated_at: profile.updatedAt,
      deleted_at: profile.deletedAt ?? null,
      onboarding_completed_at: profile.onboardingCompletedAt ?? null,
    }
    return {
      user,
      // `aal` is from the verified token, the apps from the database.
      step: twoFactorStep({
        role: profile.role,
        hasTwoFactor: profile.hasTwoFactor,
        aal: data.claims.aal,
        supabaseUrl: getEnv().NEXT_PUBLIC_SUPABASE_URL,
      }),
    }
  } catch (profileError) {
    console.error('Failed to load current user', profileError)
    return SIGNED_OUT
  }
})

const requireUser = async () => {
  const user = await getCurrentUser()

  if (!user) {
    // Mid-way through two-factor sign-in: finish it rather than start over.
    redirect((await getSignInStep()) ? twoFactorPath() : '/sign-in')
  }

  return user
}

/**
 * Require CLIENT role for the client portal.
 * Admins are also allowed (they may want to see the client view).
 */
export const requireClientUser = async () => {
  const user = await requireUser()

  // Both CLIENT and ADMIN roles are allowed in the client portal
  if (user.role !== 'CLIENT' && user.role !== 'ADMIN') {
    redirect('/unauthorized')
  }

  return user
}

/**
 * The token's Supabase session still exists. getClaims() checks only the
 * JWT's signature and expiry, so a token issued before its session was
 * ended (sign-out, or an orphaned sign-in taken over and re-linked to a
 * person) would otherwise keep working until it expires. Ending a session
 * deletes its auth.sessions row; this makes that end the token at once.
 */
async function sessionIsLive(
  sessionId: unknown,
  userId: string
): Promise<boolean> {
  // Every Supabase user token carries session_id (password, link, invite,
  // refresh): one without it isn't a user session.
  if (typeof sessionId !== 'string' || !sessionId) return false
  try {
    const [row] = await db.execute<{ live: boolean }>(
      sql`select exists (select 1 from auth.sessions s where s.id = ${sessionId}::uuid and s.user_id = ${userId}::uuid) as live`
    )
    return Boolean(row?.live)
  } catch (error) {
    // Fail closed: an unverifiable session counts as ended. A database
    // outage would fail the users-row lookup next anyway; the one error this
    // alone could cause (the role can't read auth.sessions) would sign every
    // client out, so the database role must keep SELECT on auth.sessions.
    console.error('Session check failed; treating the session as ended', error)
    return false
  }
}
