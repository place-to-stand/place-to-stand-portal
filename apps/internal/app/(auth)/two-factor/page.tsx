// permission: public — finishing sign-in (needs a session; the step decides what shows)
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { AuthShell, authLinkClass } from '@pts/portal-ui/auth-shell'

import { getBusinessIdentity } from '@/lib/business/identity'
import { getCurrentUser, getSignInStep } from '@/lib/auth/session'
import { safeRedirectPath } from '@/lib/auth/safe-redirect'

import { TwoFactorStep } from './two-factor-step'

export const metadata: Metadata = {
  title: 'Two-factor sign-in',
}

/**
 * The second step of signing in (`@pts/db/two-factor`): the code from an
 * authenticator app, or, for staff without one, setting one up. Every sign-in
 * path lands here before its target; with nothing owed it passes straight on.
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
    redirect((await getCurrentUser()) ? next : '/auth/sign-out')
  }

  const business = await getBusinessIdentity()

  return (
    <AuthShell
      wide={step === 'setup'}
      label='Internal Portal'
      title={step === 'code' ? 'Enter your code' : 'Set up two-factor sign-in'}
      description={
        step === 'code'
          ? 'Open your authenticator app and enter the 6-digit code it shows.'
          : 'Staff sign in with a code from an authenticator app as well as their password. It takes a minute, once.'
      }
      footer={
        // A GET that signs out: never prefetch it.
        <Link className={authLinkClass} href='/auth/sign-out' prefetch={false}>
          Sign out
        </Link>
      }
    >
      <TwoFactorStep
        step={step}
        next={next}
        issuer={business.name || 'Portal'}
      />
    </AuthShell>
  )
}
