import 'server-only'

import { and, eq, isNull } from 'drizzle-orm'

import type { DbTx } from '@/lib/db'
import { managedServiceFindings, managedServiceMemories } from '@/lib/db/schema'
import { MS_RUN_SET_STATUSES } from '@/lib/managed-services/constants'
import { decisionMemory } from '@/lib/managed-services/decision-memory'
import type { FindingDecisionValues } from '@/lib/managed-services/finding-decision-form'
import type { MsFindingStatus } from '@/lib/managed-services/types'
import { updateFindingDecision } from '@/lib/queries/managed-services'
import {
  lockForSave,
  readSavedVersion,
} from '@/lib/sheets/save-conflict/server'

/**
 * The reason as a memory, scoped to the finding and its repo. Skipped when
 * the finding already has a memory with the same text (a repeat save).
 */
async function saveDecisionMemory(
  tx: DbTx,
  findingId: string,
  status: MsFindingStatus,
  reason: string,
  userId: string
) {
  const [finding] = await tx
    .select({
      configId: managedServiceFindings.configId,
      key: managedServiceFindings.key,
      title: managedServiceFindings.title,
    })
    .from(managedServiceFindings)
    .where(eq(managedServiceFindings.id, findingId))
  if (!finding) return
  const [same] = await tx
    .select({ id: managedServiceMemories.id })
    .from(managedServiceMemories)
    .where(
      and(
        eq(managedServiceMemories.findingId, findingId),
        eq(managedServiceMemories.body, reason),
        isNull(managedServiceMemories.deletedAt)
      )
    )
    .limit(1)
  if (same) return
  const memory = decisionMemory(finding, status, reason)
  await tx.insert(managedServiceMemories).values({
    configId: finding.configId,
    kind: 'DECISION',
    findingId,
    createdBy: userId,
    ...memory,
  })
}

/**
 * Writes a person's decision on one finding inside the caller's
 * transaction: its status, PR, note and review date, plus the reason as a
 * memory when asked. The finding sheet's Save and the bulk decision both
 * run it, so both follow the same rules. Throws (rolling the transaction
 * back) when the finding is gone, or when it would pick a status only runs
 * set; a stale `expectedUpdatedAt` throws `SaveConflictError`.
 */
export async function applyFindingDecision(
  tx: DbTx,
  {
    id,
    values,
    userId,
    expectedUpdatedAt,
  }: {
    id: string
    values: FindingDecisionValues
    userId: string
    expectedUpdatedAt?: string
  }
): Promise<string | null> {
  const { status, prUrl, note, riskExpiresOn, saveAsMemory } = values
  const decided = status !== 'OPEN' || Boolean(prUrl || note)
  const found = await lockForSave(
    tx,
    managedServiceFindings,
    id,
    expectedUpdatedAt
  )
  if (!found) throw new Error('This finding no longer exists.')
  // Only runs set Resolved and Not reproduced; a person can keep one, not
  // choose it.
  if (MS_RUN_SET_STATUSES.includes(status)) {
    const [row] = await tx
      .select({ status: managedServiceFindings.status })
      .from(managedServiceFindings)
      .where(eq(managedServiceFindings.id, id))
    if (row?.status !== status) {
      throw new Error(
        'Choose open, fixed in production, accepted risk or false positive.'
      )
    }
  }
  if (
    saveAsMemory &&
    note &&
    (status === 'ACCEPTED_RISK' || status === 'FALSE_POSITIVE')
  ) {
    await saveDecisionMemory(tx, id, status, note, userId)
  }
  await updateFindingDecision(tx, id, {
    status,
    decisionPrUrl: prUrl || null,
    decisionNote: note || null,
    decidedBy: decided ? userId : null,
    riskExpiresOn:
      status === 'ACCEPTED_RISK' && riskExpiresOn ? riskExpiresOn : null,
  })
  return readSavedVersion(tx, managedServiceFindings, id)
}
