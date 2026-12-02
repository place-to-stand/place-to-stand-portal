'use client'

import { useMemo } from 'react'
import { usePathname } from 'next/navigation'

import { Badge } from '@placetostand/ui/badge'
import { formatRelativeTime } from '@placetostand/ui/dates'
import { EmptyState } from '@placetostand/ui/empty-state'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'
import { EmptyValue } from '@/components/table/empty-value'
import {
  RecordRowAction,
  RecordRowActions,
} from '@/components/table/record-row-action'
import { RecordContextMenu } from '@/components/table/record-context-menu'
import {
  BulkActionBar,
  RowSelectionProvider,
  SelectAllHead,
  SelectRowCell,
  useRowSelection,
} from '@/components/table/bulk-select'
import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { SortableTableHead } from '@/components/table-toolbar/sortable-table-head'
import { useListParams } from '@/hooks/use-list-params'
import { BOARD_COLUMNS } from '@/lib/projects/board/board-constants'
import {
  getTaskStatusLabel,
  getTaskStatusToken,
} from '@/lib/projects/task-status'
import { parseSortParam } from '@/lib/pagination/sort'
import { ARCHIVED_ROW_CLASS } from '@/lib/table/archived-row'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { sortRows } from '@/lib/table/sort-rows'
import { matchesSearch } from '@/lib/search/text-match'
import type { TaskWithRelations } from '@/lib/types'
import { cn } from '@/lib/utils'

import type { RenderAssigneeFn } from '../../../../../../lib/projects/board/board-selectors'
import { formatDueDate, summarizeAssignees } from './archive-tab-helpers'

type ArchivedTasksSectionProps = {
  tasks: TaskWithRelations[]
  canManageTasks: boolean
  renderAssignees: RenderAssigneeFn
  onEditTask: (task: TaskWithRelations) => void
  onRestoreTask: (taskId: string) => void
  /** The task whose restore is saving, if any. */
  restoringTaskId: string | null
}

const STATUS_VALUES = BOARD_COLUMNS.map(column => column.id) as string[]

// The table is in memory, so the parsed `?sort=` sorts the fetched list, as
// on the Leads archive.
const SORT_FIELDS = ['task', 'assignees', 'status', 'due', 'archived'] as const
const DEFAULT_SORT = { field: 'archived', direction: 'desc' } as const

function isSortValue(value: string): boolean {
  const [field, direction] = value.split(':')
  return (
    (SORT_FIELDS as readonly string[]).includes(field) &&
    (direction === 'asc' || direction === 'desc')
  )
}

const isStatus = (value: string | undefined): value is string =>
  Boolean(value && STATUS_VALUES.includes(value))

