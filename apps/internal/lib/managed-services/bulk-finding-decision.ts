import { z } from 'zod'

import {
  BULK_ACTION_LIMIT,
  type BulkActionResult,
} from '../bulk/archive-entities'
import { MS_DECISION_STATUS_VALUES } from './constants'
import { findingTaskOptionsSchema } from './finding-task'
import {
  findingDecisionSchema,
  type FindingDecisionValues,
} from './finding-decision-form'

/**
 * One decision for several findings (the report's and the Findings list's
 * bulk bar): ticked ids only, never "every match", and only the statuses a
 * person picks (runs set Resolved and Not reproduced). The decision itself
 * is checked by the finding sheet's own schema, so the same rules apply
 * (Fixed in production needs a PR or a note, an ignored one a reason).
 */
/** Ticked findings: ids only, never "every match". */
const findingIdsSchema = z.object({
  kind: z.literal('ids'),
  ids: z.array(z.uuid()).min(1).max(BULK_ACTION_LIMIT),
})

// Who every task goes to and when it's due; neither by default.
const makeTasksSchema = findingTaskOptionsSchema.extend({
  selection: findingIdsSchema,
})

/**
 * Make tasks: the ticked ids (each once), who gets the tasks and when
 * they're due (null: nobody, no date), or null for a bad request.
 */
export function parseMakeTasksInput(input: unknown): {
  ids: string[]
  assigneeId: string | null
  dueOn: string | null
} | null {
  const parsed = makeTasksSchema.safeParse(input)
  if (!parsed.success) return null
  return {
    ids: [...new Set(parsed.data.selection.ids)],
    assigneeId: parsed.data.assigneeId ?? null,
    dueOn: parsed.data.dueOn || null,
  }
}

const bulkFindingDecisionSchema = z.object({
  selection: findingIdsSchema,
  decision: findingDecisionSchema.refine(
    v => MS_DECISION_STATUS_VALUES.includes(v.status),
    {
      path: ['status'],
      message:
        'Choose open, fixed in production, accepted risk or false positive.',
    }
  ),
})

export type BulkFindingDecisionInput = {
  selection: { kind: 'ids'; ids: string[] } | { kind: 'matching' }
  decision: FindingDecisionValues
}

/** The ids (each once) and the decision, or the first reason it's refused. */
export function parseBulkFindingDecision(
  input: unknown
): { ids: string[]; decision: FindingDecisionValues } | { error: string } {
  const parsed = bulkFindingDecisionSchema.safeParse(input)
  if (!parsed.success) {
    const issue =
      parsed.error.issues.find(i => i.path[0] === 'decision') ??
      parsed.error.issues[0]
    return {
      error: issue?.path[0] === 'decision' ? issue.message : 'Invalid request.',
    }
  }
  return {
    ids: [...new Set(parsed.data.selection.ids)],
    decision: parsed.data.decision,
  }
}

const failedResult = (error: string): BulkActionResult => ({
  done: 0,
  failed: [],
  warnings: [],
  error,
})

/**
 * Applies the decision to every finding inside one transaction, each
 * through the finding sheet's own save (`applyOne`): all of them or none.
 * A finding that can't take it (gone, a status only runs set) rolls the
 * lot back and its reason is the toast's.
 */
export async function decideFindingsTogether<Tx>(
  ids: string[],
  transaction: (work: (tx: Tx) => Promise<void>) => Promise<void>,
  applyOne: (tx: Tx, id: string) => Promise<unknown>
): Promise<BulkActionResult> {
  try {
    await transaction(async tx => {
      for (const id of ids) await applyOne(tx, id)
    })
  } catch (error) {
    return failedResult(
      error instanceof Error && error.message ? error.message : 'Unknown error.'
    )
  }
  return { done: ids.length, failed: [], warnings: [] }
}
