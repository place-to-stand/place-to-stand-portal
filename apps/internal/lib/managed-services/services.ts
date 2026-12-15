/**
 * The services a contract connects, each with one token. What each one
 * monitors comes from the monitored projects' own links (GitHub repos,
 * Vercel and Supabase projects) and, for PostHog and Resend, the projects
 * and sending domains set on the contract. Adding a service means an entry
 * here, a test in service-tests.ts and a collector in the runner.
 */
export type MsService = 'VERCEL' | 'SUPABASE' | 'POSTHOG' | 'GITHUB' | 'RESEND'

/**
 * How long a token lives: they're replaced every 90 days, as part of the
 * service. Setup shows each one's replace-by date.
 */
export const MS_TOKEN_LIFETIME_DAYS = 90

export const MS_SERVICE_VALUES: readonly MsService[] = [
  'GITHUB',
  'VERCEL',
  'SUPABASE',
  'POSTHOG',
  'RESEND',
]

/** One setting on the service's token form, as the form names it. */
export type MsTokenSetting = {
  label: string
  value: string
  /** Permissions or scopes to tick, shown as chips after the value. */
  chips?: string[]
}

export type MsServiceMeta = {
  label: string
  monitors: string
  /** What kind of token, in a line. */
  token: string
  /** Where the token is created. */
  createUrl: string
  /** What to set on the token form. */
  settings: MsTokenSetting[]
  /** A limit of the service's tokens worth knowing, if any. */
  note?: string
}

/**
 * The settings ask for what the runner reads (src/collect in
 * pts-managed-services) and what the portal's test reads
 * (service-tests.ts): nothing more.
 */
export const MS_SERVICES: Record<MsService, MsServiceMeta> = {
  GITHUB: {
    label: 'GitHub',
    monitors: 'Commits, pull requests and the security scan',
    token: 'A fine-grained personal access token.',
    createUrl: 'https://github.com/settings/personal-access-tokens/new',
    settings: [
      {
        label: 'Resource owner',
        value: 'The organization (or user) that owns the repos',
      },
      {
        label: 'Repository access',
        value: 'Only select repositories: the monitored ones',
      },
      {
        label: 'Permissions',
        value: 'Read-only',
        chips: ['Contents', 'Issues', 'Pull requests'],
      },
      { label: 'Expiration', value: `${MS_TOKEN_LIFETIME_DAYS} days` },
    ],
    note: 'GitHub adds Metadata (read-only) on its own.',
  },
  VERCEL: {
    label: 'Vercel',
    monitors: 'Deployments, build errors, firewall and team changes',
    token: 'An access token.',
    createUrl: 'https://vercel.com/account/settings/tokens',
    settings: [
      {
        label: 'Scope',
        value: 'The team that owns the projects, not Full Account',
      },
      { label: 'Expiration', value: `${MS_TOKEN_LIFETIME_DAYS} days` },
    ],
    note: 'Vercel tokens can’t be made read-only: the scope is the only limit.',
  },
  SUPABASE: {
    label: 'Supabase',
    monitors: 'Logs, service health and security advisors',
    token: 'A scoped personal access token.',
    createUrl: 'https://supabase.com/dashboard/account/tokens',
    settings: [
      {
        label: 'Projects',
        value: 'Only the monitored projects',
      },
      {
        label: 'Permissions',
        value: 'Read only',
        chips: ['Project settings', 'Logs', 'Advisors'],
      },
      { label: 'Expiration', value: `${MS_TOKEN_LIFETIME_DAYS} days` },
    ],
    note: 'Not a legacy token: those reach every organization and project you belong to.',
  },
  POSTHOG: {
    label: 'PostHog',
    monitors: 'Traffic and app exceptions',
    token: 'A personal API key.',
    createUrl: 'https://us.posthog.com/settings/user-api-keys',
    settings: [
      {
        label: 'Access',
        value: 'Only the PostHog projects set on this contract',
      },
      { label: 'Scopes', value: 'Read', chips: ['Project', 'Query'] },
      { label: 'Expiration', value: `${MS_TOKEN_LIFETIME_DAYS} days` },
    ],
  },
  RESEND: {
    label: 'Resend',
    monitors:
      'Failed and bounced emails, sending domains, spam complaints and delays',
    token: 'An API key with Full access.',
    createUrl: 'https://resend.com/api-keys',
    settings: [
      {
        label: 'Permission',
        value:
          'Full access: Sending access can’t read emails or domains. The portal and the runner only ever read with it.',
        chips: ['Full access'],
      },
      { label: 'Domain', value: 'All domains (only Sending access has one)' },
      {
        label: 'Expiration',
        value: `Resend keys don’t expire: replace it every ${MS_TOKEN_LIFETIME_DAYS} days`,
      },
    ],
    note: 'The portal and the runner send every Resend call through a client that allows only reads (GET on emails and domains) and refuses anything else before it reaches Resend. The domains to watch are set on each project.',
  },
}

export const isMsService = (v: unknown): v is MsService =>
  (MS_SERVICE_VALUES as readonly unknown[]).includes(v)
