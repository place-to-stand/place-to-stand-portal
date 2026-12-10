'use server'

import { z } from 'zod'

import { requireCrmUser } from '@/lib/auth/session'
import { logActivity } from '@/lib/activity/logger'
import { userPasswordChangedEvent } from '@/lib/activity/events'
import { sendPasswordChangedEmail } from '@/lib/email/auth-emails'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import { newPasswordPairSchema } from '@/lib/auth/password'
import { clearMustResetPassword } from '@/lib/auth/must-reset-password'

const schema = newPasswordPairSchema

type CompletePasswordResetInput = z.infer<typeof schema>

type CompletePasswordResetResult = {
  error?: string
}

export async function completePasswordReset(
  input: CompletePasswordResetInput
): Promise<CompletePasswordResetResult> {
  // Any internal-portal user resets their own password here. requireUser() is
  // admin-only and would bounce a SALES user to their home page mid-reset.
  const user = await requireCrmUser()
  const parsed = schema.safeParse(input)

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? 'Invalid password reset payload.',
    }
  }

  const { password } = parsed.data
  const supabase = getSupabaseServerClient()

  const {
    data: { user: authUser },
    error: authLookupError,
  } = await supabase.auth.getUser()

  if (authLookupError || !authUser) {
    console.error(
      'Failed to load auth user for password reset',
      authLookupError
    )
    return {
      error:
        authLookupError?.message ??
        'Unable to verify your session. Please sign in again.',
    }
  }

  const { error: authError } = await supabase.auth.updateUser({ password })

  if (authError) {
    console.error('Failed to update password', authError)
    return { error: authError.message }
  }

  // The proxy reads the flag from the session's token, so refresh it once the
  // flag is gone or the next page would send them back here.
  try {
    await clearMustResetPassword(authUser.id)
    await supabase.auth.refreshSession()
  } catch (error) {
    console.error('Failed to clear the password reset flag', error)
    return { error: 'Your password changed, but we hit a snag. Sign in again.' }
  }

  const event = userPasswordChangedEvent({
    fullName: user.full_name ?? user.email,
    context: 'reset',
  })

  await logActivity({
    actorId: user.id,
    actorRole: user.role,
    verb: event.verb,
    summary: event.summary,
    targetType: 'USER',
    targetId: user.id,
    metadata: event.metadata,
  })

  // The password has already changed by this point, so a mail failure must not
  // read as a failed reset — it is logged and swallowed rather than returned.
  if (authUser.email) {
    try {
      await sendPasswordChangedEmail(authUser.email)
    } catch (error) {
      console.error('Failed to send password changed email', error)
    }
  }

  return {}
}
