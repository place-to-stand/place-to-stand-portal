import { Badge } from '@placetostand/ui/badge'
import { formatRelativeTime } from '@placetostand/ui/dates'
import { TableCell } from '@placetostand/ui/table'
import { EmptyValue } from '@/components/table/empty-value'
import type { ListCells } from '@/components/table/list-columns'
import {
  getTaskStatusLabel,
  getTaskStatusToken,
} from '@/lib/projects/task-status'
import type { RenderAssigneeFn } from '@/lib/projects/board/board-selectors'
import type { TaskWithRelations } from '@/lib/types'
import { cn } from '@/lib/utils'

import { formatDueDate, summarizeAssignees } from './archive-tab-helpers'
import type { ArchivedTaskColumnId } from './list-columns'

/** One cell per column, keyed by column id. */
export function archivedTaskCells(
  renderAssignees: RenderAssigneeFn
): ListCells<TaskWithRelations, ArchivedTaskColumnId> {
  return {
    task: task => (
      <TableCell className='truncate font-medium' title={task.title}>
        {task.title}
      </TableCell>
    ),
    assignees: task => {
      const assigned = summarizeAssignees(task, renderAssignees)
      return (
        <TableCell
          label='Assigned'
          className={cn('truncate', !assigned && 'max-md:hidden')}
          title={assigned ?? undefined}
        >
          {assigned ? (
            <span className='text-muted-foreground text-sm'>{assigned}</span>
          ) : (
            <EmptyValue />
          )}
        </TableCell>
      )
    },
    status: task => (
      <TableCell label='Last status'>
        <Badge variant='outline' className={getTaskStatusToken(task.status)}>
          {getTaskStatusLabel(task.status)}
        </Badge>
      </TableCell>
    ),
    due: task => (
      <TableCell label='Due' className={cn(!task.due_on && 'max-md:hidden')}>
        {task.due_on ? (
          <span className='text-muted-foreground text-sm'>
            {formatDueDate(task.due_on)}
          </span>
        ) : (
          <EmptyValue />
        )}
      </TableCell>
    ),
    archived: task => (
      <TableCell label='Archived'>
        <span className='text-muted-foreground text-sm'>
          {formatRelativeTime(task.deleted_at ?? task.updated_at)}
        </span>
      </TableCell>
    ),
  }
}
