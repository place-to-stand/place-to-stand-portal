import 'server-only'

import { getSupabaseServiceClient } from '@/lib/supabase/service'

/**
 * "Set a new password before anything else": set when an admin creates or
 * takes over a sign-in. It lives in app_metadata, which only the service role
 * can write; user_metadata is writable by the user themselves, so a flag there
 * could be cleared without ever changing the password.
 */
export const mustResetPassword = (
  user: { app_metadata?: Record<string, unknown> } | null | undefined
): boolean => user?.app_metadata?.must_reset_password === true

/** Clears the flag once the user has set their own password. */
export async function clearMustResetPassword(userId: string): Promise<void> {
  const { error } = await getSupabaseServiceClient().auth.admin.updateUserById(
    userId,
    { app_metadata: { must_reset_password: false } }
  )
  if (error) throw error
}
