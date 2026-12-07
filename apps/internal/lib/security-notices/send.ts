import 'server-only'

import type { TwoFactorChange } from '@pts/email'
import { sql } from 'drizzle-orm'

import { db } from '@/lib/db'
import { sendTwoFactorChangedEmail } from '@/lib/email/auth-emails'

/** What each notice row says, as the template words it. */
const CHANGE: Record<string, TwoFactorChange> = {
  two_factor_added: 'added',
  two_factor_removed: 'removed',
  two_factor_reset: 'reset',
}

/** A claim older than this was a run that died mid-send: take it over. */
const CLAIM_MINUTES = 5
/** Past this a notice is news nobody needs: stamp it without sending. */
const STALE_HOURS = 24
/** People per run; each gets their oldest notice, so one can't hold up the rest. */
const BATCH = 50

type Claimed = {
  id: string
  kind: string
  email: string | null
  role: string | null
  stale: boolean
}

/**
 * Sends the security notices the database owes (`security_notices`, written
 * by triggers on `auth.mfa_factors` and by an admin's reset), each with our
 * template, to the person's sign-in email, worded for the portal they use.
 * Each row is claimed first so two runs never send one twice, and Resend's
 * idempotency key covers a lost response. A failed send keeps its claim, so
 * it is retried after CLAIM_MINUTES. One notice per person per run. `userId` limits it to one person (the reset sends its
 * own at once).
 */
export async function sendSecurityNotices(
  userId?: string
): Promise<{ sent: number; failed: number }> {
  const claimed = await db.execute<Claimed>(sql`
    update public.security_notices n
    set claimed_at = now()
    from (
      select id, user_id from public.security_notices
      where id in (
        select distinct on (user_id) id from public.security_notices
        where sent_at is null
          and (claimed_at is null or claimed_at < now() - make_interval(mins => ${CLAIM_MINUTES}))
          ${userId ? sql`and user_id = ${userId}::uuid` : sql``}
        order by user_id, created_at
      )
      order by created_at
      limit ${BATCH}
      for update skip locked
    ) due
    left join public.users u on u.id = due.user_id
    where n.id = due.id
    returning n.id, n.kind, u.email, u.role::text as role,
      n.created_at < now() - make_interval(hours => ${STALE_HOURS}) as stale
  `)

  let sent = 0
  let failed = 0
  for (const notice of claimed) {
    const change = CHANGE[notice.kind]
    try {
      if (!change || !notice.email || notice.stale) {
        // Stamped so it stops coming back, but said out loud: a notice
        // nobody got is worth knowing about.
        console.error('Security notice not sent', notice.id, {
          kind: notice.kind,
          hasEmail: Boolean(notice.email),
          stale: notice.stale,
        })
      } else {
        await sendTwoFactorChangedEmail(
          notice.email,
          change,
          notice.role === 'CLIENT' ? 'client' : 'internal',
          `security-notice:${notice.id}`
        )
        sent += 1
      }
      await db.execute(
        sql`update public.security_notices set sent_at = now() where id = ${notice.id}::uuid`
      )
    } catch (error) {
      // The claim stays, so it is tried again once it is CLAIM_MINUTES old
      // rather than every minute.
      failed += 1
      console.error('Security notice failed to send', notice.id, error)
    }
  }
  return { sent, failed }
}
