import 'server-only'

import { and, eq, inArray, sql } from 'drizzle-orm'

import { db, type DbTx } from '@/lib/db'
import {
  managedServiceFindings,
  managedServiceRunFindings,
} from '@/lib/db/schema'
import type { MsAreaItem } from '@/lib/managed-services/areas'
import { MS_GRADED_STATUSES } from '@/lib/managed-services/constants'
import type { MsJob, MsOccurrenceKind } from '@/lib/managed-services/types'

import { findingAwaitsReview, findingLatestKind } from './finding-fields'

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
      status: managedServiceFindings.status,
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

/**
 * Each contract's findings still in the grade (Open and Fixed in production),
 * as their latest report said, for the live grade and the grade a report
 * saves when it lands (`q`: that ingest's transaction). Not just the latest
 * report's: an incremental scan doesn't report unchanged files again.
 */
export async function listLiveAreaItems(
  contractIds: string[],
  q: DbTx | typeof db = db
): Promise<Map<string, MsAreaItem[]>> {
  const byContract = new Map<string, MsAreaItem[]>()
  if (!contractIds.length) return byContract
  const f = managedServiceFindings
  const rows = await q
    .select({
      contractId: f.configId,
      id: f.id,
      job: f.job,
      key: f.key,
      area: f.area,
      kind: findingLatestKind(),
      severity: f.severity,
      status: f.status,
      tasked: sql<boolean>`not ${findingAwaitsReview()} and ${f.status} = 'OPEN'`,
    })
    .from(f)
    .where(
      and(
        inArray(f.configId, contractIds),
        inArray(f.status, [...MS_GRADED_STATUSES])
      )
    )
  for (const { contractId, ...item } of rows) {
    const list = byContract.get(contractId) ?? []
    list.push({
      ...item,
      job: item.job as MsJob,
      kind: item.kind as MsOccurrenceKind,
    })
    byContract.set(contractId, list)
  }
  return byContract
}
