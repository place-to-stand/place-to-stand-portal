'use client'

import { useCallback, useState } from 'react'

/**
 * Two-factor sign-in with an authenticator app (TOTP), for both portals.
 * The rule for who must use it lives in `@pts/db/two-factor`; this is the
 * part a person sees: setting an app up and entering its code.
 *
 * Takes the browser Supabase client's `auth.mfa`. Typed as the few calls
 * used here so this package doesn't depend on supabase-js.
 */

type MfaError = { message: string; code?: string; status?: number } | null

type MfaFactor = {
  id: string
  friendly_name?: string
  factor_type: string
  status: string
  created_at: string
}

export type MfaClient = {
  listFactors(): Promise<{
    data: { all: MfaFactor[] } | null
    error: MfaError
  }>
  enroll(params: {
    factorType: 'totp'
    friendlyName?: string
    issuer?: string
  }): Promise<{
    data: { id: string; totp: { qr_code: string; secret: string } } | null
    error: MfaError
  }>
  challengeAndVerify(params: {
    factorId: string
    code: string
  }): Promise<{ error: MfaError }>
  unenroll(params: { factorId: string }): Promise<{ error: MfaError }>
}

/** An authenticator app someone has set up. */
export type TwoFactorApp = {
  id: string
  name: string
  createdAt: string
}

export const TWO_FACTOR_CODE_LENGTH = 6

/** Digits only: apps show codes as "123 456", and people paste them so. */
export const cleanTwoFactorCode = (value: string) =>
  value.replace(/\D/g, '').slice(0, TWO_FACTOR_CODE_LENGTH)

function codeErrorMessage(error: NonNullable<MfaError>): string {
  if (error.status === 429 || error.code === 'over_request_rate_limit') {
    return 'Too many tries. Wait a minute, then try again.'
  }
  if (error.code === 'mfa_verification_failed' || error.status === 422) {
    return 'That code didn’t work. Enter the newest code from your app.'
  }
  return 'Something went wrong. Try again.'
}

const isTotp = (factor: MfaFactor) => factor.factor_type === 'totp'

/** The verified authenticator apps on the signed-in account, oldest first. */
export async function listTwoFactorApps(
  mfa: MfaClient
): Promise<TwoFactorApp[]> {
  const { data, error } = await mfa.listFactors()
  if (error) throw new Error(error.message)
  return (data?.all ?? [])
    .filter(factor => isTotp(factor) && factor.status === 'verified')
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(factor => ({
      id: factor.id,
      name: factor.friendly_name || 'Authenticator app',
      createdAt: factor.created_at,
    }))
}

/**
 * Check a code against every app the account has, so it doesn't matter which
 * one the person opened. Null when it worked (the session is now `aal2`),
 * else what to tell them.
 */
export async function verifyTwoFactorCode(
  mfa: MfaClient,
  rawCode: string
): Promise<string | null> {
  const code = cleanTwoFactorCode(rawCode)
  if (code.length !== TWO_FACTOR_CODE_LENGTH) {
    return `Enter the ${TWO_FACTOR_CODE_LENGTH}-digit code from your app.`
  }
  let apps: TwoFactorApp[]
  try {
    apps = await listTwoFactorApps(mfa)
  } catch {
    return 'Something went wrong. Try again.'
  }
  if (!apps.length) return 'No authenticator app is set up on this account.'

  let lastError: NonNullable<MfaError> | null = null
  for (const app of apps) {
    const { error } = await mfa.challengeAndVerify({ factorId: app.id, code })
    if (!error) return null
    lastError = error
    if (error.status === 429) break
  }
  return lastError ? codeErrorMessage(lastError) : null
}

type Pending = { factorId: string; qrCode: string; secret: string }

/**
 * Setting up a new authenticator app: `start` makes a new secret (dropping
 * any half-finished one), `confirm` checks the first code, which turns the
 * app on and makes the session `aal2`.
 */
export function useTwoFactorSetup(mfa: MfaClient, issuer: string) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const start = useCallback(async () => {
    setBusy(true)
    setError(null)
    setPending(null)
    try {
      const { data, error: listError } = await mfa.listFactors()
      if (listError) throw new Error(listError.message)
      const factors = (data?.all ?? []).filter(isTotp)
      // A secret shown but never confirmed is useless and holds its name.
      for (const factor of factors.filter(f => f.status !== 'verified')) {
        await mfa.unenroll({ factorId: factor.id })
      }
      const taken = new Set(
        factors
          .filter(f => f.status === 'verified')
          .map(f => f.friendly_name ?? '')
      )
      let friendlyName = 'Authenticator app'
      for (let n = 2; taken.has(friendlyName); n += 1) {
        friendlyName = `Authenticator app ${n}`
      }
      const enrolled = await mfa.enroll({
        factorType: 'totp',
        friendlyName,
        issuer,
      })
      if (enrolled.error || !enrolled.data) {
        throw new Error(enrolled.error?.message ?? 'No secret returned')
      }
      setPending({
        factorId: enrolled.data.id,
        qrCode: enrolled.data.totp.qr_code,
        secret: enrolled.data.totp.secret,
      })
    } catch (cause) {
      console.error('Two-factor setup failed to start', cause)
      setError('Couldn’t start setup. Reload the page and try again.')
    } finally {
      setBusy(false)
    }
  }, [mfa, issuer])

  const confirm = useCallback(
    async (rawCode: string): Promise<boolean> => {
      if (!pending) return false
      const code = cleanTwoFactorCode(rawCode)
      if (code.length !== TWO_FACTOR_CODE_LENGTH) {
        setError(
          `Enter the ${TWO_FACTOR_CODE_LENGTH}-digit code from your app.`
        )
        return false
      }
      setBusy(true)
      setError(null)
      const { error: verifyError } = await mfa.challengeAndVerify({
        factorId: pending.factorId,
        code,
      })
      setBusy(false)
      if (verifyError) {
        setError(codeErrorMessage(verifyError))
        return false
      }
      setPending(null)
      return true
    },
    [mfa, pending]
  )

  return { pending, error, busy, start, confirm }
}

/** The QR code Supabase draws (an SVG data URI), on white so any app can read it. */
export function TwoFactorQrCode({ src }: { src: string }) {
  return (
    <div className='mx-auto w-fit bg-white p-3'>
      <img
        src={src}
        alt='QR code for your authenticator app'
        width={176}
        height={176}
      />
    </div>
  )
}

/** The secret, grouped in fours, for typing into an app by hand. */
export const formatTwoFactorSecret = (secret: string) =>
  secret.replace(/(.{4})/g, '$1 ').trim()
