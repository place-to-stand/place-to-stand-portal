import 'server-only'

import {
  twoFactorChangedEmail,
  type EmailBrand,
  type RenderedEmail,
} from '@pts/email'

import type { EmailTemplateEntry, EmailTemplateVariant } from './catalog'

/**
 * Reference → Emails entries for the authenticator app notices that stand in
 * for Supabase's own.
 */
export function buildSecurityEmailEntries({
  from,
  replyTo,
  brand,
  authVariants,
  delivery,
}: {
  from: string
  replyTo: string
  brand: EmailBrand
  /** The internal and client copy of a sign-in email. */
  authVariants: (
    render: (destination: string, origin: string) => RenderedEmail
  ) => EmailTemplateVariant[]
  delivery: { internal: string; both: string }
}): EmailTemplateEntry[] {
  return [
    {
      id: 'two-factor-added',
      overview: 'Sent after someone adds an authenticator app.',
      group: 'accounts',
      status: 'active',
      name: 'Authenticator app added',
      description:
        'Confirms an authenticator app was added to the account. Carries no link on purpose. Supabase’s own notice is off so only one message lands.',
      triggers: [
        'Setting up a first app when signing in',
        'Admin: Account → Security → Add app. Client: Security → Add app',
      ],
      recipient: 'The signed-in user’s email',
      from,
      replyTo,
      delivery: delivery.both,
      attachments: null,
      source: 'packages/email/src/templates/two-factor-changed.ts',
      variants: authVariants(destination =>
        twoFactorChangedEmail({ change: 'added', destination, replyTo, brand })
      ),
    },
    {
      id: 'two-factor-removed',
      overview: 'Sent after someone removes one of their authenticator apps.',
      group: 'accounts',
      status: 'active',
      name: 'Authenticator app removed',
      description:
        'Confirms an authenticator app was removed from the account. Carries no link on purpose. Supabase’s own notice is off so only one message lands.',
      triggers: [
        'Admin: Account → Security → Remove. Client: Security → Remove',
      ],
      recipient: 'The signed-in user’s email',
      from,
      replyTo,
      delivery: delivery.both,
      attachments: null,
      source: 'packages/email/src/templates/two-factor-changed.ts',
      variants: authVariants(destination =>
        twoFactorChangedEmail({
          change: 'removed',
          destination,
          replyTo,
          brand,
        })
      ),
    },
    {
      id: 'two-factor-reset',
      overview: 'Sent when an admin resets someone’s authenticator apps.',
      group: 'accounts',
      status: 'active',
      name: 'Authenticator apps reset',
      description:
        'Tells the person an admin removed their authenticator apps (a lost phone) and signed them out everywhere. Carries no link on purpose.',
      triggers: ['Reset two-factor sign-in on a person’s sheet'],
      recipient: 'The person’s sign-in email',
      from,
      replyTo,
      delivery: delivery.internal,
      attachments: null,
      source: 'packages/email/src/templates/two-factor-changed.ts',
      variants: authVariants(destination =>
        twoFactorChangedEmail({ change: 'reset', destination, replyTo, brand })
      ),
    },
  ]
}
