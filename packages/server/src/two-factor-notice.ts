import 'server-only'

import { addedTwoFactorRecently } from '@pts/db/two-factor'

import { db } from './db'
import { allowSecurityNotice } from './throttle'

/** A change a signed-in person makes to their own authenticator apps. */
export type OwnTwoFactorChange = 'added' | 'removed'

export const isOwnTwoFactorChange = (
  value: unknown
): value is OwnTwoFactorChange => value === 'added' || value === 'removed'

/**
 * Whether to mail a signed-in person about a change to their own apps.
 *
 * The browser makes the change (Supabase holds the apps) and then asks for
 * the notice, so the ask is checked: "added" needs an app verified in the
 * last ten minutes, and every notice is throttled per person. The recipient
 * is always the session's own address, never one the caller names.
 */
export async function shouldSendTwoFactorNotice(
  userId: string,
  change: OwnTwoFactorChange
): Promise<boolean> {
  if (change === 'added' && !(await addedTwoFactorRecently(db, userId))) {
    return false
  }
  return allowSecurityNotice(userId)
}
