/**
 * The services a contract connects, each with one token. What each one
 * monitors comes from the monitored projects' own links (GitHub repos,
 * Vercel and Supabase projects) and, for PostHog, the projects set on the
 * contract. Adding a service means an entry here, a test in
 * service-tests.ts and a collector in the runner.
 */
export type MsService = 'VERCEL' | 'SUPABASE' | 'POSTHOG' | 'GITHUB'

export const MS_SERVICE_VALUES: readonly MsService[] = [
  'GITHUB',
  'VERCEL',
  'SUPABASE',
  'POSTHOG',
]

export const MS_SERVICES: Record<
  MsService,
  { label: string; monitors: string; token: string }
> = {
  GITHUB: {
    label: 'GitHub',
    monitors: 'Commits, pull requests and the security scan',
    token:
      'A fine-grained token with read access to the repositories: contents, pull requests and metadata.',
  },
  VERCEL: {
    label: 'Vercel',
    monitors: 'Deployments, build errors, firewall and team changes',
    token:
      'An access token scoped to the client’s team (Account settings → Tokens).',
  },
  SUPABASE: {
    label: 'Supabase',
    monitors: 'Logs, service health and security advisors',
    token:
      'A personal access token with access to the client’s organization (Account → Access tokens).',
  },
  POSTHOG: {
    label: 'PostHog',
    monitors: 'Traffic and app exceptions',
    token:
      'A personal API key with read access to the client’s projects (Settings → Personal API keys).',
  },
}

export const isMsService = (v: unknown): v is MsService =>
  (MS_SERVICE_VALUES as readonly unknown[]).includes(v)
