import 'server-only'

import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  managedServiceConfigs,
  managedServiceFindings,
  managedServiceRunFindings,
  managedServiceRuns,
} from '@/lib/db/schema'
import type {
  MsOccurrenceKind,
  MsRunDetail,
  MsRunJob,
  MsRunKind,
  MsRunProgress,
  MsRunRow,
} from '@/lib/managed-services/types'
import { msReportAreas } from '@/lib/managed-services/areas'
import { MS_GRADED_STATUSES } from '@/lib/managed-services/constants'
import { msAwaitsReview } from '@/lib/managed-services/finding-tasked'
import {
  msLatestReportId,
  msReportState,
  msReviewStarted,
} from '@/lib/managed-services/report-state'
import { msRunAreas, type MsCodeScan } from '@/lib/managed-services/run-areas'
import {
  msIncompleteOf,
  msRunGaps,
  msRunHealthOf,
  msServiceStatusOf,
} from '@/lib/managed-services/run-health'

import { listAreaItems, listLiveAreaItems } from './area-items'
import { listResolvedAt, resolvedPerReport } from './resolved-counts'
import { findingLatestKind, findingLiveTask } from './finding-fields'
import { listReviewCounts } from './review-counts'
import { withReviewProjects } from './review-projects'
import { getRunTrace } from './run-trace'

/** How many recent runs of a kind the running estimate looks at. */
const ESTIMATE_SAMPLE = 5

/**
 * How long a client's runs of each kind usually take: the median of its
 * last few that completed. A kind it never completed has no estimate.
 */
async function expectedDurations(contractId: string) {
  const rows = await db
    .select({
      kind: managedServiceRuns.kind,
      ms: sql<number>`extract(epoch from (${managedServiceRuns.completedAt} - ${managedServiceRuns.startedAt})) * 1000`,
    })
    .from(managedServiceRuns)
    .where(
      and(
        eq(managedServiceRuns.configId, contractId),
        eq(managedServiceRuns.status, 'COMPLETED'),
        isNotNull(managedServiceRuns.completedAt)
      )
    )
    .orderBy(desc(managedServiceRuns.startedAt))
    .limit(100)
  const byKind = new Map<string, number[]>()
  for (const r of rows) {
    const list = byKind.get(r.kind) ?? []
    if (list.length < ESTIMATE_SAMPLE) list.push(Number(r.ms))
    byKind.set(r.kind, list)
  }
  const median = (xs: number[]) => {
    const sorted = [...xs].sort((a, b) => a - b)
    return sorted[Math.floor(sorted.length / 2)]
  }
  return new Map([...byKind].map(([kind, xs]) => [kind, median(xs)]))
}

export async function listRuns(contractId: string): Promise<MsRunRow[]> {
  const rows = await db
    .select({
      id: managedServiceRuns.id,
      kind: managedServiceRuns.kind,
      runAreas: managedServiceRuns.areas,
      codeScan: managedServiceRuns.codeScan,
      reviewStartedAt: managedServiceRuns.reviewStartedAt,
      status: managedServiceRuns.status,
      trigger: managedServiceRuns.trigger,
      rating: managedServiceRuns.overallRating,
      reason: managedServiceRuns.overallReason,
      startedAt: managedServiceRuns.startedAt,
      completedAt: managedServiceRuns.completedAt,
      costUsd: managedServiceRuns.costUsd,
      jobs: managedServiceRuns.jobs,
      progress: managedServiceRuns.progress,
      runHealth: managedServiceRuns.runHealth,
      items: sql<number>`(select count(*)::int from ${managedServiceRunFindings} rf where rf.run_id = managed_service_runs.id)`,
      newItems: sql<number>`(select count(*)::int from ${managedServiceFindings} f where f.first_seen_run_id = managed_service_runs.id)`,
    })
    .from(managedServiceRuns)
    .where(eq(managedServiceRuns.configId, contractId))
    .orderBy(desc(managedServiceRuns.startedAt))
  const [areaItems, expected, counts, closedAt] = await Promise.all([
    listAreaItems(rows.filter(r => r.kind === 'full_report').map(r => r.id)),
    rows.some(r => r.status === 'RUNNING')
      ? expectedDurations(contractId)
      : new Map<string, number>(),
    listReviewCounts([contractId]),
    listResolvedAt(contractId),
  ])
  const resolved = resolvedPerReport(rows, closedAt)
  const liveItems =
    (await listLiveAreaItems([contractId])).get(contractId) ?? []
  const latestId = msLatestReportId(rows)
  const { toReview, lastDecidedAt } = counts.get(contractId)!
  return rows.map(({ runAreas, reviewStartedAt, runHealth, ...r }) => ({
    ...r,
    covers: msRunAreas({ kind: r.kind, areas: runAreas }),
    codeScan: r.codeScan as MsCodeScan | null,
    progress:
      r.status === 'RUNNING' ? (r.progress as MsRunProgress | null) : null,
    expectedMs: r.status === 'RUNNING' ? (expected.get(r.kind) ?? null) : null,
    kind: r.kind as MsRunKind,
    jobs: r.jobs as MsRunJob[],
    areas: msReportAreas(
      r.jobs as MsRunJob[],
      areaItems.get(r.id) ?? [],
      r.id === latestId ? liveItems : null
    ),
    toReview: r.id === latestId ? toReview : null,
    resolvedItems: resolved.get(r.id) ?? 0,
    gaps: msRunGaps(r.jobs, runHealth),
    state:
      r.kind === 'full_report'
        ? msReportState(
            r,
            latestId,
            toReview,
            msReviewStarted({ ...r, reviewStartedAt }, lastDecidedAt)
          )
        : null,
  }))
}

