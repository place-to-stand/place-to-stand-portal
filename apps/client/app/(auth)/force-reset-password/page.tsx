import { redirect } from 'next/navigation'

import { getCurrentUser, getSignInStep } from '@/lib/auth/session'
import { twoFactorPath } from '@pts/db/two-factor'

import { ForceResetForm } from './force-reset-form'

// Reads the signed-in user, so it can never be prerendered at build time.
export const dynamic = 'force-dynamic'

export default async function ForceResetPasswordPage() {
  // The two-factor step comes first: Supabase refuses a password change
  // without the code once an app is set up.
  if (await getSignInStep()) {
    redirect(twoFactorPath('/force-reset-password'))
  }
  const user = await getCurrentUser()

  return <ForceResetForm email={user?.email ?? null} />
}
