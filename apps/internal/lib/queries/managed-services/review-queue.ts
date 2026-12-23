import 'server-only'

import { and, desc, eq, inArray } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceFindings } from '@/lib/db/schema'
import { MS_GRADED_STATUSES } from '@/lib/managed-services/constants'
import type { MsOccurrenceKind } from '@/lib/managed-services/types'

import { findingLatestKind, findingLiveTask } from './finding-fields'

/**
 * Every finding on the contract that still counts toward the grade, most
 * recently seen first: undecided (Open) ones, and Fixed in production ones
 * waiting for a report to confirm the fix. So whatever colours an area is
 * listed.
 */
export async function listReviewQueue(contractId: string) {
  const f = managedServiceFindings
  const rows = await db
    .select({
      id: f.id,
      number: f.number,
      title: f.title,
      key: f.key,
      job: f.job,
      area: f.area,
      severity: f.severity,
      status: f.status,
      latestKind: findingLatestKind(),
      liveTask: findingLiveTask(),
    })
    .from(f)
    .where(
      and(
        eq(f.configId, contractId),
        inArray(f.status, [...MS_GRADED_STATUSES])
      )
    )
    .orderBy(desc(f.updatedAt))
  return rows.map(row => ({
    ...row,
    latestKind: row.latestKind as MsOccurrenceKind,
  }))
}
