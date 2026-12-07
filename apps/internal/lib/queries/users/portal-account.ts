import { personAvatarSql, personNameSql } from '@pts/db/names'
import { twoFactorRequired } from '@pts/db/two-factor'
import 'server-only'

import { and, asc, eq, gt, isNull, sql } from 'drizzle-orm'

import type { AppUser } from '@/lib/auth/session'
import { assertAdmin } from '@/lib/auth/permissions'
import { db } from '@/lib/db'
import { userRoleTerms, users } from '@/lib/db/schema'
import { currentMonthStartUtc } from '@/lib/queries/companies/billing/billing-terms'

/** What a contact's sheet shows about the portal user it was promoted to. */
export type PortalAccountSummary = {
  id: string
  fullName: string | null
  email: string
  role: 'ADMIN' | 'SALES' | 'CLIENT'
  avatarUrl: string | null
  createdAt: string
  disabledAt: string | null
  deletedAt: string | null
  lastSignInAt: string | null
  /** Authenticator apps set up for two-factor sign-in. */
  twoFactorApps: number
  /** Their role must use two-factor sign-in. */
  twoFactorRequired: boolean
  /** A role change dated after this month, still to come. */
  scheduledRole: {
    role: 'ADMIN' | 'SALES' | 'CLIENT'
    effectiveFrom: string
  } | null
}

/**
 * The portal account behind a contact (`contacts.user_id`). Archived users
 * are returned, not hidden — the contact still points at them, and the sheet
 * should say so rather than claim there is no account.
 */
export async function getPortalAccountSummary(
  actor: AppUser,
  userId: string
): Promise<PortalAccountSummary | null> {
  assertAdmin(actor)

  const [[row], lastSignIns, [scheduled]] = await Promise.all([
    db
      .select({
        id: users.id,
        fullName: personNameSql,
        email: users.email,
        role: users.role,
        avatarUrl: personAvatarSql,
        createdAt: users.createdAt,
        disabledAt: users.disabledAt,
        deletedAt: users.deletedAt,
        twoFactorApps: sql<number>`(select count(*)::int from auth.mfa_factors f where f.user_id = ${sql.raw('"users"."id"')} and f.factor_type = 'totp' and f.status = 'verified')`,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1),
    fetchLastSignIns([userId]),
    db
      .select({
        role: userRoleTerms.role,
        effectiveFrom: userRoleTerms.effectiveFrom,
      })
      .from(userRoleTerms)
      .where(
        and(
          eq(userRoleTerms.userId, userId),
          isNull(userRoleTerms.deletedAt),
          gt(userRoleTerms.effectiveFrom, currentMonthStartUtc())
        )
      )
      .orderBy(asc(userRoleTerms.effectiveFrom))
      .limit(1),
  ])

  if (!row) {
    return null
  }

  return {
    ...row,
    twoFactorRequired: twoFactorRequired(row.role),
    lastSignInAt: lastSignIns.get(userId) ?? null,
    scheduledRole: scheduled ?? null,
  }
}

/**
 * Sign-in times live only on Supabase's `auth.users`, so read them for the
 * served page by id rather than joining the auth schema into the list query.
 */
async function fetchLastSignIns(
  userIds: string[]
): Promise<Map<string, string>> {
  if (!userIds.length) return new Map()

  const rows = await db.execute<{
    id: string
    last_sign_in_at: Date | string | null
  }>(
    sql`SELECT id, last_sign_in_at FROM auth.users WHERE id IN (${sql.join(
      userIds.map(id => sql`${id}::uuid`),
      sql`, `
    )})`
  )

  const lastSignIns = new Map<string, string>()
  for (const row of rows) {
    if (!row.last_sign_in_at) continue
    lastSignIns.set(row.id, new Date(row.last_sign_in_at).toISOString())
  }
  return lastSignIns
}
