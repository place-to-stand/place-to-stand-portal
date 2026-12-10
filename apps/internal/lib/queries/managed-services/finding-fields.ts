import 'server-only'

import { sql } from 'drizzle-orm'

import {
  managedServiceFindings,
  managedServiceRunFindings,
  managedServiceRuns,
  taskAssignees,
  tasks,
} from '@/lib/db/schema'
import type { MsFindingRow, MsFindingTask } from '@/lib/managed-services/types'

// Correlated subqueries name the outer table in full (lint
// pts/drizzle-qualified-subquery): drizzle writes outer columns unqualified.
export const findingLatestKind = () =>
  sql<
    MsFindingRow['latestKind']
  >`(select rf.kind from ${managedServiceRunFindings} rf join ${managedServiceRuns} r on r.id = rf.run_id where rf.finding_id = managed_service_findings.id order by r.started_at desc limit 1)`
const findingTimesSeen = () =>
  sql<number>`(select count(*)::int from ${managedServiceRunFindings} rf where rf.finding_id = managed_service_findings.id and rf.kind <> 'DISMISSED')`
const findingFirstSeen = () =>
  sql<
    string | null
  >`(select r.started_at from ${managedServiceRuns} r where r.id = managed_service_findings.first_seen_run_id)`
const findingLastSeen = () =>
  sql<
    string | null
  >`(select r.started_at from ${managedServiceRuns} r where r.id = managed_service_findings.last_seen_run_id)`

/**
 * The finding's live task (not archived) with its first assignee, or null.
 * Correlated on the outer managed_service_findings.
 */
export const findingLiveTask = () =>
  sql<MsFindingTask | null>`(select json_build_object(
    'id', t.id,
    'status', t.status,
    'assignee', (select json_build_object('userId', ta.user_id, 'name', c.name, 'hasPhoto', c.avatar_url is not null) from ${taskAssignees} ta left join contacts c on c.user_id = ta.user_id where ta.task_id = t.id and ta.deleted_at is null order by ta.created_at limit 1),
    'assignees', (select count(*)::int from ${taskAssignees} ta where ta.task_id = t.id and ta.deleted_at is null)
  ) from ${tasks} t where t.id = managed_service_findings.task_id and t.deleted_at is null)`

/**
 * Waiting for a person to decide (msAwaitsReview): Open, with no live task
 * or with its task Done. A task underway takes it out of the review queue
 * (it still counts toward the grade). SQL, on the outer
 * managed_service_findings.
 */
export const findingAwaitsReview = () =>
  sql<boolean>`(managed_service_findings.status = 'OPEN' and not exists (select 1 from ${tasks} t where t.id = managed_service_findings.task_id and t.deleted_at is null and t.status <> 'DONE'))`

/** Built per query: the schema tables aren't read at module load. */
export const findingRowFields = () => ({
  id: managedServiceFindings.id,
  number: managedServiceFindings.number,
  key: managedServiceFindings.key,
  job: managedServiceFindings.job,
  area: managedServiceFindings.area,
  severity: managedServiceFindings.severity,
  title: managedServiceFindings.title,
  status: managedServiceFindings.status,
  latestKind: findingLatestKind(),
  timesSeen: findingTimesSeen(),
  firstSeenAt: findingFirstSeen(),
  lastSeenAt: findingLastSeen(),
  liveTask: findingLiveTask(),
})
