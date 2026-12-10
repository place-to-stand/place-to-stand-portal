'use server'
// permission: public — clears the signed-in client's own flag

import { requireClientUser } from '@/lib/auth/session'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import { getSupabaseServiceClient } from '@/lib/supabase/service'

/**
 * Marks the sign-in method as chosen. Every option calls this: leaving the
 * flag set would strand passwordless clients on this step forever. The flag
 * lives in app_metadata, which only the service role can write, so it is
 * cleared here rather than from the browser.
 */
export async function clearMustResetPassword(): Promise<void> {
  await requireClientUser()
  const {
    data: { user },
  } = await getSupabaseServerClient().auth.getUser()
  if (!user) throw new Error('Not signed in.')

  const { error } = await getSupabaseServiceClient().auth.admin.updateUserById(
    user.id,
    { app_metadata: { must_reset_password: false } }
  )
  if (error) throw error
}
