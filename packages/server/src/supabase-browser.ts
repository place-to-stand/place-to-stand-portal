'use client'

import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

/** The browser's Supabase client, one per page. */
export function supabaseBrowserClient(
  url: string,
  anonKey: string
): SupabaseClient {
  client ??= createBrowserClient(url, anonKey)
  return client
}

let googleSignIn: Promise<boolean> | null = null

/**
 * Whether the Supabase project has Google sign-in turned on, read from its
 * public auth settings once per page. An install that never set up Google
 * (Authentication → Sign In / Providers) answers false, and so does a failed
 * request: a Google button there could only fail.
 */
export function googleSignInEnabled(
  url: string,
  anonKey: string
): Promise<boolean> {
  googleSignIn ??= fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: anonKey },
  })
    .then(response => (response.ok ? response.json() : null))
    .then(
      (settings: { external?: { google?: boolean } } | null) =>
        settings?.external?.google === true
    )
    .catch(() => false)
  return googleSignIn
}
