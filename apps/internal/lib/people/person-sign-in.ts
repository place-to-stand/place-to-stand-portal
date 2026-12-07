import 'server-only'

import { and, eq, isNull, sql } from 'drizzle-orm'

import type { AppUser } from '@/lib/auth/session'
import { assertAdmin } from '@/lib/auth/permissions'
import { db } from '@/lib/db'
import { contacts, securityNotices, users } from '@/lib/db/schema'
import { sendPasswordResetEmail } from '@/lib/email/auth-emails'
import { sendSecurityNotices } from '@/lib/security-notices/send'
import { appOrigin } from '@/lib/app-origin'
import { serverEnv } from '@/lib/env.server'
import { getSupabaseServiceClient } from '@/lib/supabase/service'
import { logActivity } from '@/lib/activity/logger'
import { userUpdatedEvent } from '@/lib/activity/events'

type Person = {
  id: string
  name: string
  email: string | null
  userId: string | null
}

async function loadPerson(contactId: string): Promise<Person | null> {
  const [person] = await db
    .select({
      id: contacts.id,
      name: contacts.name,
      email: contacts.email,
      userId: contacts.userId,
    })
    .from(contacts)
    .where(and(eq(contacts.id, contactId), isNull(contacts.deletedAt)))
    .limit(1)
  return person ?? null
}

/** Emails the person a link to set a new password (their portal's). */
export async function sendPersonPasswordReset(
  actor: AppUser,
  contactId: string
): Promise<{ error?: string }> {
  assertAdmin(actor)
  const person = await loadPerson(contactId)
  if (!person?.userId) return { error: 'They can’t sign in yet.' }

  const [signIn] = await db
    .select({ email: users.email, role: users.role })
    .from(users)
    .where(eq(users.id, person.userId))
    .limit(1)
  if (!signIn) return { error: 'Their sign-in could not be found.' }

  const { data, error } =
    await getSupabaseServiceClient().auth.admin.generateLink({
      type: 'recovery',
      email: signIn.email,
    })
  const tokenHash = data?.properties?.hashed_token
  if (error || !tokenHash) {
    console.error('Failed to generate password reset link', error)
    return { error: 'Unable to send the reset email.' }
  }

  // Client sign-ins reset on the client portal; staff on this one.
  const origin =
    signIn.role === 'CLIENT' ? serverEnv.CLIENT_PORTAL_URL : appOrigin()
  const params = new URLSearchParams({
    token_hash: tokenHash,
    type: 'recovery',
    redirect_to: '/reset-password',
  })
  await sendPasswordResetEmail(
    signIn.email,
    `${origin}/auth/confirm?${params}`,
    signIn.role === 'CLIENT' ? 'client' : 'internal'
  )
  return {}
}

/**
 * Removes every authenticator app from the person's sign-in, for a lost
 * phone, and signs them out everywhere. Their next sign-in needs only their
 * password; staff are then asked to set an app up again (`@pts/db/two-factor`). Not for your own: removing
 * your own apps is Account → Security, which needs your code.
 */
export async function resetPersonTwoFactor(
  actor: AppUser,
  contactId: string
): Promise<{ error?: string }> {
  assertAdmin(actor)
  const person = await loadPerson(contactId)
  if (!person?.userId) return { error: 'They can’t sign in yet.' }
  if (person.userId === actor.id) {
    return { error: 'Remove your own apps in Account → Security.' }
  }

  // One transaction: the apps go, every session is signed out (whoever
  // holds their phone or an open session must not keep a way in, or set up
  // their own app in the gap), and one "reset" notice is recorded, or none
  // of it happens. Deleted here rather than through Supabase's admin API so
  // the notice can't be lost to a failure half way; the flag tells the
  // trigger (migration 0154) not to record a "removed" per app as well.
  let appsRemoved: number
  try {
    appsRemoved = await db.transaction(async tx => {
      await tx.execute(
        sql`select set_config('pts.security_notice', 'reset', true)`
      )
      const removed = await tx.execute<{ status: string }>(
        sql`DELETE FROM auth.mfa_factors WHERE user_id = ${person.userId} AND factor_type = 'totp' RETURNING status::text AS status`
      )
      const working = removed.filter(app => app.status === 'verified').length
      if (working > 0) {
        await tx
          .insert(securityNotices)
          .values({ userId: person.userId!, kind: 'two_factor_reset' })
      }
      await tx.execute(
        sql`DELETE FROM auth.sessions WHERE user_id = ${person.userId}`
      )
      await tx.execute(
        sql`DELETE FROM auth.refresh_tokens WHERE user_id = ${person.userId}`
      )
      return working
    })
  } catch (resetError) {
    console.error('Failed to reset two-factor sign-in', resetError)
    return { error: 'Unable to reset two-factor sign-in.' }
  }

  // At once rather than at the next minute's run, which retries a failure.
  if (appsRemoved > 0) {
    await sendSecurityNotices(person.userId).catch(sendError =>
      console.error('Failed to send two-factor reset email', sendError)
    )
  }

  const event = userUpdatedEvent({
    fullName: person.name,
    changedFields: ['two-factor sign-in'],
    details: { twoFactorReset: true, appsRemoved },
  })
  await logActivity({
    actorId: actor.id,
    actorRole: actor.role,
    verb: event.verb,
    summary: event.summary,
    targetType: 'USER',
    targetId: person.userId,
    metadata: event.metadata,
  })
  return {}
}
