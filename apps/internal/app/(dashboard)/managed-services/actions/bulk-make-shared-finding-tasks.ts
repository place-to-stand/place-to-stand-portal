'use server'

import { revalidatePath } from 'next/cache'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import type {
  BulkActionResult,
  BulkSelectionInput,
} from '@/lib/bulk/archive-entities'
import { parseMakeTasksInput } from '@/lib/managed-services/bulk-finding-decision'
import {
  bulkTaskProject,
  findingTaskFields,
  findingsTaskDraft,
} from '@/lib/managed-services/finding-task'
import type { MsFindingDetail } from '@/lib/managed-services/types'
import { getFindingDetail } from '@/lib/queries/managed-services'
import { claimFindingsForTask } from '@/lib/queries/managed-services/finding-task-claim'
import { managedFindingHref } from '@/lib/sheets/hrefs'
import { archiveTask } from '@/lib/tasks/archive-task'
import { revalidateTaskViews } from '@/lib/tasks/revalidate-task-views'
import { saveTaskForActor } from '@/lib/tasks/save-task-core'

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

  const failed: BulkActionResult['failed'] = []
  const byProject = new Map<string, MsFindingDetail[]>()
  // One task for all: findings whose project it can't tell wait to join it.
  const unplaced: MsFindingDetail[] = []
  const details = await Promise.all(parsed.ids.map(id => getFindingDetail(id)))
  details.forEach((finding, index) => {
    const id = parsed.ids[index]
    if (!finding) {
      failed.push({ id, error: 'This finding no longer exists.' })
      return
    }
    const plan = bulkTaskProject(finding)
    if ('error' in plan) {
      if (input.together === 'all' && !finding.task) unplaced.push(finding)
      else failed.push({ id, error: plan.error })
      return
    }
    byProject.set(plan.projectId, [
      ...(byProject.get(plan.projectId) ?? []),
      finding,
    ])
  })
  if (input.together === 'all') {
    const groups = [...byProject.entries()]
    // The project picked, if they're about it; else the one most of them
    // are about (the first one ticked on a tie).
    const picked = groups.some(([id]) => id === input.projectId)
      ? input.projectId
      : null
    const [projectId] = picked
      ? [picked]
      : (groups.sort(([, a], [, b]) => b.length - a.length)[0] ?? [])
    byProject.clear()
    if (projectId) {
      byProject.set(projectId, [...groups.flatMap(([, f]) => f), ...unplaced])
    } else {
      for (const f of unplaced) {
        failed.push({
          id: f.id,
          error: 'Open it to pick the project for its task.',
        })
      }
    }
  }

  let done = 0
  for (const [projectId, findings] of byProject) {
    const draft = findingsTaskDraft(
      findings.map(f => ({
        ...f,
        path: managedFindingHref(f.contractSlug, f.id),
      }))
    )
    const result = await saveTaskForActor(
      user,
      {
        projectId,
        title: draft.title,
        description: draft.description,
        status: 'ON_DECK',
        ...findingTaskFields(parsed),
        attachments: { toAttach: [], toRemove: [] },
      },
      'ADMIN_UI'
    )
    if (!result.taskId) {
      const error = result.error ?? 'Unable to create the task.'
      for (const f of findings) failed.push({ id: f.id, error })
      continue
    }
    const claimed = new Set(
      await claimFindingsForTask(
        findings.map(f => f.id),
        result.taskId
      )
    )
    for (const f of findings) {
      if (!claimed.has(f.id)) {
        failed.push({ id: f.id, error: 'It was just turned into a task.' })
      }
    }
    done += claimed.size
    if (!claimed.size) {
      await archiveTask(user, result.taskId).catch(error =>
        console.error('Failed to archive unused finding task', error)
      )
    }
  }

  if (done) {
    revalidateTaskViews()
    revalidatePath('/managed-services', 'layout')
  }
  return { done, failed, warnings: [] }
}
