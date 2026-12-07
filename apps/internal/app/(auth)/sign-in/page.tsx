// permission: public — signing in
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { AuthShell } from '@pts/portal-ui/auth-shell'

import { getCurrentUser, getSignInStep } from '@/lib/auth/session'
import { twoFactorPath } from '@pts/db/two-factor'
import { serverEnv } from '@/lib/env.server'
import { safeRedirectPath } from '@/lib/auth/safe-redirect'

import { ClientPortalNotice } from './client-portal-notice'
import { SignInForm } from './sign-in-form'

export const metadata: Metadata = {
  title: 'Sign in',
}

export default async function SignInPage({
  searchParams,
}: PageProps<'/sign-in'>) {
  const user = await getCurrentUser()
  if (user) {
    redirect('/')
  }

  const resolvedSearchParams = (await searchParams) as {
    redirect?: string
    notice?: string
  }
  const redirectTo = resolvedSearchParams?.redirect

  // Signed in but owing a two-factor step: finish that, not a new sign-in.
  if (await getSignInStep()) {
    redirect(twoFactorPath(safeRedirectPath(redirectTo)))
  }
  const showClientPortalNotice =
    resolvedSearchParams?.notice === 'client-portal'

  return (
    <AuthShell
      label='Internal Portal'
      title='Welcome back'
      description='Sign in with your work email to manage your projects.'
    >
      {showClientPortalNotice ? (
        <ClientPortalNotice clientPortalUrl={serverEnv.CLIENT_PORTAL_URL} />
      ) : null}
      <SignInForm redirectTo={redirectTo} />
    </AuthShell>
  )
}
