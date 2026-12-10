import 'server-only'

import { inArray, sql } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceFindings } from '@/lib/db/schema'

import { findingAwaitsReview } from './finding-fields'

export type MsReviewCounts = {
  /** Open findings (confirmed or flagged) with no decision and no task yet. */
  toReview: number
  /** Findings marked Fixed in production, waiting for a scan to confirm. */
  fixesPending: number
  /** When a person last decided a finding (null: never). */
  lastDecidedAt: string | null
}

/** Each contract's review counts; contracts with none get zeros. */
export async function listReviewCounts(
  contractIds: string[]
): Promise<Map<string, MsReviewCounts>> {
  const out = new Map<string, MsReviewCounts>(
    contractIds.map(id => [
      id,
      { toReview: 0, fixesPending: 0, lastDecidedAt: null },
    ])
  )
  if (!contractIds.length) return out
  const f = managedServiceFindings
  const rows = await db
    .select({
      contractId: f.configId,
      toReview: sql<number>`count(*) filter (where ${findingAwaitsReview()})::int`,
      fixesPending: sql<number>`count(*) filter (where ${f.status} = 'FIXED_IN_PRODUCTION')::int`,
      // Machine closes leave decided_by empty: only people count.
      lastDecidedAt: sql<
        string | null
      >`max(${f.decidedAt}) filter (where ${f.decidedBy} is not null)`,
    })
    .from(f)
    .where(inArray(f.configId, contractIds))
    .groupBy(f.configId)
  for (const r of rows) {
    out.set(r.contractId, {
      ...r,
      lastDecidedAt: r.lastDecidedAt
        ? new Date(r.lastDecidedAt).toISOString()
        : null,
    })
  }
  return out
}
