import { listColumnsFor } from '@/lib/list-columns/columns'

export type ArchivedTaskColumnId =
  | 'task'
  | 'assignees'
  | 'status'
  | 'due'
  | 'archived'

/** A project's Archive tab: its archived tasks' columns. */
export function archivedTaskListColumns() {
  return listColumnsFor<ArchivedTaskColumnId>([
    {
      id: 'task',
      stretch: true,
      label: 'Task',
      sort: 'task',
      pinned: true,
      width: 360,
    },
    { id: 'assignees', label: 'Assigned', sort: 'assignees', width: 200 },
    { id: 'status', label: 'Last status', sort: 'status', width: 152 },
    { id: 'due', label: 'Due', sort: 'due', width: 120 },
    { id: 'archived', label: 'Archived', sort: 'archived', width: 120 },
  ])
}
