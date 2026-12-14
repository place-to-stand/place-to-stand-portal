import 'server-only'

import { revalidatePath } from 'next/cache'

import { assertCan } from '@/lib/auth/permissions'
import type { AppUser } from '@/lib/auth/session'
import type { BulkActionResult } from '@/lib/bulk/archive-entities'
import { db, type DbTx } from '@/lib/db'
import { applyFindingDecision } from '@/lib/managed-services/apply-finding-decision'
import {
  decideFindingsTogether,
  parseBulkFindingDecision,
} from './bulk-finding-decision'

/**
 * One decision (status, PR, note, review date, the reason as a memory) for
 * one or more findings, attributed to `user`: the portal's bulk bar and the
 * MCP decision tools both run it. Each finding is written by the finding
 * sheet's own save (`applyFindingDecision`), in one transaction: all of
 * them or none. `nameFinding` puts the failing finding's id before its
 * reason, for callers that can't see which ticked row it was; `keepPr`
 * keeps each finding's PR when the decision gives none.
 */
// permission: managed_services.manage — asserted here for every caller
export async function decideFindings(
  user: AppUser,
  input: unknown,
  {
    nameFinding = false,
    keepPr = false,
  }: { nameFinding?: boolean; keepPr?: boolean } = {}
): Promise<BulkActionResult> {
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
    async (tx, id) => {
      try {
        return await applyFindingDecision(tx, {
          id,
          values: parsed.decision,
          userId: user.id,
          keepPr,
        })
      } catch (error) {
        if (!nameFinding || !(error instanceof Error)) throw error
        throw new Error(`Finding ${id}: ${error.message}`, { cause: error })
      }
    }
  )
  // The root layout too: the sidebar's New-report badge.
  if (result.done > 0) revalidatePath('/', 'layout')
  return result
}
