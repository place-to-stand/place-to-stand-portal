/**
 * Pure half of `two-factor-approvals.ts`, split out so it can be tested.
 *
 * Supabase's OAuth server issues every connected app's token at `aal1`, even
 * when the person approved it after entering their two-factor code, and it
 * will take an approval from a password-only session. It also deletes an
 * authorization once its code is exchanged, so nothing ties an app session
 * to the approval that made it. So the portal keeps its own record, on the
 * user's `app_metadata` (only the service key writes it):
 *
 * - `approvals`: each approval made on the consent page, which needs a full
 *   two-factor sign-in. Used once, within a few minutes.
 * - `sessions`: app sessions that have claimed one.
 *
 * An app session claims an approval of its app when it is the first session
 * of that app to begin after it, within a few minutes. Both times come from
 * the database clock. The real app swaps its code as soon as the page sends
 * it back, so someone holding only the password would have to start a
 * session in that gap of a second or so. If they do, the real app is asked
 * to connect again.
 */

/** `app_metadata` key; only the service key can write app metadata. */
export const OAUTH_APPROVALS_KEY = 'pts_oauth_two_factor'

/** From approval to code exchange: the code lives 3 minutes; allow for slow clients. */
export const APPROVAL_WINDOW_MS = 5 * 60_000

/** Unclaimed approvals kept at once. */
export const MAX_APPROVALS = 10

/** App sessions kept at once (signed-out ones are pruned first). */
export const MAX_SESSIONS = 20

export type OAuthApproval = { clientId: string; at: string }

export type OAuthTwoFactorRecord = {
  approvals: OAuthApproval[]
  sessions: string[]
}

export type OAuthSession = { id: string; createdAt: Date }

export function readRecord(appMetadata: unknown): OAuthTwoFactorRecord {
  const raw = (appMetadata as Record<string, unknown> | null | undefined)?.[
    OAUTH_APPROVALS_KEY
  ] as Partial<Record<keyof OAuthTwoFactorRecord, unknown>> | undefined
  const approvals = Array.isArray(raw?.approvals)
    ? raw.approvals.filter(
        (entry): entry is OAuthApproval =>
          typeof entry?.clientId === 'string' && typeof entry?.at === 'string'
      )
    : []
  const sessions = Array.isArray(raw?.sessions)
    ? raw.sessions.filter((id): id is string => typeof id === 'string')
    : []
  return { approvals, sessions }
}

const fresh = (approval: OAuthApproval, now: Date) =>
  now.getTime() - Date.parse(approval.at) <= APPROVAL_WINDOW_MS

/** Adds an approval made on the consent page (at database time `now`), dropping stale ones. */
export function withApproval(
  record: OAuthTwoFactorRecord,
  clientId: string,
  now: Date
): OAuthTwoFactorRecord {
  return {
    ...record,
    approvals: [
      ...record.approvals.filter(approval => fresh(approval, now)),
      { clientId, at: now.toISOString() },
    ].slice(-MAX_APPROVALS),
  }
}

/**
 * The approval `session` claims: one of its app's whose first session after
 * it is this one, begun within the window. `appSessions` are the app's
 * sessions for this person. The window runs from the approval to the
 * session's start, so an app that makes its first request later still counts.
 */
export function approvalClaimedBy(
  record: OAuthTwoFactorRecord,
  clientId: string,
  session: OAuthSession,
  appSessions: OAuthSession[]
): OAuthApproval | null {
  const created = session.createdAt.getTime()
  for (const approval of record.approvals) {
    if (approval.clientId !== clientId) continue
    const from = Date.parse(approval.at)
    if (created < from || created > from + APPROVAL_WINDOW_MS) continue
    // Sessions that claimed an earlier approval don't count against it.
    const first = appSessions
      .filter(
        other =>
          other.createdAt.getTime() >= from &&
          !record.sessions.includes(other.id)
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0]
    if (first?.id === session.id) return approval
  }
  return null
}

/** The session claims its approval: it can't let in another. */
export function withClaimedSession(
  record: OAuthTwoFactorRecord,
  sessionId: string,
  claimed: OAuthApproval,
  liveSessions: (id: string) => boolean
): OAuthTwoFactorRecord {
  return {
    approvals: record.approvals.filter(approval => approval !== claimed),
    sessions: [
      ...record.sessions.filter(id => id !== sessionId && liveSessions(id)),
      sessionId,
    ].slice(-MAX_SESSIONS),
  }
}
