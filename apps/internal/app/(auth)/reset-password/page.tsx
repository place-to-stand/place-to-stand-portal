// permission: public — part of sign-in
import type { Metadata } from 'next'
import Link from 'next/link'

import {
  AuthShell,
  authErrorClass,
  authLinkClass,
} from '@pts/portal-ui/auth-shell'

import { getSupabaseServerClient } from '@/lib/supabase/server'
import { getSignInStep } from '@/lib/auth/session'
import { twoFactorPath } from '@pts/db/two-factor'
import { redirect } from 'next/navigation'

import { PasswordResetForm } from '../force-reset-password/force-reset-form'

export const metadata: Metadata = {
  title: 'Set new password',
}

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<'/reset-password'>) {
  const supabase = getSupabaseServerClient()
  const resolvedSearchParams = (await searchParams) as {
    code?: string
    error?: string
    error_description?: string
    redirect?: string
  }
  const redirectTo = resolvedSearchParams?.redirect
  let errorMessage: string | null = null

  if (resolvedSearchParams?.error_description) {
    errorMessage = resolvedSearchParams.error_description
  }

  if (resolvedSearchParams?.code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(
      resolvedSearchParams.code
    )

    if (exchangeError) {
      console.error('Failed to exchange password recovery code', exchangeError)
      errorMessage = 'This password reset link is invalid or has expired.'
    }
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) {
    console.error('Failed to resolve user during password recovery', error)
    errorMessage =
      "We couldn't verify your session. Please request a new reset link."
  }

  // The two-factor step comes first: Supabase refuses a password change
  // without the code once an app is set up, and the save needs a session
  // that counts.
  if (user && (await getSignInStep())) {
    const back = redirectTo
      ? `/reset-password?redirect=${encodeURIComponent(redirectTo)}`
      : '/reset-password'
    redirect(twoFactorPath(back))
  }

  if (!user) {
    return (
      <AuthShell
        label='Internal Portal'
        title='Reset link not valid'
        description={
          errorMessage ??
          "We couldn't verify that link. It may have expired or already been used."
        }
        footer={
          <Link href='/forgot-password' className={authLinkClass}>
            Request a new reset link
          </Link>
        }
      >
        {null}
      </AuthShell>
    )
  }

  return (
    <AuthShell
      wide
      label='Internal Portal'
      title='Create a new password'
      description='Choose a strong password to keep your sign-in secure.'
    >
      {errorMessage ? <p className={authErrorClass}>{errorMessage}</p> : null}
      <PasswordResetForm redirectTo={redirectTo} email={user.email} />
    </AuthShell>
  )
}
