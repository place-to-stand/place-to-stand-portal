'use server'

import {
  isOwnTwoFactorChange,
  shouldSendTwoFactorNotice,
} from '@pts/server/two-factor-notice'

import { sendTwoFactorChangedEmail } from '@/lib/email/auth-emails'
import { getSupabaseServerClient } from '@/lib/supabase/server'

/**
 * Mails the signed-in person that they added or removed an authenticator
 * app. The browser makes the change (Supabase holds the apps), so the notice
 * has to be asked for; `shouldSendTwoFactorNotice` checks the ask. Failures
 * are logged only: the change already happened.
 */
// permission: public — mails only the signed-in session's own address, never one the caller names
export async function notifyTwoFactorChanged(change: unknown): Promise<void> {
  if (!isOwnTwoFactorChange(change)) return
  try {
    const {
      data: { user },
      error,
    } = await getSupabaseServerClient().auth.getUser()
    if (error || !user?.email) return
    if (!(await shouldSendTwoFactorNotice(user.id, change))) return
    await sendTwoFactorChangedEmail(user.email, change)
  } catch (cause) {
    console.error('Unable to send two-factor changed email', cause)
  }
}
