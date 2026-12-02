import { Badge } from '@placetostand/ui/badge'
import {
  RecordRowAction,
  RecordRowActions,
} from '@/components/table/record-row-action'
import { RecordContextMenu } from '@/components/table/record-context-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'
import type { TaskWithRelations } from '@/lib/types'
import {
  getTaskStatusLabel,
  getTaskStatusToken,
} from '@/lib/projects/task-status'
import { cn } from '@/lib/utils'

import type { RenderAssigneeFn } from '../../../../../../lib/projects/board/board-selectors'
import { ArchiveTaskDataCells } from './archive-task-data-cells'
import { useArchiveTaskSort } from './archive-task-sort'
import { PagePanel } from '@/components/layout/page-panel'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'

type ArchivedTasksSectionProps = {
  tasks: TaskWithRelations[]
  canManageTasks: boolean
  renderAssignees: RenderAssigneeFn
  onEditTask: (task: TaskWithRelations) => void
  onRestoreTask: (taskId: string) => void
  activeSheetTaskId: string | null
  /** The task whose restore is saving, if any. */
  restoringTaskId: string | null
}

const ARCHIVED_BADGE = getTaskStatusToken('ARCHIVED')

export function ArchivedTasksSection({
  tasks,
  canManageTasks,
  renderAssignees,
  onEditTask,
  onRestoreTask,
  activeSheetTaskId,
  restoringTaskId,
}: ArchivedTasksSectionProps) {
  const { sorted, heads } = useArchiveTaskSort(tasks)
  return (
    <PagePanel flush>
      <div className='border-b px-4 py-3'>
        <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
          <div className='flex flex-col gap-2'>
            <div className='flex items-center gap-2'>
              <Badge variant='outline' className={cn(ARCHIVED_BADGE)}>
                {getTaskStatusLabel('ARCHIVED')}
              </Badge>
              <span className='text-muted-foreground text-xs'>
                {tasks.length}
              </span>
            </div>
            <p className='text-muted-foreground text-xs'>
              Archived tasks stay for reference. Restore one to put it back on
              the board.
            </p>
          </div>
        </div>
      </div>
      <div className='px-2 pt-1 pb-2'>
        <Table density='compact' stack>
          <TableHeader>
            <TableRow className='bg-muted/40'>
              {heads}
              <TableHead className='text-right'>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tasks.length === 0 ? (
              <TableRow>
                <TableCell
                  className='text-muted-foreground py-8 text-center text-sm'
                  colSpan={6}
                >
                  No archived tasks yet.
                </TableCell>
              </TableRow>
            ) : (
              sorted.map(task => {
                const isRestoreAction = restoringTaskId === task.id
                const blockOtherActions =
                  restoringTaskId !== null && restoringTaskId !== task.id
                const disabledReason = blockOtherActions
                  ? 'Please wait for the current task update to finish.'
                  : null
                const isActive = task.id === activeSheetTaskId

                return (
                  <RecordContextMenu
                    key={task.id}
                    entity='task'
                    id={task.id}
                    onEdit={() => onEditTask(task)}
                    duplicable={canManageTasks}
                    onRestore={() => onRestoreTask(task.id)}
                    archiveDisabledReason={disabledReason}
                    pending={isRestoreAction}
                  >
                    <TableRow
                      data-selected={isActive || undefined}
                      {...getClickableRowProps(() => onEditTask(task))}
                      className={cn(
                        'group transition-colors',
                        CLICKABLE_ROW_CLASS,
                        isActive ? 'bg-primary/5' : 'hover:bg-muted/50'
                      )}
                    >
                      <ArchiveTaskDataCells
                        task={task}
                        renderAssignees={renderAssignees}
                      />
                      <TableCell className='text-right max-md:ml-auto'>
                        <RecordRowActions>
                          <RecordRowAction
                            kind='restore'
                            entity='task'
                            onClick={() => onRestoreTask(task.id)}
                            disabled={Boolean(disabledReason)}
                            disabledReason={disabledReason}
                            pending={isRestoreAction}
                          />
                        </RecordRowActions>
                      </TableCell>
                    </TableRow>
                  </RecordContextMenu>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
    </PagePanel>
  )
}
