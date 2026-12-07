import {
  DEFAULT_EMAIL_BRAND,
  renderEmail,
  type EmailBrand,
  type RenderedEmail,
} from '../layout'

/**
 * What happened to the account's authenticator apps: the person added one,
 * removed one, or an admin removed them all (a lost phone).
 */
export type TwoFactorChange = 'added' | 'removed' | 'reset'

export type TwoFactorChangedEmailArgs = {
  change: TwoFactorChange
  /** Where the account signs in, in words: "the client portal". */
  destination: string
  replyTo: string
  /** Sender identity; Place To Stand when left out. */
  brand?: EmailBrand
}

const COPY: Record<
  TwoFactorChange,
  { subject: string; heading: string; body: string }
> = {
  added: {
    subject: 'An authenticator app was added to your account',
    heading: 'Authenticator app added',
    body: "An authenticator app was just added to your account on {destination}. Its codes now work when you sign in. If that was you, there's nothing to do.",
  },
  removed: {
    subject: 'An authenticator app was removed from your account',
    heading: 'Authenticator app removed',
    body: "An authenticator app was just removed from your account on {destination}. Its codes no longer work when you sign in. If that was you, there's nothing to do.",
  },
  reset: {
    subject: 'Your authenticator apps were reset',
    heading: 'Authenticator apps reset',
    body: "An admin removed the authenticator apps from your account on {destination} and signed you out everywhere, usually because a phone was lost. Sign in with your password; if your account needs an app, you'll set up a new one then.",
  },
}

/**
 * Sent after an authenticator app is added or removed, once the change has
 * taken effect.
 *
 * Stands in for Supabase's stock `mfa_factor_enrolled` and
 * `mfa_factor_unenrolled` notices, which are off (`supabase/config.toml`).
 * Like the password notice it carries no link: if this wasn't them, the one
 * thing to do is write to a person.
 */
export function twoFactorChangedEmail({
  change,
  destination,
  replyTo,
  brand = DEFAULT_EMAIL_BRAND,
}: TwoFactorChangedEmailArgs): RenderedEmail {
  const copy = COPY[change]
  const body = copy.body.replace('{destination}', destination)
  return renderEmail(copy.subject, {
    preheader: body,
    label: 'Two-factor sign-in',
    heading: copy.heading,
    paragraphs: [body],
    footerLead: "If you didn't make this change, please contact us at",
    replyTo,
    brand,
  })
}
