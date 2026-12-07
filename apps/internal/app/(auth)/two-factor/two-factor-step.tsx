'use client'

import type { SignInStep } from '@pts/db/two-factor'
import {
  TwoFactorCodeForm,
  TwoFactorSetupForm,
} from '@pts/portal-ui/two-factor-forms'

import { getSupabaseBrowserClient } from '@/lib/supabase/client'

import { notifyTwoFactorChanged } from '../_actions/two-factor-notice'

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
  // The session cookie now says aal2: a full navigation so every server
  // render (and the proxy) reads the new one.
  const onDone = () => window.location.assign(next)

  return step === 'code' ? (
    <TwoFactorCodeForm mfa={mfa} onDone={onDone} />
  ) : (
    <TwoFactorSetupForm
      mfa={mfa}
      issuer={issuer}
      onDone={() => {
        // Before the navigation, which would cut the request off.
        void notifyTwoFactorChanged('added').finally(() => onDone())
      }}
    />
  )
}
