import 'server-only'

import { and, eq, inArray, isNotNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceFindings } from '@/lib/db/schema'

/** When each of a contract's findings was closed as fixed or gone. */
export async function listResolvedAt(contractId: string) {
  const rows = await db
    .select({ decidedAt: managedServiceFindings.decidedAt })
    .from(managedServiceFindings)
    .where(
      and(
        eq(managedServiceFindings.configId, contractId),
        inArray(managedServiceFindings.status, ['RESOLVED', 'NOT_REPRODUCED']),
        isNotNull(managedServiceFindings.decidedAt)
      )
    )
  return rows.flatMap(r => (r.decidedAt ? [Date.parse(r.decidedAt)] : []))
}

/**
 * Findings closed while each full report was the latest: from its start
 * until the next report's start (the latest: until now). A run's own
 * automatic closes happen when it is ingested, after it starts, so they
 * count on it.
 */
export function resolvedPerReport(
  runs: readonly { id: string; kind: string; startedAt: string }[],
  closedAt: number[]
) {
  const reports = runs
    .filter(r => r.kind === 'full_report')
    .map(r => ({ id: r.id, start: Date.parse(r.startedAt) }))
    .sort((a, b) => a.start - b.start)
  const out = new Map<string, number>()
  reports.forEach((r, i) => {
    const end = reports[i + 1]?.start ?? Infinity
    out.set(r.id, closedAt.filter(t => t >= r.start && t < end).length)
  })
  return out
}
