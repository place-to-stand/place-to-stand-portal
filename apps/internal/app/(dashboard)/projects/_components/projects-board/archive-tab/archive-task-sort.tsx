'use client'

import { useMemo, useState } from 'react'

import {
  SortableTableHead,
  type SortValue,
} from '@/components/table-toolbar/sortable-table-head'
import { parseSortParam } from '@/lib/pagination/sort'
import { sortRows } from '@/lib/table/sort-rows'
import type { TaskWithRelations } from '@/lib/types'

/**
 * Sortable headers for the Archive tab's table. The sort is local state, as
 * on the Settings → Billing tables. Default: Archived, newest first.
 */
const ARCHIVE_SORT_FIELDS = [
  'task',
  'comments',
  'files',
  'due',
  'archived',
] as const
type ArchiveSortField = (typeof ARCHIVE_SORT_FIELDS)[number]
const DEFAULT_ARCHIVE_SORT = { field: 'archived', direction: 'desc' } as const

const time = (value: string | null | undefined) =>
  value ? Date.parse(value) : null

/** The Archived column shows when the task was archived, so it sorts by that. */
export function useArchiveTaskSort(tasks: TaskWithRelations[]) {
  const [sort, setSort] = useState<SortValue | undefined>(undefined)
  const { field, direction } = parseSortParam(
    sort,
    ARCHIVE_SORT_FIELDS,
    DEFAULT_ARCHIVE_SORT
  )

  const sorted = useMemo(
    () =>
      sortRows(
        tasks,
        task => {
          switch (field) {
            case 'task':
              return task.title
            case 'comments':
              return task.commentCount || null
            case 'files':
              return (
                (task.attachmentCount ?? task.attachments?.length ?? 0) || null
              )
            case 'due':
              return task.due_on ?? null
            case 'archived':
              return time(task.deleted_at ?? task.updated_at)
          }
        },
        direction
      ),
    [tasks, field, direction]
  )

  const head = (
    headField: ArchiveSortField,
    label: string,
    align?: 'center'
  ) => (
    <SortableTableHead
      field={headField}
      sort={sort}
      defaultSort='archived:desc'
      onSortChange={setSort}
      align={align}
    >
      {label}
    </SortableTableHead>
  )

  const heads = (
    <>
      {head('task', 'Task')}
      {head('comments', 'Comments', 'center')}
      {head('files', 'Files', 'center')}
      {head('due', 'Due')}
      {head('archived', 'Archived')}
    </>
  )

  return { sorted, heads }
}
