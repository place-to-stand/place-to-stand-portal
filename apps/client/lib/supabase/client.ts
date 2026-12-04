'use client'

import { useEffect, useState } from 'react'

import {
  googleSignInEnabled,
  supabaseBrowserClient,
} from '@pts/server/supabase-browser'

import { env } from '@/lib/env'

export function getSupabaseBrowserClient() {
  return supabaseBrowserClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
}

/**
 * True once Supabase confirms Google sign-in is on. Starts false, so on an
 * install without Google the button never appears rather than flashing.
 */
export function useGoogleSignIn(): boolean {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    let current = true
    void googleSignInEnabled(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ).then(value => {
      if (current) setEnabled(value)
    })
    return () => {
      current = false
    }
  }, [])

  return enabled
}
