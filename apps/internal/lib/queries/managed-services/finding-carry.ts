import 'server-only'

import { and, eq, gte, inArray, notLike, or, sql } from 'drizzle-orm'

import type { DbTx } from '@/lib/db'
import {
  managedServiceFindings,
  managedServiceRunFindings,
} from '@/lib/db/schema'
import {
  MS_CLOSE_GONE_AFTER,
  MS_FLAG_EXPIRES_AFTER,
  MS_VERIFY_FIX_AFTER,
} from '@/lib/managed-services/finding-reopen'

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
