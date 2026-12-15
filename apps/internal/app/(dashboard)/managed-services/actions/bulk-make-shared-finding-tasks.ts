'use server'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import type {
  BulkActionResult,
  BulkSelectionInput,
} from '@/lib/bulk/archive-entities'
import { parseMakeTasksInput } from '@/lib/managed-services/bulk-finding-decision'
import { makeFindingTasks } from '@/lib/managed-services/make-finding-tasks'

/**
 * The bulk bar's Make tasks when findings share tasks, On deck, with a
 * section per finding. `together: 'project'`: one task per project (a task
 * belongs to one project, so findings on two projects make two tasks).
 * `'all'`: one task for every ticked finding, on `projectId` (one of the
 * projects they're about; by default the one most of them are about).
 * Findings whose project it can't tell go in too.
 * Every task is due on `dueOn` and goes to `assigneeId` (no date and nobody
 * when none is picked), refused as in the task sheet when that person can't
 * work the project. Findings that are tasks already, or whose project it
 * can't tell, are skipped and named in the toast. `done` counts findings.
 * The work is `makeFindingTasks`, which Claude's make_finding_tasks shares.
 */
// permission: managed_services.manage — and each task save checks the assignee
export async function bulkMakeSharedFindingTasks(input: {
  selection: BulkSelectionInput
  together: 'project' | 'all'
  /** `together: 'all'`: the project for the task. */
  projectId?: string | null
  assigneeId?: string | null
  dueOn?: string | null
}): Promise<BulkActionResult> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = parseMakeTasksInput(input)
  if (!parsed || (input.together !== 'project' && input.together !== 'all')) {
    return { done: 0, failed: [], warnings: [], error: 'Invalid request.' }
  }

  const result = await makeFindingTasks(
    user,
    {
      ids: parsed.ids,
      together: input.together,
      projectId: input.projectId,
      assigneeId: parsed.assigneeId,
      dueOn: parsed.dueOn,
    },
    'ADMIN_UI'
  )
  return {
    done: result.tasks.reduce((n, t) => n + t.findings.length, 0),
    failed: result.failed.map(({ id, error }) => ({ id, error })),
    warnings: [],
  }
}
