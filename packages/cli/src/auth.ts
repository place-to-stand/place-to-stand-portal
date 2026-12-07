import {
  createClient,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js'

import { ApiError, fetchPortalMeta } from './api.js'
import { writeCredentials, type StoredCredentials } from './config.js'
import { promptLine } from './prompt.js'

/**
 * Authentication happens directly against Supabase rather than through the
 * portal: the portal never sees the password, and token refresh is Supabase's
 * problem rather than something we reimplement. The portal only ever receives
 * the resulting access token as a bearer credential.
 */
async function createSupabaseClient(apiUrl: string): Promise<SupabaseClient> {
  const meta = await fetchPortalMeta(apiUrl)

  return createClient(meta.supabaseUrl, meta.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function signIn(
  apiUrl: string,
  email: string,
  password: string
): Promise<StoredCredentials> {
  const supabase = await createSupabaseClient(apiUrl)
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    throw new ApiError(error.message, error.status ?? 401)
  }

  if (!data.session) {
    throw new ApiError('Sign-in did not return a session.', 401)
  }

  const session = await completeTwoFactor(supabase, data.session)
  const credentials: StoredCredentials = {
    email,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
  }

  await writeCredentials(apiUrl, credentials)

  return credentials
}

const CODE_ATTEMPTS = 3

/**
 * The second step of signing in, for someone with an authenticator app: the
 * portal refuses a token from a password (or a browser sign-in) alone. Asks
 * for the code and returns the upgraded session; with no app set up, returns
 * the session as it is.
 */
export async function completeTwoFactor(
  supabase: SupabaseClient,
  session: Session
): Promise<Session> {
  const apps = (session.user.factors ?? []).filter(
    factor => factor.factor_type === 'totp' && factor.status === 'verified'
  )
  if (!apps.length) return session

  for (let attempt = 1; attempt <= CODE_ATTEMPTS; attempt += 1) {
    const code = (
      await promptLine('Code from your authenticator app: ')
    ).replace(/\D/g, '')

    // Any of their apps will do: try each.
    for (const app of apps) {
      const { data, error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: app.id,
        code,
      })
      if (!error && data) {
        const { data: current } = await supabase.auth.getSession()
        if (current.session) return current.session
      }
    }

    if (attempt < CODE_ATTEMPTS) {
      process.stderr.write('That code didn’t work. Try the newest one.\n')
    }
  }

  throw new ApiError('That code didn’t work. Run `pts login` again.', 401)
}

/**
 * Exchange a stored refresh token for a fresh access token. Returns null when
 * the refresh token itself has expired or been revoked — the caller should
 * then ask the user to sign in again rather than retrying.
 */
export async function refreshCredentials(
  apiUrl: string,
  credentials: StoredCredentials
): Promise<StoredCredentials | null> {
  const supabase = await createSupabaseClient(apiUrl)
  const { data, error } = await supabase.auth.refreshSession({
    refresh_token: credentials.refreshToken,
  })

  if (error || !data.session) {
    return null
  }

  const refreshed: StoredCredentials = {
    email: credentials.email,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
  }

  await writeCredentials(apiUrl, refreshed)

  return refreshed
}
