import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { AuthShell } from '@pts/portal-ui/auth-shell'

import { getCurrentUser, getSignInStep } from '@/lib/auth/session'
import { safeRedirectPath } from '@/lib/auth/safe-redirect'
import { getBusiness } from '@/lib/business'

import { TwoFactorSignOut, TwoFactorStep } from './two-factor-step'

// Reads the session per request.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Authenticator code',
}

/**
 * The second step of signing in (`@pts/db/two-factor`): the code from an
 * authenticator app for anyone who set one up, or, for staff without one,
 * setting one up. With nothing owed it passes straight on.
 */
export default async function TwoFactorPage({
  searchParams,
}: PageProps<'/two-factor'>) {
  const params = (await searchParams) as { redirect?: string }
  const target = safeRedirectPath(params.redirect)
  // Never back here: that would loop once more for nothing.
  const next = target.startsWith('/two-factor') ? '/' : target

  const step = await getSignInStep()
  if (!step) {
    redirect((await getCurrentUser()) ? next : '/sign-in')
  }

  const business = await getBusiness()

  return (
    <AuthShell
      wide={step === 'setup'}
      label='Client Portal'
      title={
        step === 'code' ? 'Enter your code' : 'Set up an authenticator app'
      }
      description={
        step === 'code'
          ? 'Open your authenticator app and enter the 6-digit code it shows.'
          : 'Staff sign in with a code from an authenticator app as well as their password. It takes a minute, once.'
      }
      footer={<TwoFactorSignOut />}
    >
      <TwoFactorStep
        step={step}
        next={next}
        issuer={business.name || 'Portal'}
      />
    </AuthShell>
  )
}
