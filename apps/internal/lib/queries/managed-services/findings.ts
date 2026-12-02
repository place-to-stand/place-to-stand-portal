import 'server-only'

import { desc, eq, sql } from 'drizzle-orm'

import { db, type DbTx } from '@/lib/db'
import {
  managedServiceConfigs,
  managedServiceFindings,
  managedServiceRunFindings,
  managedServiceRuns,
  users,
} from '@/lib/db/schema'
import type {
  MsFindingDetail,
  MsFindingRow,
  MsFindingStatus,
  MsJob,
  MsRunKind,
} from '@/lib/managed-services/types'

import { findingRowFields } from './finding-fields'

export async function listFindings(
  contractId: string
): Promise<MsFindingRow[]> {
  const rows = await db
    .select(findingRowFields())
    .from(managedServiceFindings)
    .where(eq(managedServiceFindings.configId, contractId))
  return rows.map(r => ({ ...r, job: r.job as MsJob }))
}

export async function getFindingDetail(
  id: string
): Promise<MsFindingDetail | null> {
  const [row] = await db
    .select({
      ...findingRowFields(),
      contractName: managedServiceConfigs.name,
      contractSlug: managedServiceConfigs.slug,
      evidence: managedServiceFindings.evidence,
      suggestedFix: managedServiceFindings.suggestedFix,
      missedRuns: managedServiceFindings.missedRuns,
      updatedAt: managedServiceFindings.updatedAt,
      decisionNote: managedServiceFindings.decisionNote,
      decisionPrUrl: managedServiceFindings.decisionPrUrl,
      decidedBy: users.email,
      decidedAt: managedServiceFindings.decidedAt,
    })
    .from(managedServiceFindings)
    .innerJoin(
      managedServiceConfigs,
      eq(managedServiceConfigs.id, managedServiceFindings.configId)
    )
    .leftJoin(users, eq(users.id, managedServiceFindings.decidedBy))
    .where(eq(managedServiceFindings.id, id))
  if (!row) return null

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

  return {
    ...row,
    job: row.job as MsJob,
    contractSlug: row.contractSlug,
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
  }
) {
  await tx
    .update(managedServiceFindings)
    .set({
      ...values,
      decidedAt: values.decidedBy ? sql`now()` : null,
      updatedAt: sql`now()`,
    })
    .where(eq(managedServiceFindings.id, id))
}
