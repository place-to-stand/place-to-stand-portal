// permission: public — part of sign-in
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { AuthShell } from '@pts/portal-ui/auth-shell'

import { getSupabaseServerClient } from '@/lib/supabase/server'
import { getSignInStep } from '@/lib/auth/session'
import { twoFactorPath } from '@pts/db/two-factor'

import { PasswordResetForm } from './force-reset-form'
import { mustResetPassword } from '@/lib/auth/must-reset-password'

export const metadata: Metadata = {
  title: 'Update password',
}

export default async function ForceResetPasswordPage({
  searchParams,
}: PageProps<'/force-reset-password'>) {
  const supabase = getSupabaseServerClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect('/sign-in')
  }

  const mustReset = mustResetPassword(user)

  if (!mustReset) {
    redirect('/')
  }

  const resolvedSearchParams = (await searchParams) as { redirect?: string }
  const redirectTo = resolvedSearchParams?.redirect

  // The two-factor step comes first: Supabase refuses a password change
  // without the code once an app is set up, and the save needs a session
  // that counts.
  if (await getSignInStep()) {
    redirect(twoFactorPath('/force-reset-password'))
  }

  return (
    <AuthShell
      wide
      label='Internal Portal'
      title='Create a new password'
      description='For security, you need to update your password before accessing the portal.'
    >
      <PasswordResetForm redirectTo={redirectTo} email={user.email} />
    </AuthShell>
  )
}
