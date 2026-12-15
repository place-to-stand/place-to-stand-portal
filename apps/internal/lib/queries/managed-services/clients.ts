import { isClientCompany } from '@pts/db/client-state'
import 'server-only'

import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  companies,
  githubRepoLinks,
  managedServiceApps,
  managedServiceConfigs,
  managedServiceFindings,
  managedServiceRuns,
  projectIntegrationLinks,
  projects,
} from '@/lib/db/schema'
import { msAreaSummaries, msRating } from '@/lib/managed-services/areas'
import { msReviewStarted } from '@/lib/managed-services/report-state'
import { MS_RATING_VALUES } from '@/lib/managed-services/constants'
import {
  msNextRun,
  msPlanRuns,
  msUndecidedSchedules,
} from '@/lib/managed-services/schedule-plan'
import type { MsApp, MsClientRow, MsRunJob } from '@/lib/managed-services/types'

import { listLiveAreaItems } from './area-items'
import { findingLatestKind } from './finding-fields'
import { listReviewCounts } from './review-counts'
import { listSchedules } from './schedule'

export async function listAppsForContracts(contractIds: string[]) {
  if (!contractIds.length) return []
  const appRows = await db
    .select({
      contractId: managedServiceConfigs.id,
      projectId: projects.id,
      name: projects.name,
      posthog: managedServiceApps.posthogProjects,
      resend: managedServiceApps.resendDomains,
    })
    .from(managedServiceApps)
    .innerJoin(
      managedServiceConfigs,
      eq(managedServiceConfigs.id, managedServiceApps.configId)
    )
    .innerJoin(projects, eq(projects.id, managedServiceApps.projectId))
    .where(
      and(
        inArray(managedServiceConfigs.id, contractIds),
        isNull(managedServiceApps.deletedAt)
      )
    )
    .orderBy(asc(projects.name))

  const projectIds = appRows.map(a => a.projectId)
  if (!projectIds.length) return []
  const [repos, links] = await Promise.all([
    db
      .select({
        projectId: githubRepoLinks.projectId,
        repo: githubRepoLinks.repoFullName,
      })
      .from(githubRepoLinks)
      .where(
        and(
          inArray(githubRepoLinks.projectId, projectIds),
          isNull(githubRepoLinks.deletedAt)
        )
      ),
    db
      .select({
        projectId: projectIntegrationLinks.projectId,
        provider: projectIntegrationLinks.provider,
        externalId: projectIntegrationLinks.externalId,
        ownerId: projectIntegrationLinks.ownerId,
        name: projectIntegrationLinks.externalName,
        url: projectIntegrationLinks.url,
      })
      .from(projectIntegrationLinks)
      .where(
        and(
          inArray(projectIntegrationLinks.projectId, projectIds),
          isNull(projectIntegrationLinks.deletedAt)
        )
      ),
  ])

  return appRows.map(a => ({
    contractId: a.contractId,
    app: {
      projectId: a.projectId,
      name: a.name,
      posthog: a.posthog as MsApp['posthog'],
      resend: a.resend as MsApp['resend'],
      repos: repos.filter(r => r.projectId === a.projectId).map(r => r.repo),
      vercel: links
        .filter(l => l.projectId === a.projectId && l.provider === 'VERCEL')
        .map(l => ({
          id: l.externalId,
          name: l.name,
          url: l.url,
          teamId: l.ownerId,
        })),
      supabase: links
        .filter(l => l.projectId === a.projectId && l.provider === 'SUPABASE')
        .map(l => ({ ref: l.externalId, name: l.name, url: l.url })),
    } satisfies MsApp,
  }))
}

