import 'server-only'

import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'

import { db, type DbTx } from '@/lib/db'
import {
  managedServiceConfigs,
  managedServiceFindings,
  managedServiceMemories,
  managedServiceRunFindings,
  managedServiceRuns,
  tasks,
  users,
} from '@/lib/db/schema'
import {
  findingFoundIn,
  findingProjectId,
} from '@/lib/managed-services/finding-task'
import type {
  MsFindingDetail,
  MsFindingTask,
  MsFindingRow,
  MsFindingStatus,
  MsJob,
  MsMemoryKind,
  MsRunKind,
} from '@/lib/managed-services/types'

import { listAppsForContracts } from './clients'
import { findingLiveTask, findingRowFields } from './finding-fields'

export async function listFindings(
  contractId: string
): Promise<MsFindingRow[]> {
  const rows = await db
    .select(findingRowFields())
    .from(managedServiceFindings)
    .where(eq(managedServiceFindings.configId, contractId))
  return rows.map(r => ({ ...r, job: r.job as MsJob }))
}

/** Findings' live tasks by id (null: none). */
export async function listFindingLiveTasks(
  ids: string[]
): Promise<Record<string, MsFindingTask | null>> {
  const rows = await db
    .select({ id: managedServiceFindings.id, liveTask: findingLiveTask() })
    .from(managedServiceFindings)
    .where(inArray(managedServiceFindings.id, ids))
  return Object.fromEntries(rows.map(r => [r.id, r.liveTask]))
}

export async function getFindingDetail(
  id: string
): Promise<MsFindingDetail | null> {
  const [row] = await db
    .select({
      ...findingRowFields(),
      contractName: managedServiceConfigs.name,
      contractSlug: managedServiceConfigs.slug,
      acceptedRiskDays: managedServiceConfigs.acceptedRiskDays,
      evidence: managedServiceFindings.evidence,
      suggestedFix: managedServiceFindings.suggestedFix,
      missedRuns: managedServiceFindings.missedRuns,
      updatedAt: managedServiceFindings.updatedAt,
      decisionNote: managedServiceFindings.decisionNote,
      decisionPrUrl: managedServiceFindings.decisionPrUrl,
      decidedBy: users.email,
      decisionAgentName: managedServiceFindings.decisionAgentName,
      decidedAt: managedServiceFindings.decidedAt,
      riskExpiresOn: managedServiceFindings.riskExpiresOn,
      contractId: managedServiceFindings.configId,
      taskId: tasks.id,
      taskTitle: tasks.title,
      taskStatus: tasks.status,
      taskProjectId: tasks.projectId,
    })
    .from(managedServiceFindings)
    .innerJoin(
      managedServiceConfigs,
      eq(managedServiceConfigs.id, managedServiceFindings.configId)
    )
    .leftJoin(users, eq(users.id, managedServiceFindings.decidedBy))
    .leftJoin(
      tasks,
      and(eq(tasks.id, managedServiceFindings.taskId), isNull(tasks.deletedAt))
    )
    .where(eq(managedServiceFindings.id, id))
  if (!row) return null
  const {
    contractId,
    taskId,
    taskTitle,
    taskStatus,
    taskProjectId,
    ...finding
  } = row
  const apps = (await listAppsForContracts([contractId])).map(a => a.app)

  const history = await db
    .select({
      runId: managedServiceRuns.id,
      runKind: managedServiceRuns.kind,
      startedAt: managedServiceRuns.startedAt,
      kind: managedServiceRunFindings.kind,
      severity: managedServiceRunFindings.severity,
      evidence: managedServiceRunFindings.evidence,
      verified: managedServiceRunFindings.verified,
    })
    .from(managedServiceRunFindings)
    .innerJoin(
      managedServiceRuns,
      eq(managedServiceRuns.id, managedServiceRunFindings.runId)
    )
    .where(eq(managedServiceRunFindings.findingId, id))
    .orderBy(desc(managedServiceRuns.startedAt))
  const memories = await db
    .select({
      id: managedServiceMemories.id,
      title: managedServiceMemories.title,
      kind: managedServiceMemories.kind,
    })
    .from(managedServiceMemories)
    .where(
      and(
        eq(managedServiceMemories.findingId, id),
        isNull(managedServiceMemories.deletedAt)
      )
    )
    .orderBy(desc(managedServiceMemories.createdAt))

  return {
    ...finding,
    job: row.job as MsJob,
    contractSlug: row.contractSlug,
    task:
      taskId && taskTitle
        ? {
            id: taskId,
            title: taskTitle,
            status: String(taskStatus),
            projectName:
              apps.find(a => a.projectId === taskProjectId)?.name ?? null,
          }
        : null,
    projects: apps.map(a => ({ id: a.projectId, name: a.name })),
    suggestedProjectId: findingProjectId(apps, row.key),
    foundIn: findingFoundIn(apps, row.key),
    memories: memories.map(m => ({ ...m, kind: m.kind as MsMemoryKind })),
    history: history.map(h => ({ ...h, runKind: h.runKind as MsRunKind })),
  }
}

/** A person's decision on a finding: status, the PR that addressed it, a note. */
export async function updateFindingDecision(
  tx: DbTx,
  id: string,
  values: {
    status: MsFindingStatus
    decisionPrUrl: string | null
    decisionNote: string | null
    decidedBy: string | null
    decisionAgentName: string | null
    riskExpiresOn: string | null
  }
) {
  await tx
    .update(managedServiceFindings)
    .set({
      ...values,
      // Dated when the status changes, so editing the note or PR doesn't
      // restart an accepted risk's expiry.
      decidedAt: values.decidedBy
        ? sql`case when ${managedServiceFindings.status} = ${values.status} and ${managedServiceFindings.decidedAt} is not null then ${managedServiceFindings.decidedAt} else now() end`
        : null,
      // Verifying a fix counts runs from when it was marked fixed.
      ...(values.status === 'FIXED_IN_PRODUCTION'
        ? {
            missedRuns: sql`case when ${managedServiceFindings.status} = 'FIXED_IN_PRODUCTION' then ${managedServiceFindings.missedRuns} else 0 end`,
          }
        : {}),
      updatedAt: sql`now()`,
    })
    .where(eq(managedServiceFindings.id, id))
}
