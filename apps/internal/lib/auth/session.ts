import { personAvatarSql, personNameSql } from '@pts/db/names'
import 'server-only'

import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Session, User } from '@supabase/supabase-js'
import { and, eq, isNull, sql } from 'drizzle-orm'

import type { Role } from '@/lib/auth/capabilities'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import { isTokenRequest } from '@/lib/auth/token-request'
import { REQUEST_PATH_HEADER } from '@/lib/auth/request-path'
import { safeRedirectPath } from '@/lib/auth/safe-redirect'
import { ForbiddenError, UnauthorizedError } from '@/lib/errors/http'
import { ensureUserProfile } from '@/lib/auth/profile'
import { serverEnv } from '@/lib/env.server'
import { roleCan, type Capability } from '@/lib/auth/capabilities'
import { SALES_HOME_PATH } from '@/lib/auth/roles'
import { currentMonthStartUtc } from '@/lib/queries/companies/billing/billing-terms'
import { roleAsOfSql } from '@/lib/queries/users/role-terms'
import { applyDueRoleTerms } from '@/lib/users/services/role'
import {
  hasTwoFactorSql,
  twoFactorPath,
  twoFactorRequired,
  twoFactorStep,
  type SignInStep,
} from '@pts/db/two-factor'

/**
 * The signed-in person: their sign-in row plus their name and photo, which
 * live on the person (contacts).
 */
export type AppUser = {
  id: string
  email: string
  role: Role
  created_at: string
  updated_at: string
  deleted_at: string | null
  disabled_at: string | null
  onboarding_completed_at: string | null
  full_name: string | null
  avatar_url: string | null
  /** Must use two-factor sign-in (`@pts/db/two-factor`). */
  two_factor_required: boolean
}
export type UserRole = Role

export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = getSupabaseServerClient()
  const { data, error } = await supabase.auth.getSession()

  // AuthSessionMissingError is expected for unauthenticated users - don't log it
  if (error && error.name !== 'AuthSessionMissingError') {
    console.error('Failed to resolve Supabase session', error)
  }

  if (error) {
    return null
  }

  return data.session ?? null
})

type SignInResolution = {
  user: AppUser | null
  /** Set when the session still owes a two-factor step; `user` is then not to be trusted with anything. */
  step: SignInStep | null
}

const SIGNED_OUT: SignInResolution = { user: null, step: null }

/**
 * The signed-in user, or null. A session that still owes a two-factor step
 * (a code, or setting an app up: `@pts/db/two-factor`) counts as signed out
 * here, so every guard built on this refuses it. Pages send it on to
 * `/two-factor` (`requirePage`); APIs answer 401.
 */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  const { user, step } = await resolveSignIn()
  return step ? null : user
})

/** The two-factor step the current session still owes, if any. */
export const getSignInStep = cache(
  async (): Promise<SignInStep | null> => (await resolveSignIn()).step
)

/**
 * Where to send a visitor who isn't fully signed in, coming back to `next`:
 * the two-factor step when their session owes one, else the sign-in page.
 */
export async function signInPathFor(next: string): Promise<string> {
  return (await getSignInStep())
    ? twoFactorPath(next)
    : `/sign-in?redirect=${encodeURIComponent(next)}`
}

const resolveSignIn = cache(async (): Promise<SignInResolution> => {
  const supabase = getSupabaseServerClient()

  // getClaims() verifies the session JWT's signature and expiry. With the
  // project on asymmetric signing keys (ES256) that happens in-process against
  // a JWKS cached for 10 minutes — no round trip to Supabase Auth per request.
  // With a symmetric HS256 secret it falls back to getUser() internally (a
  // round trip per request). The only claims trusted
  // here are `sub` and `email`; role, disabled and deleted state come from our
  // own users row below, on every request.
  const { data, error } = await supabase.auth.getClaims()

  // AuthSessionMissingError is expected for unauthenticated users - don't log it
  if (error && error.name !== 'AuthSessionMissingError') {
    console.error('Failed to resolve Supabase session', error)
  }

  const authUserId = data?.claims.sub
  if (error || !authUserId) {
    return SIGNED_OUT
  }

  try {
    // Every Supabase user token carries session_id (password, link, invite,
    // refresh): one without it isn't a user session.
    const sessionId = data.claims.session_id
    if (typeof sessionId !== 'string' || !sessionId) return SIGNED_OUT

    // One query: the profile plus whether the session still exists.
    // getClaims() checks only the JWT's signature and expiry, so a token
    // issued before its session ended (sign-out, or an orphaned sign-in
    // re-linked to a person) would otherwise work until it expires. Fails
    // closed: an error (the role can't read auth.sessions, say) lands in the
    // catch below.
    const profile = await fetchUserProfile(authUserId, sessionId)

    if (!profile || !profile.sessionLive) {
      return SIGNED_OUT
    }

    // `aal` is from the verified token, the factors from the database.
    const resolved = (user: UserProfile | null): SignInResolution =>
      user
        ? {
            user: mapProfileToAppUser(user),
            step: twoFactorStep({
              role: user.role,
              hasTwoFactor: user.hasTwoFactor,
              aal: data.claims.aal,
              supabaseUrl: serverEnv.NEXT_PUBLIC_SUPABASE_URL,
            }),
          }
        : SIGNED_OUT

    // A scheduled role change has come into force: apply it before
    // trusting the role (the daily cron does the same for everyone).
    if (profile.roleInForce && profile.roleInForce !== profile.role) {
      await applyDueRoleTerms(authUserId)
      return resolved(await fetchUserProfileUncached(authUserId))
    }

    // Sync profile if Supabase auth email differs from database email
    // This handles cases where email change confirmation bypassed our /auth/confirm route
    const authEmail = data.claims.email ?? ''
    if (authEmail && authEmail.toLowerCase() !== profile.email.toLowerCase()) {
      // Rare path, so the full auth user is fetched only here.
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser()
      if (authUser) {
        await syncUserProfile(authUser)
      }
      // Re-fetch to get updated email
      const updatedProfile = await fetchUserProfileUncached(authUserId)
      if (updatedProfile) {
        return resolved(updatedProfile)
      }
    }

    return resolved(profile)
  } catch (profileError) {
    console.error('Failed to load current user from Drizzle', profileError)
    return SIGNED_OUT
  }
})

