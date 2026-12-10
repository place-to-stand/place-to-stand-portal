'use client'

import { Badge } from '@placetostand/ui/badge'

import { UserAvatar } from '@/components/ui/user-avatar'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import { msTaskDoneAwaitingFix } from '@/lib/managed-services/finding-tasked'
import type {
  MsFindingStatus,
  MsFindingTask,
} from '@/lib/managed-services/types'
import {
  getTaskStatusLabel,
  getTaskStatusToken,
} from '@/lib/projects/task-status'

type Tasked = { status: MsFindingStatus; liveTask: MsFindingTask | null }

/** The task's state in words: "In progress", or "Done, mark it fixed". */
export function findingTaskLabel(f: Tasked & { liveTask: MsFindingTask }) {
  return msTaskDoneAwaitingFix(f)
    ? 'Done, mark it fixed'
    : getTaskStatusLabel(f.liveTask.status)
}

const TaskIcon = ENTITY_ICONS.task

/** Who has the task, for a line of text: "Kris Crawford", "Unassigned". */
export function findingTaskAssignee({ assignee, assignees }: MsFindingTask) {
  if (!assignee) return 'Unassigned'
  const name = assignee.name ?? 'Someone'
  return assignees > 1 ? `${name} +${assignees - 1}` : name
}

/**
 * Who has the task: the assignee's avatar (initials without a photo), or
 * the task icon when nobody has it, so every tasked row shows it's tasked.
 */
export function FindingTaskAvatar({ task }: { task: MsFindingTask }) {
  if (!task.assignee) {
    return (
      <span
        role='img'
        aria-label='Task, unassigned'
        className='bg-muted text-muted-foreground flex size-5 shrink-0 items-center justify-center rounded-full'
      >
        <TaskIcon className='size-3' aria-hidden />
      </span>
    )
  }
  return (
    <UserAvatar
      userId={task.assignee.userId}
      name={task.assignee.name}
      hasPhoto={task.assignee.hasPhoto}
      size='xs'
      alt={`Assigned to ${findingTaskAssignee(task)}`}
    />
  )
}

/**
 * A finding's task at a glance (the Findings list's Task column): the
 * assignee's avatar, if anyone has it, and the task's status. A Done
 * task on a finding that's still Open reads "Done, mark it fixed": a person
 * marks it Fixed in production, and a scan resolves it.
 */
export function FindingTaskChip({ finding }: { finding: Tasked }) {
  const task = finding.liveTask
  if (!task) return null
  return (
    <span className='flex min-w-0 items-center gap-1.5'>
      {/* Its Task column already says it's a task: no icon when unassigned. */}
      {task.assignee ? <FindingTaskAvatar task={task} /> : null}
      <Badge variant='outline' className={getTaskStatusToken(task.status)}>
        {findingTaskLabel({ ...finding, liveTask: task })}
      </Badge>
    </span>
  )
}
