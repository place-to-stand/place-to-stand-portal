import 'server-only'

import { resendReader } from './resend-client'
import { testResendKey } from './resend-test'
import type { MsService } from './services'
import type { MsApp } from './types'

/**
 * Tests a token against what it will monitor: for every linked target
 * (repo, Vercel project, Supabase project, PostHog project; Resend domains
 * in resend-test.ts) it makes one
 * small read per permission the runner uses there, so a token that passes
 * has what a run needs. Returns null when it passes, else what's missing.
 * Keep the probes in step with the runner's collectors (src/collect in
 * pts-managed-services) and the settings in services.ts.
 */

type Probe = {
  /** The permission it proves, as the service's token form names it. */
  permission: string
  url: string
  init?: { method: 'POST'; body: string }
  /**
   * `auth`: only a refusal (401, 403) fails, for reads whose answer can be
   * an error about the request itself (a logs query) rather than access.
   */
  failOn?: 'any' | 'auth'
}

type Target = { name: string; probes: Probe[] }

const TIMEOUT_MS = 10_000

const gh = (repo: string, path = '') =>
  `https://api.github.com/repos/${repo}${path}`
const enc = encodeURIComponent

function targetsOf(service: MsService, apps: readonly MsApp[]): Target[] {
  const all = apps.flatMap((a): Target[] => {
    switch (service) {
      case 'GITHUB':
        return a.repos.map(repo => ({
          name: repo,
          probes: [
            { permission: 'Metadata', url: gh(repo) },
            { permission: 'Contents', url: gh(repo, '/commits?per_page=1') },
            { permission: 'Issues', url: gh(repo, '/issues?per_page=1') },
            { permission: 'Pull requests', url: gh(repo, '/pulls?per_page=1') },
          ],
        }))
      case 'VERCEL':
        return a.vercel.map(v => {
          const team = v.teamId ? `teamId=${enc(v.teamId)}` : ''
          return {
            name: v.name,
            probes: [
              {
                permission: 'Project',
                url: `https://api.vercel.com/v9/projects/${enc(v.id)}?${team}`,
              },
              {
                permission: 'Deployments',
                url: `https://api.vercel.com/v6/deployments?projectId=${enc(v.id)}&limit=1&${team}`,
              },
            ],
          }
        })
      case 'SUPABASE':
        return a.supabase.map(s => {
          const base = `https://api.supabase.com/v1/projects/${enc(s.ref)}`
          const logs = new URLSearchParams({ sql: 'select 1 as ok' })
          return {
            name: s.name,
            probes: [
              {
                permission: 'Project settings',
                url: `${base}/health?services=db`,
              },
              {
                permission: 'Logs',
                url: `${base}/analytics/endpoints/logs?${logs}`,
                failOn: 'auth',
              },
              { permission: 'Advisors', url: `${base}/advisors/security` },
            ],
          }
        })
      case 'POSTHOG':
        return a.posthog.map(p => {
          const base = `https://us.posthog.com/api/projects/${enc(p.id)}`
          return {
            name: p.name,
            probes: [
              { permission: 'Project', url: `${base}/` },
              {
                permission: 'Query',
                url: `${base}/query/`,
                init: {
                  method: 'POST',
                  body: JSON.stringify({
                    query: { kind: 'HogQLQuery', query: 'select 1' },
                  }),
                },
              },
            ],
          }
        })
      case 'RESEND':
        // Tested through the read-only client instead (resend-test.ts).
        return []
    }
  })
  return [...new Map(all.map(t => [t.name, t])).values()]
}

async function statusOf(service: MsService, token: string, probe: Probe) {
  const res = await fetch(probe.url, {
    method: probe.init?.method ?? 'GET',
    body: probe.init?.body,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(probe.init ? { 'Content-Type': 'application/json' } : {}),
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

const failed = (status: number, failOn: Probe['failOn'] = 'any') =>
  failOn === 'auth' ? status === 401 || status === 403 : status >= 300

/** One target's result: null when every probe passed. */
async function checkTarget(service: MsService, token: string, t: Target) {
  const results = await Promise.all(
    t.probes.map(async probe => {
      try {
        const status = await statusOf(service, token, probe)
        return failed(status, probe.failOn) ? { probe, status } : null
      } catch {
        return { probe, status: 0 }
      }
    })
  )
  const misses = results.filter(r => r !== null)
  if (!misses.length) return null
  if (misses.some(m => m.status === 401)) {
    return `${t.name}: the token was rejected`
  }
  if (misses.length === t.probes.length) {
    return misses.every(m => m.status === 0)
      ? `${t.name}: didn’t respond`
      : `${t.name}: no access`
  }
  return `${t.name}: missing ${misses.map(m => m.probe.permission).join(', ')}`
}

export async function testServiceToken(
  service: MsService,
  token: string,
  apps: readonly MsApp[]
): Promise<string | null> {
  // Resend's key has Full access: it is only ever used through the
  // read-only client, never the generic probes below.
  if (service === 'RESEND') {
    const domains = [
      ...new Set(apps.flatMap(a => a.resend.map(d => d.name.toLowerCase()))),
    ]
    return testResendKey(resendReader(token), domains)
  }
  const targets = targetsOf(service, apps)
  if (!targets.length) return 'No project links anything for this service.'
  const results = await Promise.all(
    targets.map(t => checkTarget(service, token, t))
  )
  const problems = results.filter(r => r !== null)
  return problems.length ? `Can’t read ${problems.join('; ')}.` : null
}