/**
 * The signed-in ADMIN or SALES user, or null. For API routes on the task-board
 * surfaces opened to project members; pair with the guards in
 * `lib/projects/access.ts`.
 */
export const getCurrentStaff = async (): Promise<AppUser | null> => {
  const user = await getCurrentUser()
  return roleCan(user?.role, 'portal.sign_in') ? user : null
}

/**
 * The signed-in user when they are an ADMIN, else null. For API routes that
 * answer 401 themselves rather than redirecting: the internal portal also
 * admits SALES (CRM staff), so "has a session" does not mean "is an admin".
 */
export const getCurrentAdmin = async (): Promise<AppUser | null> => {
  const user = await getCurrentUser()
  return roleCan(user?.role, 'portal.admin') ? user : null
}

type UserProfile = {
  id: string
  email: string
  fullName: string | null
  role: UserRole
  avatarUrl: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  disabledAt: string | null
  onboardingCompletedAt: string | null
  /** A verified authenticator app (`@pts/db/two-factor`). */
  hasTwoFactor: boolean
}

async function fetchUserProfile(
  userId: string,
  /** When given, also reports whether this Supabase session is live. */
  sessionId?: string
): Promise<
  (UserProfile & { roleInForce: string | null; sessionLive: boolean }) | null
> {
  const profileRows = await db
    .select({
      sessionLive: sessionId
        ? sql<boolean>`exists (select 1 from auth.sessions s where s.id = ${sessionId}::uuid and s.user_id = ${userId}::uuid)`
        : sql<boolean>`true`,
      id: users.id,
      email: users.email,
      fullName: personNameSql,
      role: users.role,
      // A role change dated this month or earlier that users.role hasn't
      // caught up with yet (see applyDueRoleTerms).
      roleInForce: roleAsOfSql(currentMonthStartUtc()),
      avatarUrl: personAvatarSql,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
      deletedAt: users.deletedAt,
      disabledAt: users.disabledAt,
      onboardingCompletedAt: users.onboardingCompletedAt,
      hasTwoFactor: hasTwoFactorSql(sql.raw('"users"."id"')),
    })
    .from(users)
    .where(
      and(
        eq(users.id, userId),
        isNull(users.deletedAt),
        // Disabled users are rejected on every request, which also ends any
        // session that existed before the account was disabled.
        isNull(users.disabledAt)
      )
    )
    .limit(1)

  return profileRows[0] ?? null
}

async function fetchUserProfileUncached(
  userId: string
): Promise<UserProfile | null> {
  // Direct query without React cache to get fresh data after sync
  const profileRows = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: personNameSql,
      role: users.role,
      avatarUrl: personAvatarSql,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
      deletedAt: users.deletedAt,
      disabledAt: users.disabledAt,
      onboardingCompletedAt: users.onboardingCompletedAt,
      hasTwoFactor: hasTwoFactorSql(sql.raw('"users"."id"')),
    })
    .from(users)
    .where(
      and(
        eq(users.id, userId),
        isNull(users.deletedAt),
        // Disabled users are rejected on every request, which also ends any
        // session that existed before the account was disabled.
        isNull(users.disabledAt)
      )
    )
    .limit(1)

  return profileRows[0] ?? null
}

