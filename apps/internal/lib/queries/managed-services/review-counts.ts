import 'server-only'

import { and, inArray, sql } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceFindings } from '@/lib/db/schema'

export type MsReviewCounts = {
  /** Open findings (confirmed or flagged) with no decision yet. */
  toReview: number
  /** Findings marked Fixed in production, waiting for a scan to confirm. */
  fixesPending: number
}

/** Each contract's review counts; contracts with none get zeros. */
export async function listReviewCounts(
  contractIds: string[]
): Promise<Map<string, MsReviewCounts>> {
  const out = new Map<string, MsReviewCounts>(
    contractIds.map(id => [id, { toReview: 0, fixesPending: 0 }])
  )
  if (!contractIds.length) return out
  const f = managedServiceFindings
  const rows = await db
    .select({
      contractId: f.configId,
      toReview: sql<number>`count(*) filter (where ${f.status} = 'OPEN')::int`,
      fixesPending: sql<number>`count(*) filter (where ${f.status} = 'FIXED_IN_PRODUCTION')::int`,
    })
    .from(f)
    .where(
      and(
        inArray(f.configId, contractIds),
        inArray(f.status, ['OPEN', 'FIXED_IN_PRODUCTION'])
      )
    )
    .groupBy(f.configId)
  for (const r of rows) out.set(r.contractId, r)
  return out
}
