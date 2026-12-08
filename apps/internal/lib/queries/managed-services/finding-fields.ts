import 'server-only'

import { sql } from 'drizzle-orm'

import {
  managedServiceFindings,
  managedServiceRunFindings,
  managedServiceRuns,
} from '@/lib/db/schema'
import type { MsFindingRow } from '@/lib/managed-services/types'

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
})
