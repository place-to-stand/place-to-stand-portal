import 'server-only'

import { and, desc, eq, isNull, lte, notInArray } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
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

import { listAppsForContracts } from './clients'
import { listConnections } from './connections'
import { getLatestRunReach, getTargetsChangedAt } from './setup-signals'

const liveConfig = (contractId: string) =>
  and(
    eq(managedServiceConfigs.id, contractId),
    isNull(managedServiceConfigs.deletedAt)
  )

export const reviewPolicyOf = (raw: unknown): MsReviewPolicy =>
  (raw as { reviewPolicy?: string } | null)?.reviewPolicy === 'not_required'
    ? 'not_required'
    : 'required'

async function configId(contractId: string) {
  const [row] = await db
    .select({ id: managedServiceConfigs.id })
    .from(managedServiceConfigs)
    .where(liveConfig(contractId))
  return row?.id ?? null
}

/** Which of the company's projects the contract monitors. */
export async function setContractProjects(
  contractId: string,
  projectIds: string[]
) {
  const id = await configId(contractId)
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
  contractId: string,
  projectId: string,
  posthog: { id: string; name: string }[]
) {
  const id = await configId(contractId)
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

/** A monitored project's Resend sending domains (Resend has no project link). */
export async function setResendDomains(
  contractId: string,
  projectId: string,
  resend: { name: string }[]
) {
  const id = await configId(contractId)
  if (!id) return false
  const [row] = await db
    .update(managedServiceApps)
    .set({ resendDomains: resend, updatedAt: new Date().toISOString() })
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
  contractId: string,
  policy: MsReviewPolicy
) {
  await db
    .update(managedServiceConfigs)
    .set({
      reviewPolicy: { reviewPolicy: policy },
      updatedAt: new Date().toISOString(),
    })
    .where(liveConfig(contractId))
}

export async function setAcceptedRiskDays(contractId: string, days: number) {
  await db
    .update(managedServiceConfigs)
    .set({ acceptedRiskDays: days, updatedAt: new Date().toISOString() })
    .where(liveConfig(contractId))
}

/** Everything the Setup tab shows, and activation checks. */
export async function getContractSetup(
  contractId: string
): Promise<MsContractSetup | null> {
  const [config] = await db
    .select({
      activatedAt: managedServiceConfigs.activatedAt,
      baselineRunId: managedServiceConfigs.baselineRunId,
      reviewPolicy: managedServiceConfigs.reviewPolicy,
      acceptedRiskDays: managedServiceConfigs.acceptedRiskDays,
    })
    .from(managedServiceConfigs)
    .where(liveConfig(contractId))
  if (!config) return null
  const [
    apps,
    connections,
    targetsChangedAt,
    reach,
    schedules,
    [latestReport],
  ] = await Promise.all([
    listAppsForContracts([contractId]),
    listConnections(contractId),
    getTargetsChangedAt(contractId),
    getLatestRunReach(contractId),
    db
      .select({ id: managedServiceSchedules.id })
      .from(managedServiceSchedules)
      .where(
        and(
          eq(managedServiceSchedules.configId, contractId),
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
          eq(managedServiceRuns.configId, contractId),
          eq(managedServiceRuns.kind, 'full_report')
        )
      )
      .orderBy(desc(managedServiceRuns.startedAt))
      .limit(1),
  ])
  return {
    contractId,
    activatedAt: config.activatedAt,
    baselineRunId: config.baselineRunId,
    reviewPolicy: reviewPolicyOf(config.reviewPolicy),
    acceptedRiskDays: config.acceptedRiskDays,
    apps: apps.map(a => a.app),
    connections,
    targetsChangedAt,
    reach,
    schedules: schedules.length,
    latestReport: latestReport ?? null,
  }
}

/** Marks a completed full report as the reviewed baseline. */
export async function markBaseline(contractId: string, runId: string) {
  const [run] = await db
    .select({ id: managedServiceRuns.id })
    .from(managedServiceRuns)
    .where(
      and(
        eq(managedServiceRuns.id, runId),
        eq(managedServiceRuns.configId, contractId),
        eq(managedServiceRuns.kind, 'full_report'),
        eq(managedServiceRuns.status, 'COMPLETED')
      )
    )
  if (!run) return false
  await db
    .update(managedServiceConfigs)
    .set({ baselineRunId: run.id, updatedAt: new Date().toISOString() })
    .where(liveConfig(contractId))
  return true
}

/** Activates a contract whose setup is complete: its schedules start. */
export async function activateContract(contractId: string, userId: string) {
  const setup = await getContractSetup(contractId)
  if (!setup || !msCanActivate(setup)) return false
  const now = new Date()
  const at = now.toISOString()
  await db.transaction(async tx => {
    await tx
      .update(managedServiceConfigs)
      .set({ activatedAt: at, activatedBy: userId, updatedAt: at })
      .where(
        and(liveConfig(contractId), isNull(managedServiceConfigs.activatedAt))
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
          eq(managedServiceSchedules.configId, contractId),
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
