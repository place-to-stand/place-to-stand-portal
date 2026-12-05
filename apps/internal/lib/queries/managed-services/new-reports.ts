import 'server-only'

import { and, desc, eq, inArray, isNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceConfigs, managedServiceRuns } from '@/lib/db/schema'
import { msReviewStarted } from '@/lib/managed-services/report-state'

import { listReviewCounts } from './review-counts'

/**
 * Contracts whose latest full report is New: findings to review and nobody
 * has started (Start review, or a decision after it came in). The sidebar's
 * Managed services badge.
 */
export async function countNewReports(): Promise<number> {
  const contracts = await db
    .select({ id: managedServiceConfigs.id })
    .from(managedServiceConfigs)
    .where(isNull(managedServiceConfigs.deletedAt))
  const ids = contracts.map(c => c.id)
  if (!ids.length) return 0
  const [latest, counts] = await Promise.all([
    db
      .selectDistinctOn([managedServiceRuns.configId], {
        contractId: managedServiceRuns.configId,
        completedAt: managedServiceRuns.completedAt,
        reviewStartedAt: managedServiceRuns.reviewStartedAt,
      })
      .from(managedServiceRuns)
      .where(
        and(
          inArray(managedServiceRuns.configId, ids),
          eq(managedServiceRuns.kind, 'full_report'),
          eq(managedServiceRuns.status, 'COMPLETED')
        )
      )
      .orderBy(managedServiceRuns.configId, desc(managedServiceRuns.startedAt)),
    listReviewCounts(ids),
  ])
  return latest.filter(r => {
    const c = counts.get(r.contractId)
    return c && c.toReview > 0 && !msReviewStarted(r, c.lastDecidedAt)
  }).length
}