/** Monitored clients with their latest run and open counts. */
export async function listManagedClients(): Promise<MsClientRow[]> {
  const rows = await db
    .select({
      contractId: managedServiceConfigs.id,
      name: managedServiceConfigs.name,
      slug: managedServiceConfigs.slug,
      companyId: managedServiceConfigs.companyId,
      enabled: managedServiceConfigs.enabled,
      activatedAt: managedServiceConfigs.activatedAt,
      isClient: isClientCompany(),
      lastRunAt: sql<
        string | null
      >`(select max(r.started_at) from ${managedServiceRuns} r where r.config_id = managed_service_configs.id)`,
    })
    .from(managedServiceConfigs)
    .leftJoin(companies, eq(companies.id, managedServiceConfigs.companyId))
    .where(isNull(managedServiceConfigs.deletedAt))
    .orderBy(asc(managedServiceConfigs.name))

  const ids = rows.map(r => r.contractId)
  if (!ids.length) return []

  const [latest, open, apps, schedules] = await Promise.all([
    db
      .selectDistinctOn([managedServiceRuns.configId], {
        contractId: managedServiceRuns.configId,
        id: managedServiceRuns.id,
        rating: managedServiceRuns.overallRating,
        startedAt: managedServiceRuns.startedAt,
        completedAt: managedServiceRuns.completedAt,
        reviewStartedAt: managedServiceRuns.reviewStartedAt,
        costUsd: managedServiceRuns.costUsd,
        jobs: managedServiceRuns.jobs,
        attention: managedServiceRuns.attention,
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
    db
      .select({
        contractId: managedServiceFindings.configId,
        latestKind: findingLatestKind(),
      })
      .from(managedServiceFindings)
      .where(
        and(
          inArray(managedServiceFindings.configId, ids),
          eq(managedServiceFindings.status, 'OPEN')
        )
      ),
    listAppsForContracts(ids),
    listSchedules(ids),
  ])

  const [liveItems, counts] = await Promise.all([
    listLiveAreaItems(ids),
    listReviewCounts(ids),
  ])

  const latestReportOf = (report: (typeof latest)[number]) => {
    const areas = msAreaSummaries(
      report.jobs as MsRunJob[],
      liveItems.get(report.contractId) ?? [],
      { live: true }
    )
    const rated = areas.flatMap(a => (a.rating ? [a.rating] : []))
    const { toReview, lastDecidedAt } = counts.get(report.contractId)!
    return {
      id: report.id,
      state: !toReview
        ? ('REVIEWED' as const)
        : msReviewStarted(report, lastDecidedAt)
          ? ('IN_REVIEW' as const)
          : ('NEW' as const),
      // Live: the worst area, so decisions show at once.
      rating:
        MS_RATING_VALUES.find(v => rated.includes(v)) ??
        msRating(report.rating),
      startedAt: report.startedAt,
      costUsd: report.costUsd,
      areas,
      attention: report.attention as NonNullable<
        MsClientRow['latestReport']
      >['attention'],
    }
  }

  return rows.map(r => {
    const report = latest.find(l => l.contractId === r.contractId)
    const mine = open.filter(o => o.contractId === r.contractId)
    return {
      contractId: r.contractId,
      name: r.name,
      slug: r.slug,
      internal: !r.companyId,
      enabled: r.enabled,
      activatedAt: r.activatedAt,
      isClient: Boolean(r.isClient),
      lastRunAt: r.lastRunAt,
      nextRunAt: r.activatedAt
        ? msNextRun(schedules.filter(s => s.contractId === r.contractId))
        : null,
      apps: apps.filter(a => a.contractId === r.contractId).map(a => a.app),
      latestReport: report ? latestReportOf(report) : null,
      openFindings: mine.filter(o => o.latestKind !== 'FLAGGED').length,
      openFlagged: mine.filter(o => o.latestKind === 'FLAGGED').length,
      fixesPending: counts.get(r.contractId)!.fixesPending,
    }
  })
}

/** How far ahead a client's Schedule tab looks (and at least 2 of each). */
const UPCOMING_DAYS = 14

export async function getManagedClientBySlug(slug: string) {
  const [row] = await db
    .select({
      contractId: managedServiceConfigs.id,
      name: managedServiceConfigs.name,
      slug: managedServiceConfigs.slug,
      companyId: managedServiceConfigs.companyId,
      enabled: managedServiceConfigs.enabled,
      activatedAt: managedServiceConfigs.activatedAt,
      runnerKey: managedServiceConfigs.runnerKey,
      models: managedServiceConfigs.models,
      acceptedRiskDays: managedServiceConfigs.acceptedRiskDays,
    })
    .from(managedServiceConfigs)
    .where(
      and(
        eq(managedServiceConfigs.slug, slug),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  if (!row) return null
  const [apps, schedules] = await Promise.all([
    listAppsForContracts([row.contractId]),
    listSchedules([row.contractId]),
  ])
  const until = new Date(Date.now() + UPCOMING_DAYS * 24 * 60 * 60 * 1000)
  return {
    contractId: row.contractId,
    name: row.name,
    slug: row.slug,
    companyId: row.companyId,
    enabled: row.enabled,
    activatedAt: row.activatedAt,
    runnerKey: row.runnerKey,
    acceptedRiskDays: row.acceptedRiskDays,
    schedules,
    // Schedules sharing a job with another where neither decided what
    // happens when they land on the same day.
    undecided: [...msUndecidedSchedules(schedules)],
    // Every schedule's next runs, cancelled and skipped ones included.
    upcoming: msPlanRuns(schedules, { until, min: 1 }),
    models: row.models as Record<string, string>,
    apps: apps.map(a => a.app),
  }
}

export type ManagedClient = NonNullable<
  Awaited<ReturnType<typeof getManagedClientBySlug>>
>
