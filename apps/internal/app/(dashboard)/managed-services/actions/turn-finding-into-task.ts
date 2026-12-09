'use server'

import { and, eq, isNull, notExists, or } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import { db } from '@/lib/db'
import { managedServiceFindings, tasks } from '@/lib/db/schema'
import {
  findingTaskDraft,
  findingTaskFields,
  findingTaskOptionsSchema,
} from '@/lib/managed-services/finding-task'
import { getFindingDetail } from '@/lib/queries/managed-services'
import { managedFindingHref } from '@/lib/sheets/hrefs'
import { archiveTask } from '@/lib/tasks/archive-task'
import { revalidateTaskViews } from '@/lib/tasks/revalidate-task-views'
import { saveTaskForActor } from '@/lib/tasks/save-task-core'

export type TurnFindingIntoTaskResult =
  | { taskId: string; error?: undefined }
  | { error: string; taskId?: undefined }

const inputSchema = findingTaskOptionsSchema.extend({
  id: z.uuid(),
  projectId: z.uuid(),
})

/**
 * Makes a task from a finding on one of its contract's projects: the
 * finding's title, and its evidence, suggested fix and a link back in the
 * description. The task starts On deck, due on `dueOn` (no due date when
 * none is picked), assigned to `assigneeId` (nobody when none is picked), refused like the task sheet's save if that person
 * can't take a task on the project. The finding points at it. A finding has
 * at most one live task.
 */
export async function turnFindingIntoTask(input: {
  id: string
  projectId: string
  assigneeId?: string | null
  /** `YYYY-MM-DD`; none by default. */
  dueOn?: string | null
}): Promise<TurnFindingIntoTaskResult> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]
    return {
      error:
        field === 'dueOn'
          ? 'Pick a due date.'
          : field === 'assigneeId'
            ? 'Pick who gets the task.'
            : 'Pick a project for the task.',
    }
  }

  const finding = await getFindingDetail(parsed.data.id)
  if (!finding) return { error: 'This finding no longer exists.' }
  if (finding.task) return { error: 'This finding is already a task.' }
  if (!finding.projects.some(p => p.id === parsed.data.projectId)) {
    return { error: 'Pick one of this contract’s projects.' }
  }

  const draft = findingTaskDraft(
    finding,
    managedFindingHref(finding.contractSlug, finding.id)
  )
  const result = await saveTaskForActor(
    user,
    {
      projectId: parsed.data.projectId,
      title: draft.title,
      description: draft.description,
      status: 'ON_DECK',
      ...findingTaskFields(parsed.data),
      attachments: { toAttach: [], toRemove: [] },
    },
    'ADMIN_UI'
  )
  if (!result.taskId) {
    return { error: result.error ?? 'Unable to create the task.' }
  }

  // Claim the finding for this task, unless someone else just did (or its
  // earlier task is still live): then this one is a duplicate.
  const liveTask = db
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(eq(tasks.id, managedServiceFindings.taskId), isNull(tasks.deletedAt))
    )
  const claimed = await db
    .update(managedServiceFindings)
    .set({ taskId: result.taskId })
    .where(
      and(
        eq(managedServiceFindings.id, finding.id),
        or(isNull(managedServiceFindings.taskId), notExists(liveTask))
      )
    )
    .returning({ id: managedServiceFindings.id })
  if (!claimed.length) {
    await archiveTask(user, result.taskId).catch(error =>
      console.error('Failed to archive duplicate finding task', error)
    )
    return { error: 'This finding was just turned into a task.' }
  }

  revalidateTaskViews()
  revalidatePath('/managed-services', 'layout')
  return { taskId: result.taskId }
}
