import 'server-only'

import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'

import { assertCan } from '@/lib/auth/permissions'
import type { AppUser } from '@/lib/auth/session'
import { db } from '@/lib/db'
import { tasks } from '@/lib/db/schema'
import { BadRequestError, NotFoundError } from '@/lib/errors/http'
import { ensureTaskWorkAccess } from '@/lib/projects/access'
import { getFindingDetail } from '@/lib/queries/managed-services'
import { claimFindingsForTask } from '@/lib/queries/managed-services/finding-task-claim'
import { archiveTask } from '@/lib/tasks/archive-task'
import { revalidateTaskViews } from '@/lib/tasks/revalidate-task-views'
import { saveTaskForActor } from '@/lib/tasks/save-task-core'
import type { ActivitySourceValue } from '@/lib/types'

import { findingTaskFields, findingsTaskDraft } from './finding-task'
import {
  findingsAreAbout,
  planFindingTasks,
  type FindingTasksTogether,
} from './finding-task-plan'
import type { MsFindingDetail } from './types'

/**
 * Making tasks from findings and pointing the findings at them: the bulk
 * bar's Make tasks (shared tasks) and Claude's make_finding_tasks both run
 * this, so the task's title and description, its project, the assignee
 * check and what is skipped are the same either way.
 */

type FindingRef = { id: string; number: number }

export type FindingTasksResult = {
  /** Each task made or used, and the findings now pointing at it. */
  tasks: { id: string; findings: FindingRef[] }[]
  /** Findings left as they were, with why (`number` null when gone). */
  failed: { id: string; number: number | null; error: string }[]
}

const ref = (f: MsFindingDetail): FindingRef => ({ id: f.id, number: f.number })

async function loadFindings(ids: string[]) {
  const unique = [...new Set(ids)]
  const details = await Promise.all(unique.map(id => getFindingDetail(id)))
  return { ids: unique, details }
}

function refresh(result: FindingTasksResult) {
  if (!result.tasks.some(t => t.findings.length)) return
  revalidateTaskViews()
  revalidatePath('/managed-services', 'layout')
}

/**
 * Makes On deck tasks from findings (`planFindingTasks` says which), each
 * due on `dueOn` and given to `assigneeId` (no date and nobody when none),
 * refused as in the task sheet when that person can't work the project. A
 * task that ends up claiming no finding (someone just made theirs) is
 * archived. `strictProject`: refuse a `projectId` the findings aren't
 * about rather than pick one, before anything is made.
 */
// permission: managed_services.manage — asserted here; each task save checks the assignee
export async function makeFindingTasks(
  user: AppUser,
  input: {
    ids: string[]
    together: FindingTasksTogether
    projectId?: string | null
    assigneeId?: string | null
    dueOn?: string | null
    strictProject?: boolean
  },
  source: ActivitySourceValue
): Promise<FindingTasksResult> {
  assertCan(user, 'managed_services.manage')
  const { ids, details } = await loadFindings(input.ids)
  if (
    input.strictProject &&
    input.projectId &&
    !findingsAreAbout(details, input.projectId)
  ) {
    throw new BadRequestError(
      'None of these findings is about that project. Leave project out to use the one most of them are about.'
    )
  }
  const plan = planFindingTasks(ids, details, input.together, input.projectId)
  const numberOf = new Map(
    details.flatMap(f => (f ? [[f.id, f.number] as const] : []))
  )
  const result: FindingTasksResult = {
    tasks: [],
    failed: plan.failed.map(f => ({
      ...f,
      number: numberOf.get(f.id) ?? null,
    })),
  }
  const fields = findingTaskFields({
    assigneeId: input.assigneeId ?? null,
    dueOn: input.dueOn ?? null,
  })

  for (const { projectId, findings } of plan.groups) {
    const draft = findingsTaskDraft(findings)
    const saved = await saveTaskForActor(
      user,
      {
        projectId,
        title: draft.title,
        description: draft.description,
        status: 'ON_DECK',
        ...fields,
        attachments: { toAttach: [], toRemove: [] },
      },
      source
    )
    if (!saved.taskId) {
      const error = saved.error ?? 'Unable to create the task.'
      for (const f of findings) result.failed.push({ ...ref(f), error })
      continue
    }
    const claimed = new Set(
      await claimFindingsForTask(
        findings.map(f => f.id),
        saved.taskId
      )
    )
    for (const f of findings) {
      if (!claimed.has(f.id)) {
        result.failed.push({
          ...ref(f),
          error: 'It was just turned into a task.',
        })
      }
    }
    if (!claimed.size) {
      await archiveTask(user, saved.taskId).catch(error =>
        console.error('Failed to archive unused finding task', error)
      )
      continue
    }
    result.tasks.push({
      id: saved.taskId,
      findings: findings.filter(f => claimed.has(f.id)).map(ref),
    })
  }

  refresh(result)
  return result
}

/**
 * Points findings at a task that already exists (made without the link),
 * leaving the task as it is. Refused when the task is archived or not
 * found; findings that are gone or have a live task are skipped.
 */
// permission: managed_services.manage — asserted here; the task needs work access
export async function linkFindingsToTask(
  user: AppUser,
  input: { ids: string[]; taskId: string }
): Promise<FindingTasksResult> {
  assertCan(user, 'managed_services.manage')
  const [task] = await db
    .select({ id: tasks.id, deletedAt: tasks.deletedAt })
    .from(tasks)
    .where(eq(tasks.id, input.taskId))
    .limit(1)
  if (!task) throw new NotFoundError('Task not found.')
  if (task.deletedAt) {
    throw new BadRequestError(
      'That task is archived. Restore it first, or make a new task.'
    )
  }
  await ensureTaskWorkAccess(user, task.id)

  const { ids, details } = await loadFindings(input.ids)
  const result: FindingTasksResult = { tasks: [], failed: [] }
  const open: MsFindingDetail[] = []
  details.forEach((f, index) => {
    if (!f) {
      result.failed.push({
        id: ids[index],
        number: null,
        error: 'This finding no longer exists.',
      })
    } else if (f.task) {
      result.failed.push({
        ...ref(f),
        error:
          f.task.id === task.id
            ? 'It already points at this task.'
            : 'It is already a task.',
      })
    } else {
      open.push(f)
    }
  })

  const claimed = new Set(
    await claimFindingsForTask(
      open.map(f => f.id),
      task.id
    )
  )
  for (const f of open) {
    if (!claimed.has(f.id)) {
      result.failed.push({
        ...ref(f),
        error: 'It was just turned into a task.',
      })
    }
  }
  result.tasks.push({
    id: task.id,
    findings: open.filter(f => claimed.has(f.id)).map(ref),
  })
  refresh(result)
  return result
}
