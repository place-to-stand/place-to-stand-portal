'use server'

import { requireUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import type { BulkActionResult } from '@/lib/bulk/archive-entities'
import type { BulkFindingDecisionInput } from '@/lib/managed-services/bulk-finding-decision'
import { decideFindings } from '@/lib/managed-services/decide-findings'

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
  return decideFindings(user, input)
}
