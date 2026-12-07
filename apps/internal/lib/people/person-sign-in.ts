import 'server-only'

import { and, eq, isNull, sql } from 'drizzle-orm'

import type { AppUser } from '@/lib/auth/session'
import { assertAdmin } from '@/lib/auth/permissions'
import { db } from '@/lib/db'
import { contacts, users } from '@/lib/db/schema'
import {
  sendPasswordResetEmail,
  sendTwoFactorChangedEmail,
} from '@/lib/email/auth-emails'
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

  const mfa = getSupabaseServiceClient().auth.admin.mfa
  const { data, error } = await mfa.listFactors({ userId: person.userId })
  if (error) {
    console.error('Failed to list two-factor apps', error)
    return { error: 'Unable to reset two-factor sign-in.' }
  }
  const apps = data.factors.filter(factor => factor.factor_type === 'totp')
  for (const app of apps) {
    const { error: deleteError } = await mfa.deleteFactor({
      id: app.id,
      userId: person.userId,
    })
    if (deleteError) {
      console.error('Failed to remove a two-factor app', deleteError)
      return { error: 'Unable to reset two-factor sign-in.' }
    }
  }

  // Whoever holds their phone or an open session must not keep a way in
  // (or set up their own app in the gap): sign every session out.
  try {
    await db.execute(
      sql`DELETE FROM auth.sessions WHERE user_id = ${person.userId}`
    )
    await db.execute(
      sql`DELETE FROM auth.refresh_tokens WHERE user_id = ${person.userId}`
    )
  } catch (revokeError) {
    console.error('Failed to sign out after a two-factor reset', revokeError)
    return { error: 'Apps removed, but unable to sign them out. Try again.' }
  }

  if (apps.length > 0) await sendResetNotice(person.userId)

  const event = userUpdatedEvent({
    fullName: person.name,
    changedFields: ['two-factor sign-in'],
    details: { twoFactorReset: true, appsRemoved: apps.length },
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

/**
 * Tells the person their apps were removed. Supabase's own notices are off
 * (`supabase/config.toml`), so this is the only one.
 * Logged, not returned: the reset already happened.
 */
async function sendResetNotice(userId: string) {
  try {
    const [signIn] = await db
      .select({ email: users.email, role: users.role })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    if (!signIn) return
    await sendTwoFactorChangedEmail(
      signIn.email,
      'reset',
      signIn.role === 'CLIENT' ? 'client' : 'internal'
    )
  } catch (error) {
    console.error('Failed to send two-factor reset email', error)
  }
}
