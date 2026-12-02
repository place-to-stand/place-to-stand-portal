import 'server-only'

import { and, eq, isNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import { companies, managedServiceConfigs } from '@/lib/db/schema'
import { sealTokens } from '@/lib/managed-services/seal'
import type { RunnerClient } from '@/lib/managed-services/runner'
import type { MsApp } from '@/lib/managed-services/types'

import { listAppsForCompanies } from './clients'
import { readContractTokens } from './connections'
import { reviewPolicyOf } from './contracts'

const unique = <T>(items: T[], key: (t: T) => string) => [
  ...new Map(items.map(t => [key(t), t])).values(),
]

/** The runner's client profile (its src/clients.ts ClientProfile). */
function profileOf(
  name: string,
  apps: MsApp[],
  config: { models: unknown; reviewPolicy: unknown; knownNoise: unknown }
) {
  const vercel = unique(
    apps.flatMap(a => a.vercel),
    v => v.id
  )
  const supabase = unique(
    apps.flatMap(a => a.supabase),
    s => s.ref
  )
  const posthog = unique(
    apps.flatMap(a => a.posthog),
    p => p.id
  )
  const repos = [...new Set(apps.flatMap(a => a.repos))]
  return {
    name,
    vercel: vercel.length
      ? {
          teamId: vercel[0].teamId ?? '',
          projects: vercel.map(v => ({ name: v.name, id: v.id })),
        }
      : null,
    supabase: supabase.length
      ? { refs: supabase.map(s => ({ name: s.name, ref: s.ref })) }
      : null,
    posthog: posthog.length ? { projects: posthog } : null,
    knownNoise: Array.isArray(config.knownNoise)
      ? (config.knownNoise as string[])
      : [],
    github: repos.length
      ? {
          repos: repos.map(repo => ({ repo })),
          reviewPolicy: reviewPolicyOf(config.reviewPolicy),
        }
      : null,
    models: config.models,
    // The coordinator only connects findings within one app.
    apps: apps.map(a => ({
      name: a.name,
      repos: a.repos,
      vercel: a.vercel.map(v => v.name),
      supabase: a.supabase.map(s => s.name),
      posthog: a.posthog.map(p => p.name),
    })),
  }
}

/**
 * What the runner needs to run a client: its key, and for a contract with
 * connected services its profile and sealed tokens. A contract without any
 * (set up before connections) runs from the runner's own client list.
 */
export async function runnerClientOf(
  companyId: string
): Promise<RunnerClient | null> {
  const [config] = await db
    .select({
      runnerKey: managedServiceConfigs.runnerKey,
      name: companies.name,
      models: managedServiceConfigs.models,
      reviewPolicy: managedServiceConfigs.reviewPolicy,
      knownNoise: managedServiceConfigs.knownNoise,
    })
    .from(managedServiceConfigs)
    .innerJoin(companies, eq(companies.id, managedServiceConfigs.companyId))
    .where(
      and(
        eq(managedServiceConfigs.companyId, companyId),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  if (!config?.runnerKey) return null
  const tokens = await readContractTokens(companyId)
  if (!Object.keys(tokens).length) return { client: config.runnerKey }
  const apps = (await listAppsForCompanies([companyId])).map(a => a.app)
  return {
    client: config.runnerKey,
    profile: profileOf(config.name, apps, config),
    sealed: sealTokens(tokens),
  }
}
