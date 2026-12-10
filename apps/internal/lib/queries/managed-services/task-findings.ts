import 'server-only'

import { asc, eq } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceFindings } from '@/lib/db/schema'
import type {
  MsFindingStatus,
  MsOccurrenceKind,
} from '@/lib/managed-services/types'

import { findingLatestKind } from './finding-fields'

export type TaskFinding = {
  id: string
  number: number
  title: string
  key: string
  job: string
  area: string | null
  severity: string
  status: MsFindingStatus
  latestKind: MsOccurrenceKind
}

/** The findings a task was made from (Turn into task, Make tasks), by number. */
export async function fetchTaskFindings(
  taskId: string
): Promise<TaskFinding[]> {
  return db
    .select({
      id: managedServiceFindings.id,
      number: managedServiceFindings.number,
      title: managedServiceFindings.title,
      key: managedServiceFindings.key,
      job: managedServiceFindings.job,
      area: managedServiceFindings.area,
      severity: managedServiceFindings.severity,
      status: managedServiceFindings.status,
      latestKind: findingLatestKind(),
    })
    .from(managedServiceFindings)
    .where(eq(managedServiceFindings.taskId, taskId))
    .orderBy(asc(managedServiceFindings.number))
}
