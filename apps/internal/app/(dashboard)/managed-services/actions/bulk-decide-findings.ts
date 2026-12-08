'use server'

import { revalidatePath } from 'next/cache'

import { requireUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import type { BulkActionResult } from '@/lib/bulk/archive-entities'
import { db, type DbTx } from '@/lib/db'
import { applyFindingDecision } from '@/lib/managed-services/apply-finding-decision'
import {
  decideFindingsTogether,
  parseBulkFindingDecision,
  type BulkFindingDecisionInput,
} from '@/lib/managed-services/bulk-finding-decision'

/**
 * The bulk bar's Decide: one decision (status, PR, note, review date, the
 * reason as a memory) for every ticked finding, each written by the
 * finding sheet's own save, in one transaction: all of them or none.
 */
export async function bulkDecideFindings(
  input: BulkFindingDecisionInput
): Promise<BulkActionResult> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')

  const parsed = parseBulkFindingDecision(input)
  if ('error' in parsed) {
    return { done: 0, failed: [], warnings: [], error: parsed.error }
  }
  const result = await decideFindingsTogether<DbTx>(
    parsed.ids,
    async work => {
      await db.transaction(work)
    },
    (tx, id) =>
      applyFindingDecision(tx, {
        id,
        values: parsed.decision,
        userId: user.id,
      })
  )
  // The root layout too: the sidebar's New-report badge.
  if (result.done > 0) revalidatePath('/', 'layout')
  return result
}
