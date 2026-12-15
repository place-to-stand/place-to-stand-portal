import 'server-only'

import { and, desc, eq, ilike, inArray, isNotNull, isNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  githubRepoLinks,
  managedServiceApps,
  managedServiceRunFindings,
  managedServiceRuns,
  projectIntegrationLinks,
} from '@/lib/db/schema'
import { msReachProblems } from '@/lib/managed-services/reach'
import { msTargetsChangedAt } from '@/lib/managed-services/setup'

/**
 * What the Setup tab checks its tests against: when each service's targets
 * last changed, and what the latest completed run couldn't reach.
 */

/** The contract's live projects, by when they joined it. */
async function liveApps(contractId: string) {
  return db
    .select({
      projectId: managedServiceApps.projectId,
      createdAt: managedServiceApps.createdAt,
      updatedAt: managedServiceApps.updatedAt,
      posthog: managedServiceApps.posthogProjects,
      resend: managedServiceApps.resendDomains,
    })
    .from(managedServiceApps)
    .where(
      and(
        eq(managedServiceApps.configId, contractId),
        isNull(managedServiceApps.deletedAt)
      )
    )
}

export async function getTargetsChangedAt(contractId: string) {
  const apps = await liveApps(contractId)
  const projectIds = apps.map(a => a.projectId)
  if (!projectIds.length) return {}
  const [repos, links] = await Promise.all([
    db
      .select({
        projectId: githubRepoLinks.projectId,
        createdAt: githubRepoLinks.createdAt,
        updatedAt: githubRepoLinks.updatedAt,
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
        createdAt: projectIntegrationLinks.createdAt,
        updatedAt: projectIntegrationLinks.updatedAt,
      })
      .from(projectIntegrationLinks)
      .where(
        and(
          inArray(projectIntegrationLinks.projectId, projectIds),
          isNull(projectIntegrationLinks.deletedAt)
        )
      ),
  ])
  return msTargetsChangedAt(apps, repos, links)
}

/** What the contract's latest completed run couldn't reach, and when. */
export async function getLatestRunReach(contractId: string) {
  const [run] = await db
    .select({
      id: managedServiceRuns.id,
      completedAt: managedServiceRuns.completedAt,
      jobs: managedServiceRuns.jobs,
      runHealth: managedServiceRuns.runHealth,
    })
    .from(managedServiceRuns)
    .where(
      and(
        eq(managedServiceRuns.configId, contractId),
        eq(managedServiceRuns.status, 'COMPLETED'),
        isNotNull(managedServiceRuns.completedAt)
      )
    )
    .orderBy(desc(managedServiceRuns.completedAt))
    .limit(1)
  if (!run?.completedAt) return { runAt: null, problems: [] }
  // Older runs name only services; the status check names the repo.
  const findings = await db
    .select({ title: managedServiceRunFindings.title })
    .from(managedServiceRunFindings)
    .where(
      and(
        eq(managedServiceRunFindings.runId, run.id),
        ilike(managedServiceRunFindings.title, 'Repository not reachable:%')
      )
    )
  return {
    runAt: run.completedAt,
    problems: msReachProblems({
      jobs: run.jobs,
      runHealth: run.runHealth,
      findingTitles: findings.map(f => f.title),
    }),
  }
}

/** Contracts that monitor a project, for re-testing after its links change. */
export async function listProjectContracts(projectId: string) {
  const rows = await db
    .selectDistinct({ contractId: managedServiceApps.configId })
    .from(managedServiceApps)
    .where(
      and(
        eq(managedServiceApps.projectId, projectId),
        isNull(managedServiceApps.deletedAt)
      )
    )
  return rows.map(r => r.contractId)
}
