import 'server-only'

import { and, desc, eq, isNull, lte, notInArray } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  companies,
  managedServiceApps,
  managedServiceConfigs,
  managedServiceRuns,
  managedServiceSchedules,
} from '@/lib/db/schema'
import { msNextRunAfter } from '@/lib/managed-services/schedule'
import {
  msCanActivate,
  type MsContractSetup,
  type MsReviewPolicy,
} from '@/lib/managed-services/setup'

import { listAppsForCompanies } from './clients'
import { listConnections } from './connections'

/** Models a new contract starts with (AI Gateway ids), as PTS's own runs. */
const DEFAULT_MODELS = {
  worker: 'zai/glm-5.3-flash',
  verify: 'google/gemini-3.8-flash',
  coordinator: 'google/gemini-3.8-flash',
}

const liveConfig = (companyId: string) =>
  and(
    eq(managedServiceConfigs.companyId, companyId),
    isNull(managedServiceConfigs.deletedAt)
  )

export const reviewPolicyOf = (raw: unknown): MsReviewPolicy =>
  (raw as { reviewPolicy?: string } | null)?.reviewPolicy === 'not_required'
    ? 'not_required'
    : 'required'

/** Starts a contract (Setting up) with the projects to monitor; its slug. */
export async function createContract(input: {
  companyId: string
  projectIds: string[]
}) {
  const [company] = await db
    .select({ slug: companies.slug })
    .from(companies)
    .where(and(eq(companies.id, input.companyId), isNull(companies.deletedAt)))
  if (!company?.slug) return null
  return db.transaction(async tx => {
    const [config] = await tx
      .insert(managedServiceConfigs)
      .values({
        companyId: input.companyId,
        // The runner's name for the client: in its finding keys and costs.
        runnerKey: company.slug,
        models: DEFAULT_MODELS,
        reviewPolicy: { reviewPolicy: 'required' },
      })
      .onConflictDoNothing()
      .returning({ id: managedServiceConfigs.id })
    if (!config) return null
    await tx
      .insert(managedServiceApps)
      .values(
        input.projectIds.map(projectId => ({ configId: config.id, projectId }))
      )
    return company.slug
  })
}

async function configId(companyId: string) {
  const [row] = await db
    .select({ id: managedServiceConfigs.id })
    .from(managedServiceConfigs)
    .where(liveConfig(companyId))
  return row?.id ?? null
}

/** Which of the company's projects the contract monitors. */
export async function setContractProjects(
  companyId: string,
  projectIds: string[]
) {
  const id = await configId(companyId)
  if (!id) return false
  const now = new Date().toISOString()
  await db.transaction(async tx => {
    await tx
      .update(managedServiceApps)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(managedServiceApps.configId, id),
          isNull(managedServiceApps.deletedAt),
          projectIds.length
            ? notInArray(managedServiceApps.projectId, projectIds)
            : undefined
        )
      )
    if (projectIds.length) {
      await tx
        .insert(managedServiceApps)
        .values(projectIds.map(projectId => ({ configId: id, projectId })))
        .onConflictDoNothing()
    }
  })
  return true
}

/** A monitored project's PostHog projects (PostHog has no project link). */
export async function setPosthogProjects(
  companyId: string,
  projectId: string,
  posthog: { id: string; name: string }[]
) {
  const id = await configId(companyId)
  if (!id) return false
  const [row] = await db
    .update(managedServiceApps)
    .set({ posthogProjects: posthog, updatedAt: new Date().toISOString() })
    .where(
      and(
        eq(managedServiceApps.configId, id),
        eq(managedServiceApps.projectId, projectId),
        isNull(managedServiceApps.deletedAt)
      )
    )
    .returning({ id: managedServiceApps.id })
  return Boolean(row)
}

