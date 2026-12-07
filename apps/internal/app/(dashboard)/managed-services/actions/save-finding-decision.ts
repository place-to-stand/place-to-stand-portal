'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'

import { requireUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import { db } from '@/lib/db'
import type { DbTx } from '@/lib/db'
import { managedServiceFindings, managedServiceMemories } from '@/lib/db/schema'
import { MS_RUN_SET_STATUSES } from '@/lib/managed-services/constants'
import { decisionMemory } from '@/lib/managed-services/decision-memory'
import type { MsFindingStatus } from '@/lib/managed-services/types'
import {
  findingDecisionSchema,
  type FindingDecisionValues,
} from '@/lib/managed-services/finding-decision-form'
import { updateFindingDecision } from '@/lib/queries/managed-services'
import {
  lockForSave,
  readSavedVersion,
  SaveConflictError,
} from '@/lib/sheets/save-conflict/server'
import type { SaveConflict } from '@/lib/sheets/save-conflict/types'

export type SaveFindingDecisionResult = {
  updatedAt?: string
  error?: string
  fieldErrors?: Record<string, string[]>
  /** Someone saved this finding first; nothing was written. */
  conflict?: SaveConflict
}

/**
 * Saves a person's decision on a finding: its status, the PR that addressed
 * it and a note. One transaction, refused if the finding changed since the
 * sheet loaded it.
 */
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

export async function saveFindingDecision(
  input: FindingDecisionValues & { id: string; expectedUpdatedAt?: string }
): Promise<SaveFindingDecisionResult> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')

  const id = z.uuid().safeParse(input.id)
  const parsed = findingDecisionSchema.safeParse(input)
  if (!id.success) return { error: 'Unknown finding.' }
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error)
    return {
      error: formErrors[0] ?? 'Please correct the highlighted fields.',
      fieldErrors,
    }
  }
  const { status, prUrl, note, riskExpiresOn, saveAsMemory } = parsed.data
  const decided = status !== 'OPEN' || Boolean(prUrl || note)

  try {
    const updatedAt = await db.transaction(async tx => {
      const found = await lockForSave(
        tx,
        managedServiceFindings,
        id.data,
        input.expectedUpdatedAt
      )
      if (!found) throw new Error('This finding no longer exists.')
      // Only runs set Resolved and Not reproduced; a person can keep one,
      // not choose it.
      if (MS_RUN_SET_STATUSES.includes(status)) {
        const [row] = await tx
          .select({ status: managedServiceFindings.status })
          .from(managedServiceFindings)
          .where(eq(managedServiceFindings.id, id.data))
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
        await saveDecisionMemory(tx, id.data, status, note, user.id)
      }
      await updateFindingDecision(tx, id.data, {
        status,
        decisionPrUrl: prUrl || null,
        decisionNote: note || null,
        decidedBy: decided ? user.id : null,
        riskExpiresOn:
          status === 'ACCEPTED_RISK' && riskExpiresOn ? riskExpiresOn : null,
      })
      return readSavedVersion(tx, managedServiceFindings, id.data)
    })
    // The root layout too: the sidebar's New-report badge.
    revalidatePath('/', 'layout')
    return { updatedAt: updatedAt ?? undefined }
  } catch (error) {
    if (error instanceof SaveConflictError) {
      // Findings have no activity log yet, so the dialog can't list changes.
      return { conflict: { savedAt: error.savedAt, changes: [] } }
    }
    return {
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}
