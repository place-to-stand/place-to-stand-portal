import 'server-only'

import { and, desc, eq, isNotNull, sql } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  managedServiceConfigs,
  managedServiceFindings,
  managedServiceRunFindings,
  managedServiceRuns,
} from '@/lib/db/schema'
import type {
  MsJob,
  MsOccurrenceKind,
  MsRunDetail,
  MsRunJob,
  MsRunKind,
  MsRunProgress,
  MsRunRow,
} from '@/lib/managed-services/types'
import { msAreaSummaries } from '@/lib/managed-services/areas'
import {
  msLatestReportId,
  msReportState,
} from '@/lib/managed-services/report-state'

import { listAreaItems, listLiveAreaItems } from './area-items'
import { findingLatestKind } from './finding-fields'
import { listReviewCounts } from './review-counts'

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
      status: managedServiceRuns.status,
      trigger: managedServiceRuns.trigger,
      rating: managedServiceRuns.overallRating,
      reason: managedServiceRuns.overallReason,
      startedAt: managedServiceRuns.startedAt,
      completedAt: managedServiceRuns.completedAt,
      costUsd: managedServiceRuns.costUsd,
      jobs: managedServiceRuns.jobs,
      progress: managedServiceRuns.progress,
      items: sql<number>`(select count(*)::int from ${managedServiceRunFindings} rf where rf.run_id = managed_service_runs.id)`,
      newItems: sql<number>`(select count(*)::int from ${managedServiceFindings} f where f.first_seen_run_id = managed_service_runs.id)`,
    })
    .from(managedServiceRuns)
    .where(eq(managedServiceRuns.configId, contractId))
    .orderBy(desc(managedServiceRuns.startedAt))
  const [areaItems, expected, counts] = await Promise.all([
    listAreaItems(rows.filter(r => r.kind === 'full_report').map(r => r.id)),
    rows.some(r => r.status === 'RUNNING')
      ? expectedDurations(contractId)
      : new Map<string, number>(),
    listReviewCounts([contractId]),
  ])
  const liveItems =
    (await listLiveAreaItems([contractId])).get(contractId) ?? []
  const latestId = msLatestReportId(rows)
  const { toReview } = counts.get(contractId)!
  return rows.map(r => ({
    ...r,
    progress:
      r.status === 'RUNNING' ? (r.progress as MsRunProgress | null) : null,
    expectedMs: r.status === 'RUNNING' ? (expected.get(r.kind) ?? null) : null,
    kind: r.kind as MsRunKind,
    jobs: r.jobs as MsRunJob[],
    areas:
      r.id === latestId
        ? msAreaSummaries(r.jobs as MsRunJob[], liveItems, { live: true })
        : msAreaSummaries(r.jobs as MsRunJob[], areaItems.get(r.id) ?? []),
    state:
      r.kind === 'full_report' ? msReportState(r, latestId, toReview) : null,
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
      key: managedServiceFindings.key,
      area: managedServiceFindings.area,
      job: managedServiceFindings.job,
      kind: managedServiceRunFindings.kind,
      severity: managedServiceRunFindings.severity,
      title: managedServiceRunFindings.title,
      firstSeenRunId: managedServiceFindings.firstSeenRunId,
      status: managedServiceFindings.status,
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
  const [review, liveItems] = live
    ? await Promise.all([
        listReviewQueue(r.configId),
        listLiveAreaItems([r.configId]).then(m => m.get(r.configId) ?? []),
      ])
    : [[], []]
  const inRun = new Set(items.map(i => i.findingId))
  return {
    id: r.id,
    contractId: r.configId,
    contractName: found.contractName,
    contractSlug: found.contractSlug,
    kind: r.kind as MsRunKind,
    workflowRunId: r.workflowRunId,
    status: r.status,
    progress:
      r.status === 'RUNNING' ? (r.progress as MsRunProgress | null) : null,
    expectedMs: expected?.get(r.kind) ?? null,
    trigger: r.trigger,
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
      job: i.job as MsJob,
      isNew: firstSeenRunId === r.id,
    })),
    state:
      r.kind === 'full_report'
        ? msReportState(r, latestId, review.length)
        : null,
    live,
    areas: live
      ? msAreaSummaries(r.jobs as MsRunJob[], liveItems, { live: true })
      : msAreaSummaries(
          r.jobs as MsRunJob[],
          items.map(i => ({ ...i, job: i.job as MsJob }))
        ),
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

/** Every open, undecided finding on the contract, most recently seen first. */
async function listReviewQueue(contractId: string) {
  const f = managedServiceFindings
  const rows = await db
    .select({
      id: f.id,
      title: f.title,
      job: f.job,
      severity: f.severity,
      latestKind: findingLatestKind(),
    })
    .from(f)
    .where(and(eq(f.configId, contractId), eq(f.status, 'OPEN')))
    .orderBy(desc(f.updatedAt))
  return rows.map(row => ({
    ...row,
    job: row.job as MsJob,
    latestKind: row.latestKind as MsOccurrenceKind,
  }))
}
