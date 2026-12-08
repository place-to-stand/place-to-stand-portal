'use server'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import type {
  BulkActionResult,
  BulkSelectionInput,
} from '@/lib/bulk/archive-entities'
import { parseMakeTasksInput } from '@/lib/managed-services/bulk-finding-decision'
import { bulkTaskProject } from '@/lib/managed-services/finding-task'
import { getFindingDetail } from '@/lib/queries/managed-services'

import { runBulk } from '../../_lib/run-bulk'
import { turnFindingIntoTask } from './turn-finding-into-task'

/**
 * The bulk bar's Make tasks: one task per ticked finding, each through the
 * finding sheet's Turn into task, on the project the finding is about.
 * Every task is due on `dueOn` and goes to `assigneeId` (no date and
 * nobody when none is picked); a task
 * whose project that person can't work is refused, as in the task sheet.
 * Findings that are tasks already, or whose project it can't tell, are
 * skipped and named in the toast.
 */
// permission: managed_services.manage — and each row's turnFindingIntoTask checks again
export async function bulkMakeFindingTasks(input: {
  selection: BulkSelectionInput
  assigneeId?: string | null
  dueOn?: string | null
}): Promise<BulkActionResult> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = parseMakeTasksInput(input)
  if (!parsed) {
    return { done: 0, failed: [], warnings: [], error: 'Invalid request.' }
  }

  return runBulk(parsed.ids, async id => {
    const finding = await getFindingDetail(id)
    if (!finding) return { error: 'This finding no longer exists.' }
    const plan = bulkTaskProject(finding)
    if ('error' in plan) return plan
    const result = await turnFindingIntoTask({
      id,
      projectId: plan.projectId,
      assigneeId: parsed.assigneeId,
      dueOn: parsed.dueOn,
    })
    return result.error === undefined ? {} : { error: result.error }
  })
}
