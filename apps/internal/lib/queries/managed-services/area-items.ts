import 'server-only'

import { eq, inArray } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  managedServiceFindings,
  managedServiceRunFindings,
} from '@/lib/db/schema'
import type { MsAreaItem } from '@/lib/managed-services/areas'
import type { MsJob, MsOccurrenceKind } from '@/lib/managed-services/types'

/** What each run reported, enough to sort it into areas. */
export async function listAreaItems(
  runIds: string[]
): Promise<Map<string, MsAreaItem[]>> {
  const byRun = new Map<string, MsAreaItem[]>()
  if (!runIds.length) return byRun
  const rows = await db
    .select({
      runId: managedServiceRunFindings.runId,
      job: managedServiceFindings.job,
      key: managedServiceFindings.key,
      area: managedServiceFindings.area,
      kind: managedServiceRunFindings.kind,
      severity: managedServiceRunFindings.severity,
    })
    .from(managedServiceRunFindings)
    .innerJoin(
      managedServiceFindings,
      eq(managedServiceFindings.id, managedServiceRunFindings.findingId)
    )
    .where(inArray(managedServiceRunFindings.runId, runIds))
  for (const { runId, ...item } of rows) {
    const list = byRun.get(runId) ?? []
    list.push({
      ...item,
      job: item.job as MsJob,
      kind: item.kind as MsOccurrenceKind,
    })
    byRun.set(runId, list)
  }
  return byRun
}