export async function setReviewPolicy(
  companyId: string,
  policy: MsReviewPolicy
) {
  await db
    .update(managedServiceConfigs)
    .set({
      reviewPolicy: { reviewPolicy: policy },
      updatedAt: new Date().toISOString(),
    })
    .where(liveConfig(companyId))
}

/** Everything the Setup tab shows, and activation checks. */
export async function getContractSetup(
  companyId: string
): Promise<MsContractSetup | null> {
  const [config] = await db
    .select({
      activatedAt: managedServiceConfigs.activatedAt,
      baselineRunId: managedServiceConfigs.baselineRunId,
      reviewPolicy: managedServiceConfigs.reviewPolicy,
    })
    .from(managedServiceConfigs)
    .where(liveConfig(companyId))
  if (!config) return null
  const [apps, connections, schedules, [latestReport]] = await Promise.all([
    listAppsForCompanies([companyId]),
    listConnections(companyId),
    db
      .select({ id: managedServiceSchedules.id })
      .from(managedServiceSchedules)
      .where(
        and(
          eq(managedServiceSchedules.companyId, companyId),
          isNull(managedServiceSchedules.deletedAt)
        )
      ),
    db
      .select({
        id: managedServiceRuns.id,
        status: managedServiceRuns.status,
        completedAt: managedServiceRuns.completedAt,
      })
      .from(managedServiceRuns)
      .where(
        and(
          eq(managedServiceRuns.companyId, companyId),
          eq(managedServiceRuns.kind, 'full_report')
        )
      )
      .orderBy(desc(managedServiceRuns.startedAt))
      .limit(1),
  ])
  return {
    companyId,
    activatedAt: config.activatedAt,
    baselineRunId: config.baselineRunId,
    reviewPolicy: reviewPolicyOf(config.reviewPolicy),
    apps: apps.map(a => a.app),
    connections,
    schedules: schedules.length,
    latestReport: latestReport ?? null,
  }
}

/** Marks a completed full report as the reviewed baseline. */
export async function markBaseline(companyId: string, runId: string) {
  const [run] = await db
    .select({ id: managedServiceRuns.id })
    .from(managedServiceRuns)
    .where(
      and(
        eq(managedServiceRuns.id, runId),
        eq(managedServiceRuns.companyId, companyId),
        eq(managedServiceRuns.kind, 'full_report'),
        eq(managedServiceRuns.status, 'COMPLETED')
      )
    )
  if (!run) return false
  await db
    .update(managedServiceConfigs)
    .set({ baselineRunId: run.id, updatedAt: new Date().toISOString() })
    .where(liveConfig(companyId))
  return true
}

/** Activates a contract whose setup is complete: its schedules start. */
export async function activateContract(companyId: string, userId: string) {
  const setup = await getContractSetup(companyId)
  if (!setup || !msCanActivate(setup)) return false
  const now = new Date()
  const at = now.toISOString()
  await db.transaction(async tx => {
    await tx
      .update(managedServiceConfigs)
      .set({ activatedAt: at, activatedBy: userId, updatedAt: at })
      .where(
        and(liveConfig(companyId), isNull(managedServiceConfigs.activatedAt))
      )
    // Slots that passed during setup didn't run: start from the next one.
    const stale = await tx
      .select({
        id: managedServiceSchedules.id,
        nextRunAt: managedServiceSchedules.nextRunAt,
        cadence: managedServiceSchedules.cadence,
      })
      .from(managedServiceSchedules)
      .where(
        and(
          eq(managedServiceSchedules.companyId, companyId),
          isNull(managedServiceSchedules.deletedAt),
          lte(managedServiceSchedules.nextRunAt, at)
        )
      )
    for (const s of stale) {
      await tx
        .update(managedServiceSchedules)
        .set({
          nextRunAt: msNextRunAfter(
            new Date(s.nextRunAt),
            s.cadence,
            now
          ).toISOString(),
          updatedAt: at,
        })
        .where(eq(managedServiceSchedules.id, s.id))
    }
  })
  return true
}