/**
 * Resolve an AppUser straight from a user id, skipping the cookie-backed
 * Supabase session entirely, plus the two-factor step the caller's token
 * still owes (from its verified `aal` claim). Callers that authenticate by
 * some other means (the CLI's and the MCP server's bearer tokens) need the
 * same profile row, the same disabled/deleted filtering and the same
 * two-factor rule without a request-scoped session to read from.
 */
export async function loadTokenSignIn(
  userId: string,
  aal: unknown
): Promise<SignInResolution> {
  const profile = await fetchUserProfile(userId)
  if (!profile) return SIGNED_OUT

  let current: UserProfile | null = profile
  if (profile.roleInForce && profile.roleInForce !== profile.role) {
    await applyDueRoleTerms(userId)
    current = await fetchUserProfileUncached(userId)
  }
  if (!current) return SIGNED_OUT

  return {
    user: mapProfileToAppUser(current),
    step: twoFactorStep({
      role: current.role,
      hasTwoFactor: current.hasTwoFactor,
      aal,
      supabaseUrl: serverEnv.NEXT_PUBLIC_SUPABASE_URL,
    }),
  }
}

function mapProfileToAppUser(profile: UserProfile): AppUser {
  return {
    id: profile.id,
    email: profile.email,
    role: profile.role,
    avatar_url: profile.avatarUrl ?? null,
    full_name: profile.fullName ?? null,
    created_at: profile.createdAt,
    updated_at: profile.updatedAt,
    deleted_at: profile.deletedAt ?? null,
    disabled_at: profile.disabledAt ?? null,
    onboarding_completed_at: profile.onboardingCompletedAt ?? null,
    two_factor_required: twoFactorRequired(profile.role),
  }
}

async function syncUserProfile(authUser: User): Promise<void> {
  try {
    const result = await ensureUserProfile(authUser)

    // Log only — never sign out mid-request. This runs while rendering an
    // authenticated page, and the caller only reaches it after loading a profile
    // row, so 'not_provisioned' here means the row vanished underneath us.
    if (result === 'not_provisioned') {
      console.error('User profile disappeared during email-change sync', {
        userId: authUser.id,
      })
    }
  } catch (syncError) {
    console.error('Failed to sync user profile after email change', syncError)
  }
}

/**
 * The page guards' way out. A browser request is redirected; a CLI or MCP
 * request has no cookie session to redirect, so it gets a typed error the
 * token handlers turn into a 401/403 instead of a fake success or a 500.
 * Token code should never reach these guards: pass the authenticated user in.
 */
function guardRedirect(
  path: string,
  reason: 'unauthenticated' | 'forbidden' = 'forbidden'
): never {
  if (isTokenRequest()) {
    const message =
      'A page-only session check ran during a token request. Pass the authenticated user in instead.'
    console.error(message, { path })
    throw reason === 'unauthenticated'
      ? new UnauthorizedError(message)
      : new ForbiddenError(message)
  }
  redirect(path)
}

/**
 * The page guard: the signed-in user when their role holds `capability`
 * (`lib/auth/capabilities.ts`). Otherwise it redirects: no session signs out,
 * staff without the capability go to their home page, and anyone who can't
 * use the internal portal (CLIENT) goes to the client portal. Pages and
 * layouts only: API routes use `authorizeRoute` (`lib/auth/guard.ts`), which
 * answers 401/403 JSON instead.
 */
export const requirePage = async (capability: Capability) => {
  const user = await getCurrentUser()

  if (!user) {
    // Mid-way through two-factor sign-in: finish it, then come back here.
    if (await getSignInStep()) {
      const back = (await headers()).get(REQUEST_PATH_HEADER)
      guardRedirect(
        twoFactorPath(back ? safeRedirectPath(back) : null),
        'unauthenticated'
      )
    }
    // A session with no active user: sign it out, or /sign-in bounces back.
    guardRedirect('/auth/sign-out', 'unauthenticated')
  }

  if (roleCan(user.role, capability)) {
    return user
  }

  // Portal (CLIENT) users belong in the client portal: send any lingering
  // session there rather than to a 403.
  if (!roleCan(user.role, 'portal.sign_in')) {
    guardRedirect(serverEnv.CLIENT_PORTAL_URL)
  }

  guardRedirect(SALES_HOME_PATH)
}

/**
 * Admin-only by default: for the pages and actions no narrower capability
 * covers yet. SALES go to their home page, CLIENT users to the client portal.
 */
export const requireUser = () => requirePage('portal.admin')

/**
 * Anyone who can use the internal portal (ADMIN and SALES). It does NOT
 * check project access; pair it with `ensureProjectWorkAccess` /
 * `ensureTaskWorkAccess` or a query scoped by `listWorkableProjectIds`.
 */
export const requireCrmUser = () => requirePage('portal.sign_in')
