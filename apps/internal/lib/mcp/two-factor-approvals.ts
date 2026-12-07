import 'server-only'

import type { User } from '@supabase/supabase-js'
import { sql } from 'drizzle-orm'

import { db } from '@/lib/db'
import { getSupabaseServiceClient } from '@/lib/supabase/service'

import {
  OAUTH_APPROVALS_KEY,
  approvalClaimedBy,
  readRecord,
  withApproval,
  withClaimedSession,
  type OAuthTwoFactorRecord,
} from './two-factor-approvals-utils'

async function writeRecord(userId: string, record: OAuthTwoFactorRecord) {
  const { error } = await getSupabaseServiceClient().auth.admin.updateUserById(
    userId,
    { app_metadata: { [OAUTH_APPROVALS_KEY]: record } }
  )
  if (error) throw error
}

/**
 * Stamps an approval of `clientId` made on the consent page, where the
 * person has passed two-factor sign-in. See `two-factor-approvals-utils.ts`.
 */
export async function recordTwoFactorApproval(
  userId: string,
  clientId: string
): Promise<void> {
  const admin = getSupabaseServiceClient().auth.admin
  const { data, error } = await admin.getUserById(userId)
  if (error || !data.user) throw error ?? new Error('User not found')
  // Database time, as `auth.sessions.created_at` is what it's compared with.
  const [{ now }] = await db.execute<{ now: string | Date }>(
    sql`select now() as now`
  )
  await writeRecord(
    userId,
    withApproval(readRecord(data.user.app_metadata), clientId, new Date(now))
  )
}

/** The app an authorization (still unexchanged) is for. */
export async function authorizationClientId(
  authorizationId: string
): Promise<string | null> {
  const [row] = await db.execute<{ client_id: string }>(
    sql`select client_id::text from auth.oauth_authorizations where authorization_id = ${authorizationId}`
  )
  return row?.client_id ?? null
}

/**
 * The app token's session claimed an approval made on the consent page,
 * now or before. `user` is the one Supabase returned for the token
 * (`auth.getUser`), so its metadata is current. Any failure answers no: the
 * app is asked to connect again.
 */
export async function oauthSessionHasTwoFactor(
  user: User,
  sessionId: unknown,
  clientId: string
): Promise<boolean> {
  if (typeof sessionId !== 'string' || !sessionId) return false
  const record = readRecord(user.app_metadata)
  // Supabase has checked the token's session; one that claimed before counts.
  if (record.sessions.includes(sessionId)) return true
  try {
    const rows = await db.execute<{ id: string; created_at: string | Date }>(
      sql`select id::text, created_at from auth.sessions where user_id = ${user.id}::uuid and oauth_client_id = ${clientId}::uuid`
    )
    const appSessions = rows.map(row => ({
      id: row.id,
      createdAt: new Date(row.created_at),
    }))
    const session = appSessions.find(row => row.id === sessionId)
    if (!session) return false

    const claimed = approvalClaimedBy(record, clientId, session, appSessions)
    if (!claimed) return false

    const live = await db.execute<{ id: string }>(
      sql`select id::text from auth.sessions where user_id = ${user.id}::uuid`
    )
    const liveIds = new Set(live.map(row => row.id))
    await writeRecord(
      user.id,
      withClaimedSession(record, sessionId, claimed, id => liveIds.has(id))
    )
    return true
  } catch (cause) {
    console.error(
      'Unable to check the app session’s two-factor approval',
      cause
    )
    return false
  }
}
