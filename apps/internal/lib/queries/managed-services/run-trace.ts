import 'server-only'

import { and, desc, eq, isNotNull, lt } from 'drizzle-orm'

import { personAvatarSql, personNameSql } from '@pts/db/names'

import { db } from '@/lib/db'
import { managedServiceRuns, users } from '@/lib/db/schema'
import type { MsRunTrace } from '@/lib/managed-services/types'

type TraceRun = {
  configId: string
  startedAt: string
  codeScan: string | null
  requestedBy: string | null
  scheduledFor: string | null
  headShas: unknown
  verdicts: unknown
  scanTrace: unknown
}

/** `{ repo: sha }` as stored, keeping only string shas. */
function shasOf(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      (e): e is [string, string] => typeof e[1] === 'string'
    )
  )
}

/** The reuse keys of stored verdicts, by finding key. */
function reuseKeysOf(value: unknown) {
  const out = new Map<string, string>()
  if (!Array.isArray(value)) return out
  for (const v of value as { key?: unknown; reuseKey?: unknown }[]) {
    if (typeof v?.key === 'string' && typeof v.reuseKey === 'string') {
      out.set(v.key, v.reuseKey)
    }
  }
  return out
}

/**
 * The latest run of the contract that had finished, with the column set,
 * when this run started: the one the portal sent the runner as `since`
 * (headShas) or as history (verdicts).
 */
async function previousRun(
  run: TraceRun,
  column: 'headShas' | 'verdicts'
): Promise<unknown> {
  const col = managedServiceRuns[column]
  const [row] = await db
    .select({ value: col })
    .from(managedServiceRuns)
    .where(
      and(
        eq(managedServiceRuns.configId, run.configId),
        eq(managedServiceRuns.status, 'COMPLETED'),
        isNotNull(col),
        lt(managedServiceRuns.completedAt, run.startedAt)
      )
    )
    .orderBy(desc(managedServiceRuns.startedAt))
    .limit(1)
  return row?.value ?? null
}

async function requesterOf(userId: string | null) {
  if (!userId) return null
  const [row] = await db
    .select({ name: personNameSql, avatar: personAvatarSql })
    .from(users)
    .where(eq(users.id, userId))
  return row ? { userId, name: row.name, hasPhoto: Boolean(row.avatar) } : null
}

/**
 * How to trace a run back: who started it, the commits it scanned, what a
 * changed-files scan compared against, and how many deep-dive verdicts it
 * reused from the previous scan instead of judging again.
 */
export async function getRunTrace(run: TraceRun): Promise<MsRunTrace> {
  const commits = shasOf(run.headShas)
  const changes = run.codeScan === 'changes'
  const verdicts = Array.isArray(run.verdicts) ? run.verdicts : null
  const saved = savedTrace(run.scanTrace)
  // Saved with the run since scan_trace; worked out for runs before it.
  const estimateSince = changes && !saved?.since
  const estimateVerdicts = !!verdicts && saved?.reused === undefined
  const [requester, sinceRun, priorVerdicts] = await Promise.all([
    requesterOf(run.requestedBy),
    estimateSince ? previousRun(run, 'headShas') : null,
    estimateVerdicts ? previousRun(run, 'verdicts') : null,
  ])

  const since = saved?.since ?? shasOf(sinceRun)
  const own = reuseKeysOf(verdicts)
  let reused = saved?.reused ?? 0
  if (estimateVerdicts) {
    const prior = reuseKeysOf(priorVerdicts)
    for (const [key, reuseKey] of own) {
      if (prior.get(key) === reuseKey) reused++
    }
  }
  const repos = Object.keys({ ...commits, ...saved?.basis })

  return {
    requestedBy: requester?.name ?? null,
    requester: requester
      ? { userId: requester.userId, hasPhoto: requester.hasPhoto }
      : null,
    scheduledFor: run.scheduledFor,
    commits: Object.entries(commits).map(([repo, sha]) => ({ repo, sha })),
    since: changes
      ? repos.map(repo => ({
          repo,
          sha: since[repo] ?? null,
          basis: saved?.basis?.[repo] ?? null,
        }))
      : null,
    verdicts: verdicts ? { total: saved?.deepDives ?? own.size, reused } : null,
    rechecked: saved?.rechecked ?? null,
    estimated: { since: estimateSince, verdicts: estimateVerdicts },
  }
}

/** The run's saved scan_trace, with only the fields of the right type. */
function savedTrace(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const t = value as Record<string, unknown>
  const basis =
    t.basis && typeof t.basis === 'object' && !Array.isArray(t.basis)
      ? Object.fromEntries(
          Object.entries(t.basis as Record<string, unknown>).map(([k, v]) => [
            k,
            typeof v === 'string' ? v : null,
          ])
        )
      : undefined
  return {
    since: 'since' in t ? shasOf(t.since) : undefined,
    basis,
    deepDives: typeof t.deepDives === 'number' ? t.deepDives : undefined,
    reused:
      typeof t.deepDivesReused === 'number' ? t.deepDivesReused : undefined,
    rechecked: typeof t.rechecked === 'number' ? t.rechecked : undefined,
  }
}
