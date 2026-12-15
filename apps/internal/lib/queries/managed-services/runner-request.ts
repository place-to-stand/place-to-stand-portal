import 'server-only'

import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  like,
  sql,
} from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  managedServiceConfigs,
  managedServiceFindings,
  managedServiceMemories,
  managedServiceRunFindings,
  managedServiceRuns,
} from '@/lib/db/schema'
import { msRiskReviewBy } from '@/lib/managed-services/constants'
import { sealTokens } from '@/lib/managed-services/seal'
import type { RunnerClient, RunnerHistory } from '@/lib/managed-services/runner'
import type { MsApp } from '@/lib/managed-services/types'

import { listAppsForContracts } from './clients'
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
  const resend = unique(
    apps.flatMap(a => a.resend),
    d => d.name.toLowerCase()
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
    resend: resend.length ? { domains: resend } : null,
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
      resend: a.resend.map(d => d.name),
    })),
  }
}

const MAX_MEMORIES = 200
const MAX_OPEN = 200

/**
 * The contract's open and fixed-in-production scan findings that a model
 * judged (not facts such as dependency advisories, which every scan
 * recomputes), so a full scan re-checks each one.
 */
function openScanFindings(contractId: string) {
  const f = managedServiceFindings
  const rf = managedServiceRunFindings
  return db
    .select({
      key: f.key,
      severity: f.severity,
      title: f.title,
      evidence: f.evidence,
      suggestedFix: f.suggestedFix,
      files: f.files,
    })
    .from(f)
    .where(
      and(
        eq(f.configId, contractId),
        inArray(f.status, ['OPEN', 'FIXED_IN_PRODUCTION']),
        like(f.key, 'scan:%'),
        sql`exists (select 1 from ${rf} where ${rf.findingId} = ${f.id} and ${rf.kind} = 'FINDING' and ${rf.verified} is distinct from 'fact')`
      )
    )
    .orderBy(desc(f.updatedAt))
    .limit(MAX_OPEN)
}

/**
 * What earlier runs and the team decided, for the runner: the keys a person
 * accepted (until the acceptance is due for review) or marked a false
 * positive, the memories, the last scan's deep-dive verdicts, and the open
 * scan findings a full scan re-checks.
 */
export async function runnerHistoryOf(
  contractId: string,
  now = new Date()
): Promise<RunnerHistory> {
  const [decidedRows, memoryRows, [lastVerdicts], openRows] = await Promise.all(
    [
      db
        .select({
          key: managedServiceFindings.key,
          status: managedServiceFindings.status,
          decidedAt: managedServiceFindings.decidedAt,
          riskExpiresOn: managedServiceFindings.riskExpiresOn,
        })
        .from(managedServiceFindings)
        .where(
          and(
            eq(managedServiceFindings.configId, contractId),
            inArray(managedServiceFindings.status, [
              'ACCEPTED_RISK',
              'FALSE_POSITIVE',
            ])
          )
        ),
      db
        .select({
          kind: managedServiceMemories.kind,
          title: managedServiceMemories.title,
          body: managedServiceMemories.body,
          scope: managedServiceMemories.scope,
        })
        .from(managedServiceMemories)
        .where(
          and(
            eq(managedServiceMemories.configId, contractId),
            isNull(managedServiceMemories.deletedAt)
          )
        )
        .orderBy(desc(managedServiceMemories.updatedAt))
        .limit(MAX_MEMORIES),
      db
        .select({ verdicts: managedServiceRuns.verdicts })
        .from(managedServiceRuns)
        .where(
          and(
            eq(managedServiceRuns.configId, contractId),
            eq(managedServiceRuns.status, 'COMPLETED'),
            isNotNull(managedServiceRuns.verdicts)
          )
        )
        .orderBy(desc(managedServiceRuns.startedAt))
        .limit(1),
      openScanFindings(contractId),
    ]
  )
  const [contract] = await db
    .select({ riskDays: managedServiceConfigs.acceptedRiskDays })
    .from(managedServiceConfigs)
    .where(eq(managedServiceConfigs.id, contractId))
  const riskDays = contract?.riskDays
  // An accepted risk past its review date counts again until re-decided.
  const decided: RunnerHistory['decided'] = []
  for (const r of decidedRows) {
    if (r.status === 'FALSE_POSITIVE')
      decided.push({ key: r.key, status: r.status })
    else if (
      r.status === 'ACCEPTED_RISK' &&
      r.decidedAt &&
      msRiskReviewBy(r.decidedAt, riskDays, r.riskExpiresOn) > now
    )
      decided.push({ key: r.key, status: r.status })
  }
  return {
    decided,
    memories: memoryRows.map(m => ({
      kind: m.kind,
      title: m.title,
      body: m.body,
      scope: (m.scope ?? {}) as Record<string, string>,
    })),
    verdicts: Array.isArray(lastVerdicts?.verdicts)
      ? (lastVerdicts.verdicts as unknown[])
      : [],
    open: openRows.map(r => ({
      key: r.key,
      severity: r.severity,
      title: r.title,
      evidence: r.evidence,
      suggested_fix: r.suggestedFix ?? '',
      files: r.files ?? [],
    })),
  }
}

/**
 * The commit each repo was last scanned at (the latest run that recorded
 * them), so a changed-files scan reads only what changed since.
 */
export async function lastScannedShas(contractId: string) {
  const [row] = await db
    .select({ headShas: managedServiceRuns.headShas })
    .from(managedServiceRuns)
    .where(
      and(
        eq(managedServiceRuns.configId, contractId),
        eq(managedServiceRuns.status, 'COMPLETED'),
        isNotNull(managedServiceRuns.headShas)
      )
    )
    .orderBy(desc(managedServiceRuns.startedAt))
    .limit(1)
  const shas = row?.headShas
  if (!shas || typeof shas !== 'object' || Array.isArray(shas)) return null
  const out = Object.fromEntries(
    Object.entries(shas as Record<string, unknown>).filter(
      (e): e is [string, string] => typeof e[1] === 'string'
    )
  )
  return Object.keys(out).length ? out : null
}

/**
 * What the runner needs to run a client: its key, and for a contract with
 * connected services its profile and sealed tokens. A contract without any
 * (set up before connections) runs from the runner's own client list.
 */
export async function runnerClientOf(
  contractId: string
): Promise<RunnerClient | null> {
  const [config] = await db
    .select({
      runnerKey: managedServiceConfigs.runnerKey,
      name: managedServiceConfigs.name,
      models: managedServiceConfigs.models,
      reviewPolicy: managedServiceConfigs.reviewPolicy,
      knownNoise: managedServiceConfigs.knownNoise,
    })
    .from(managedServiceConfigs)
    .where(
      and(
        eq(managedServiceConfigs.id, contractId),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  if (!config?.runnerKey) return null
  const [tokens, history] = await Promise.all([
    readContractTokens(contractId),
    runnerHistoryOf(contractId),
  ])
  if (!Object.keys(tokens).length) {
    return { client: config.runnerKey, history }
  }
  const apps = (await listAppsForContracts([contractId])).map(a => a.app)
  return {
    client: config.runnerKey,
    profile: profileOf(config.name, apps, config),
    sealed: sealTokens(tokens),
    history,
  }
}