type CostDetail = {
  gateway?: { byRole?: Record<string, { usd: number; requests: number }> }
}

export async function getRunDetail(id: string): Promise<MsRunDetail | null> {
  const [found] = await db
    .select({
      run: managedServiceRuns,
      contractName: managedServiceConfigs.name,
      contractSlug: managedServiceConfigs.slug,
      acceptedRiskDays: managedServiceConfigs.acceptedRiskDays,
    })
    .from(managedServiceRuns)
    .innerJoin(
      managedServiceConfigs,
      eq(managedServiceConfigs.id, managedServiceRuns.configId)
    )
    .where(eq(managedServiceRuns.id, id))
  if (!found) return null

  const items = await db
    .select({
      findingId: managedServiceFindings.id,
      number: managedServiceFindings.number,
      key: managedServiceFindings.key,
      area: managedServiceFindings.area,
      job: managedServiceFindings.job,
      kind: managedServiceRunFindings.kind,
      severity: managedServiceRunFindings.severity,
      title: managedServiceRunFindings.title,
      firstSeenRunId: managedServiceFindings.firstSeenRunId,
      status: managedServiceFindings.status,
      liveTask: findingLiveTask(),
    })
    .from(managedServiceRunFindings)
    .innerJoin(
      managedServiceFindings,
      eq(managedServiceFindings.id, managedServiceRunFindings.findingId)
    )
    .where(eq(managedServiceRunFindings.runId, id))

  const r = found.run
  const expected =
    r.status === 'RUNNING' ? await expectedDurations(r.configId) : null
  const latestId =
    r.kind === 'full_report' ? await latestReportId(r.configId) : null
  const live = latestId === r.id
  const trace = await getRunTrace(r)
  const [review, liveItems, counts] = live
    ? await Promise.all([
        listReviewQueue(r.configId).then(q =>
          withReviewProjects(r.configId, q)
        ),
        listLiveAreaItems([r.configId]).then(m => m.get(r.configId) ?? []),
        listReviewCounts([r.configId]),
      ])
    : [[], [], null]
  const inRun = new Set(items.map(i => i.findingId))
  return {
    id: r.id,
    contractId: r.configId,
    contractName: found.contractName,
    contractSlug: found.contractSlug,
    acceptedRiskDays: found.acceptedRiskDays,
    kind: r.kind as MsRunKind,
    covers: msRunAreas(r),
    codeScan: r.codeScan as MsCodeScan | null,
    workflowRunId: r.workflowRunId,
    status: r.status,
    progress:
      r.status === 'RUNNING' ? (r.progress as MsRunProgress | null) : null,
    expectedMs: expected?.get(r.kind) ?? null,
    trigger: r.trigger,
    trace,
    incomplete: msIncompleteOf(r.jobs),
    services: msServiceStatusOf(r.serviceStatus),
    runHealth: msRunHealthOf(r.runHealth),
    error: r.error,
    rating: r.overallRating,
    reason: r.overallReason,
    reportMarkdown: r.reportMarkdown,
    attention: r.attention as MsRunDetail['attention'],
    followups: r.followups as MsRunDetail['followups'],
    connections: r.connections as MsRunDetail['connections'],
    startedAt: r.startedAt,
    completedAt: r.completedAt,
    costUsd: r.costUsd,
    costByRole: (r.costDetail as CostDetail | null)?.gateway?.byRole ?? {},
    models: r.models as Record<string, string | null>,
    jobs: r.jobs as MsRunJob[],
    items: items.map(({ firstSeenRunId, ...i }) => ({
      ...i,
      isNew: firstSeenRunId === r.id,
    })),
    state:
      r.kind === 'full_report'
        ? msReportState(
            r,
            latestId,
            // Still to review: undecided and untasked, not fixes waiting.
            review.filter(msAwaitsReview).length,
            msReviewStarted(r, counts?.get(r.configId)?.lastDecidedAt ?? null)
          )
        : null,
    live,
    areas: msReportAreas(r.jobs as MsRunJob[], items, live ? liveItems : null),
    review: review.map(f => ({ ...f, inRun: inRun.has(f.id) })),
  }
}

/** The contract's latest completed full report. */
async function latestReportId(contractId: string) {
  const [row] = await db
    .select({ id: managedServiceRuns.id })
    .from(managedServiceRuns)
    .where(
      and(
        eq(managedServiceRuns.configId, contractId),
        eq(managedServiceRuns.kind, 'full_report'),
        eq(managedServiceRuns.status, 'COMPLETED')
      )
    )
    .orderBy(desc(managedServiceRuns.startedAt))
    .limit(1)
  return row?.id ?? null
}

/**
 * Every finding on the contract that still counts toward the grade, most
 * recently seen first: undecided (Open) ones, and Fixed in production ones
 * waiting for a report to confirm the fix. So whatever colours an area is
 * listed.
 */
async function listReviewQueue(contractId: string) {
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