/** A project's archived tasks, laid out like every other Archive tab. */
export function ArchivedTasksSection({
  tasks,
  canManageTasks,
  renderAssignees,
  onEditTask,
  onRestoreTask,
  restoringTaskId,
}: ArchivedTasksSectionProps) {
  const pathname = usePathname()
  // The table filters what the page already holds, so the params never
  // ask the server for the page again.
  const { update, getParam, hasActiveFilters, reset } = useListParams({
    basePath: pathname,
    resetKeys: [],
    filters: { status: { isValid: isStatus }, q: {} },
    shallowKeys: ['q', 'status', 'sort'],
  })

  const rawStatus = getParam('status')
  const statusFilter = isStatus(rawStatus) ? rawStatus : undefined
  const searchQuery = getParam('q')?.trim() || undefined
  const rawSort = getParam('sort')
  const sortParam = rawSort && isSortValue(rawSort) ? rawSort : undefined
  const sort = parseSortParam(sortParam, SORT_FIELDS, DEFAULT_SORT)

  // Only the statuses the archive holds: a task keeps its last status.
  const statusOptions = useMemo(() => {
    const present = new Set<string>(tasks.map(task => task.status))
    return STATUS_VALUES.filter(value => present.has(value)).map(value => ({
      value,
      label: getTaskStatusLabel(value),
      badgeClassName: getTaskStatusToken(value),
    }))
  }, [tasks])

  const visibleTasks = useMemo(() => {
    const filtered = tasks.filter(
      task =>
        (!statusFilter || task.status === statusFilter) &&
        matchesSearch([task.title, task.lead?.name], searchQuery)
    )
    return sortRows(
      filtered,
      task => {
        switch (sort.field) {
          case 'task':
            return task.title
          case 'assignees':
            return renderAssignees(task)[0]?.name ?? null
          case 'status':
            // The board's column order.
            return STATUS_VALUES.indexOf(task.status)
          case 'due':
            return task.due_on ?? null
          case 'archived':
            return Date.parse(task.deleted_at ?? task.updated_at)
        }
      },
      sort.direction
    )
  }, [renderAssignees, searchQuery, sort, statusFilter, tasks])

  const selection = useRowSelection(
    visibleTasks.map(task => task.id),
    visibleTasks.length
  )

  const sortHead = (field: string, label: string, className: string) => (
    <SortableTableHead
      field={field}
      sort={sortParam}
      defaultSort='archived:desc'
      onSortChange={next => update({ sort: next })}
      className={className}
    >
      {label}
    </SortableTableHead>
  )

  const emptyMessage =
    tasks.length === 0
      ? 'No archived tasks.'
      : 'No tasks match the current filters.'

  return (
    <>
      <FilterBar
        search={
          <SearchInput
            value={searchQuery}
            onCommit={value => update({ q: value })}
            placeholder='Search tasks…'
          />
        }
        activeFilterCount={statusFilter ? 1 : 0}
        showReset={hasActiveFilters}
        onReset={reset}
      >
        <FilterSelect
          value={statusFilter}
          onChange={value => update({ status: value })}
          placeholder='All statuses'
          options={statusOptions}
        />
      </FilterBar>
      <div className='overflow-hidden rounded-lg border'>
        <RowSelectionProvider selection={selection} entity='task'>
          <Table
            density='compact'
            layout='fixed'
            stack
            className='md:min-w-[48rem]'
          >
            <TableHeader>
              <TableRow className='bg-muted/40'>
                <SelectAllHead />
                {sortHead('task', 'Task', '')}
                {sortHead('assignees', 'Assigned', 'w-[20%]')}
                {sortHead('status', 'Last status', 'w-[16%]')}
                {sortHead('due', 'Due', 'w-[13%]')}
                {sortHead('archived', 'Archived', 'w-[13%]')}
                <TableHead className='w-16 text-right'>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleTasks.map(task => {
                const isRestoring = restoringTaskId === task.id
                const disabledReason =
                  restoringTaskId !== null && !isRestoring
                    ? 'Please wait for the current task update to finish.'
                    : null
                const assigned = summarizeAssignees(task, renderAssignees)

                return (
                  <RecordContextMenu
                    key={task.id}
                    entity='task'
                    id={task.id}
                    onEdit={() => onEditTask(task)}
                    duplicable={canManageTasks}
                    onRestore={() => onRestoreTask(task.id)}
                    archiveDisabledReason={disabledReason}
                    pending={isRestoring}
                  >
                    <TableRow
                      {...getClickableRowProps(() => onEditTask(task))}
                      data-selected={selection.isSelected(task.id) || undefined}
                      className={cn(CLICKABLE_ROW_CLASS, ARCHIVED_ROW_CLASS)}
                    >
                      <SelectRowCell id={task.id} label={task.title} />
                      <TableCell
                        className='truncate font-medium'
                        title={task.title}
                      >
                        {task.title}
                      </TableCell>
                      <TableCell
                        label='Assigned'
                        className={cn('truncate', !assigned && 'max-md:hidden')}
                        title={assigned ?? undefined}
                      >
                        {assigned ? (
                          <span className='text-muted-foreground text-sm'>
                            {assigned}
                          </span>
                        ) : (
                          <EmptyValue />
                        )}
                      </TableCell>
                      <TableCell label='Last status'>
                        <Badge
                          variant='outline'
                          className={getTaskStatusToken(task.status)}
                        >
                          {getTaskStatusLabel(task.status)}
                        </Badge>
                      </TableCell>
                      <TableCell
                        label='Due'
                        className={cn(!task.due_on && 'max-md:hidden')}
                      >
                        {task.due_on ? (
                          <span className='text-muted-foreground text-sm'>
                            {formatDueDate(task.due_on)}
                          </span>
                        ) : (
                          <EmptyValue />
                        )}
                      </TableCell>
                      <TableCell label='Archived'>
                        <span className='text-muted-foreground text-sm'>
                          {formatRelativeTime(
                            task.deleted_at ?? task.updated_at
                          )}
                        </span>
                      </TableCell>
                      <TableCell className='text-right max-md:ml-auto'>
                        <RecordRowActions>
                          <RecordRowAction
                            kind='restore'
                            entity='task'
                            onClick={() => onRestoreTask(task.id)}
                            disabled={Boolean(disabledReason)}
                            disabledReason={disabledReason}
                            pending={isRestoring}
                          />
                        </RecordRowActions>
                      </TableCell>
                    </TableRow>
                  </RecordContextMenu>
                )
              })}
              {visibleTasks.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className='p-4'>
                    <EmptyState message={emptyMessage} />
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </RowSelectionProvider>
      </div>
      <BulkActionBar
        selection={selection}
        entity='task'
        mode='archive'
        nameOf={id => visibleTasks.find(task => task.id === id)?.title}
      />
    </>
  )
}
