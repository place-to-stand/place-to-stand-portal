import 'server-only'

import type { MsService } from './services'
import type { MsApp } from './types'

/**
 * Tests a token against what it will monitor: it must read every linked
 * target (repo, Vercel project, Supabase project, PostHog project), the
 * same reads the runner makes. Returns null when it passes, else why not.
 */

type Target = { name: string; url: string }

const TIMEOUT_MS = 10_000

function targetsOf(service: MsService, apps: readonly MsApp[]): Target[] {
  const all = apps.flatMap((a): Target[] => {
    switch (service) {
      case 'GITHUB':
        return a.repos.map(repo => ({
          name: repo,
          url: `https://api.github.com/repos/${repo}`,
        }))
      case 'VERCEL':
        return a.vercel.map(v => ({
          name: v.name,
          url: `https://api.vercel.com/v9/projects/${encodeURIComponent(v.id)}${
            v.teamId ? `?teamId=${encodeURIComponent(v.teamId)}` : ''
          }`,
        }))
      case 'SUPABASE':
        return a.supabase.map(s => ({
          name: s.name,
          url: `https://api.supabase.com/v1/projects/${encodeURIComponent(s.ref)}`,
        }))
      case 'POSTHOG':
        return a.posthog.map(p => ({
          name: p.name,
          url: `https://us.posthog.com/api/projects/${encodeURIComponent(p.id)}/`,
        }))
    }
  })
  return [...new Map(all.map(t => [t.url, t])).values()]
}

async function canRead(service: MsService, token: string, url: string) {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(service === 'GITHUB'
        ? {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
          }
        : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return res.status
}

const reason = (status: number) =>
  status === 401
    ? 'the token was rejected'
    : status === 403
      ? 'no access'
      : status === 404
        ? 'not found, or no access'
        : `error ${status}`

export async function testServiceToken(
  service: MsService,
  token: string,
  apps: readonly MsApp[]
): Promise<string | null> {
  const targets = targetsOf(service, apps)
  if (!targets.length) return 'No project links anything for this service.'
  const results = await Promise.all(
    targets.map(async t => {
      try {
        const status = await canRead(service, token, t.url)
        return status < 300 ? null : `${t.name}: ${reason(status)}`
      } catch {
        return `${t.name}: didn’t respond`
      }
    })
  )
  const failed = results.filter(r => r !== null)
  return failed.length ? `Can’t read ${failed.join('; ')}.` : null
}
