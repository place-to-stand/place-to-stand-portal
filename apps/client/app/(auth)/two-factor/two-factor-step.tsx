'use client'

import { authLinkClass } from '@pts/portal-ui/auth-shell'
import type { SignInStep } from '@pts/db/two-factor'
import {
  TwoFactorCodeForm,
  TwoFactorSetupForm,
} from '@pts/portal-ui/two-factor-forms'

import { getSupabaseBrowserClient } from '@/lib/supabase/client'

import { notifyTwoFactorChanged } from '../_actions/auth-emails'

// A hard navigation, as after sign-in: the server must read the new session
// cookie (now aal2), and a client transition can keep the stale one.
const go = (path: string) => window.location.assign(path)

export function TwoFactorStep({
  step,
  next,
  issuer,
}: {
  step: SignInStep
  next: string
  issuer: string
}) {
  const mfa = getSupabaseBrowserClient().auth.mfa
  return step === 'code' ? (
    <TwoFactorCodeForm mfa={mfa} onDone={() => go(next)} />
  ) : (
    <TwoFactorSetupForm
      mfa={mfa}
      issuer={issuer}
      onDone={() => {
        // Before the navigation, which would cut the request off.
        void notifyTwoFactorChanged('added').finally(() => go(next))
      }}
    />
  )
}

export function TwoFactorSignOut() {
  return (
    <button
      type='button'
      className={authLinkClass}
      onClick={() => {
        void getSupabaseBrowserClient()
          .auth.signOut()
          .then(() => go('/sign-in'))
      }}
    >
      Sign out
    </button>
  )
}
