import 'server-only'

import { and, eq, gte, inArray, notLike, or, sql } from 'drizzle-orm'

import type { DbTx } from '@/lib/db'
import {
  managedServiceFindings,
  managedServiceRunFindings,
} from '@/lib/db/schema'
import { msFindingArea } from '@/lib/managed-services/areas'
import {
  MS_CLOSE_GONE_AFTER,
  MS_FLAG_EXPIRES_AFTER,
  MS_VERIFY_FIX_AFTER,
} from '@/lib/managed-services/finding-reopen'
import {
  msCoversFinding,
  msRunCoverage,
  type MsRunCoverageJob,
} from '@/lib/managed-services/run-areas'

/**
 * Closes open findings a run covered (`covered`: their ids, see
 * run-ingest.ts) that have stopped appearing. Deterministic ones (GitHub
 * activity and log findings, and scan facts such as dependency advisories)
 * are computed the same way every run, so their absence means they're gone:
 * resolved after MS_CLOSE_GONE_AFTER runs. A flagged item never confirmed
 * is not reproduced after MS_FLAG_EXPIRES_AFTER runs. Confirmed scan
 * findings are a model's judgment and stay open until a person closes them.
 * A finding marked fixed in production is confirmed: resolved by the next
 * run covering it that doesn't find it. Any of these reopens if it's seen
 * again.
 */
export async function closeGoneFindings(
  tx: DbTx,
  covered: string[],
  now: string
) {
  if (!covered.length) return
  const f = managedServiceFindings
  const rf = managedServiceRunFindings
  const open = and(eq(f.status, 'OPEN'), inArray(f.id, covered))
  const allFacts = sql`not exists (select 1 from ${rf} where ${rf.findingId} = ${f.id} and ${rf.verified} is distinct from 'fact')`
  const neverConfirmed = sql`not exists (select 1 from ${rf} where ${rf.findingId} = ${f.id} and ${rf.kind} = 'FINDING')`
  await tx
    .update(f)
    .set({
      status: 'RESOLVED',
      decisionNote: `Closed automatically: not seen in ${MS_CLOSE_GONE_AFTER} runs in a row.`,
      decidedBy: null,
      decisionAgentName: null,
      decidedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        open,
        gte(f.missedRuns, MS_CLOSE_GONE_AFTER),
        or(notLike(f.key, 'scan:%'), allFacts)
      )
    )
  await tx
    .update(f)
    .set({
      status: 'NOT_REPRODUCED',
      decisionNote: `Closed automatically: not flagged again in ${MS_FLAG_EXPIRES_AFTER} runs.`,
      decidedBy: null,
      decisionAgentName: null,
      decidedAt: now,
      updatedAt: now,
    })
    .where(and(open, gte(f.missedRuns, MS_FLAG_EXPIRES_AFTER), neverConfirmed))
  await tx
    .update(f)
    .set({
      status: 'RESOLVED',
      decisionNote: sql`'Confirmed fixed: the next scan didn''t find it.' || coalesce(' Fix: ' || ${f.decisionNote}, '')`,
      decidedBy: null,
      decisionAgentName: null,
      decidedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(f.status, 'FIXED_IN_PRODUCTION'),
        inArray(f.id, covered),
        gte(f.missedRuns, MS_VERIFY_FIX_AFTER)
      )
    )
}

/**
 * After a run is recorded: its contract's open and fixed-in-production
 * findings it covered (its areas, the sources it read) but didn't report
 * (`seen`: the keys it did) count one more missed run, then close if gone
 * (closeGoneFindings).
 */
export async function markMissedFindings(
  tx: DbTx,
  contractId: string,
  jobs: readonly MsRunCoverageJob[],
  seen: ReadonlySet<string>,
  now: string
) {
  const coverage = msRunCoverage(jobs)
  if (!coverage.length) return
  const f = managedServiceFindings
  const rf = managedServiceRunFindings
  const candidates = await tx
    .select({
      id: f.id,
      key: f.key,
      job: f.job,
      area: f.area,
      // Every occurrence was a fact (an advisory, a check), not a judgment.
      scanFact: sql<boolean>`not exists (select 1 from ${rf} where ${rf.findingId} = ${f.id} and ${rf.verified} is distinct from 'fact')`,
    })
    .from(f)
    .where(
      and(
        eq(f.configId, contractId),
        inArray(f.status, ['OPEN', 'FIXED_IN_PRODUCTION'])
      )
    )
  const covered = candidates.filter(c =>
    msCoversFinding(coverage, {
      area: msFindingArea(c),
      key: c.key,
      scanFact: c.scanFact,
    })
  )
  const missed = covered.filter(c => !seen.has(c.key)).map(c => c.id)
  if (missed.length) {
    await tx
      .update(f)
      .set({ missedRuns: sql`${f.missedRuns} + 1` })
      .where(inArray(f.id, missed))
  }
  await closeGoneFindings(
    tx,
    covered.map(c => c.id),
    now
  )
}
