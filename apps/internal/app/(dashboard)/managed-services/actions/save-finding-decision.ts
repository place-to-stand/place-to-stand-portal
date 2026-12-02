'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { requireUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import { db } from '@/lib/db'
import { managedServiceFindings } from '@/lib/db/schema'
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
  const { status, prUrl, note } = parsed.data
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
      await updateFindingDecision(tx, id.data, {
        status,
        decisionPrUrl: prUrl || null,
        decisionNote: note || null,
        decidedBy: decided ? user.id : null,
      })
      return readSavedVersion(tx, managedServiceFindings, id.data)
    })
    revalidatePath('/managed-services', 'layout')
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
