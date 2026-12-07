import 'server-only'

import {
  renderAuthEmail,
  type AuthEmail,
  type PortalName,
  type TwoFactorChange,
} from '@pts/email'

import { getEmailSender } from '@/lib/business/identity'
import { sendEmail } from '@/lib/email/send'

/** Which portal the link opens: an admin can reset a client's password here. */
type AuthEmailPortal = PortalName

export async function sendPasswordResetEmail(
  to: string,
  actionLink: string,
  portal: AuthEmailPortal = 'internal'
) {
  await deliver(to, { kind: 'password-reset', actionLink }, portal)
}

export async function sendMagicLinkEmail(to: string, actionLink: string) {
  await deliver(to, { kind: 'magic-link', actionLink })
}

/**
 * Confirms a password change that has already happened.
 *
 * Replaces Supabase's own `password_changed` notification, which is disabled so
 * the two can't both land. Every path that changes a password is responsible for
 * calling this — see `supabase/config.toml`.
 */
export async function sendPasswordChangedEmail(to: string) {
  await deliver(to, { kind: 'password-changed' })
}

/**
 * Confirms a change to the account's authenticator apps that has already
 * happened. Replaces Supabase's `mfa_factor_enrolled` / `mfa_factor_unenrolled`
 * notices, which are off (`supabase/config.toml`); sent only by
 * `lib/security-notices/send.ts`. `portal` is where the account signs in:
 * the notices of both portals go out from here.
 */
export async function sendTwoFactorChangedEmail(
  to: string,
  change: TwoFactorChange,
  portal: AuthEmailPortal,
  idempotencyKey: string
) {
  await deliver(
    to,
    { kind: 'two-factor-changed', change },
    portal,
    idempotencyKey
  )
}

async function deliver(
  to: string,
  auth: AuthEmail,
  portal: PortalName = 'internal',
  idempotencyKey?: string
) {
  const { from, replyTo, brand } = await getEmailSender()
  const email = renderAuthEmail(auth, portal, replyTo, brand)
  await sendEmail({ from, to, replyTo, email, idempotencyKey })
}
