'use server'

import { actionErrorMessage } from '@/lib/errors/action-error-message'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { requireUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import { db } from '@/lib/db'
import { applyFindingDecision } from '@/lib/managed-services/apply-finding-decision'
import {
  findingDecisionSchema,
  type FindingDecisionValues,
} from '@/lib/managed-services/finding-decision-form'
import { SaveConflictError } from '@/lib/sheets/save-conflict/server'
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

  try {
    const updatedAt = await db.transaction(tx =>
      applyFindingDecision(tx, {
        id: id.data,
        values: parsed.data,
        userId: user.id,
        expectedUpdatedAt: input.expectedUpdatedAt,
      })
    )
    // The root layout too: the sidebar's New-report badge.
    revalidatePath('/', 'layout')
    return { updatedAt: updatedAt ?? undefined }
  } catch (error) {
    if (error instanceof SaveConflictError) {
      // Findings have no activity log yet, so the dialog can't list changes.
      return { conflict: { savedAt: error.savedAt, changes: [] } }
    }
    console.error('Failed to save finding decision', error)
    return {
      error: actionErrorMessage(error, 'Unable to save the decision.'),
    }
  }
}
