import { listColumnsFor } from '@/lib/list-columns/columns'

export type TimeLogColumnId =
  | 'hours'
  | 'date'
  | 'person'
  | 'client'
  | 'project'
  | 'tasks'

/**
 * The Time logs list's columns, also on a project's Time logs tab. Hours
 * lead: it's what you scan a time log for. The project takes the room left.
 */
export function timeLogListColumns() {
  return listColumnsFor<TimeLogColumnId>([
    { id: 'hours', label: 'Hours', sort: 'hours', width: 96, pinned: true },
    { id: 'date', label: 'Date', sort: 'date', width: 120 },
    {
      id: 'person',
      label: 'Person',
      sort: 'person',
      width: 96,
      align: 'center',
    },
    { id: 'client', label: 'Client', sort: 'client', width: 248 },
    {
      id: 'project',
      stretch: true,
      label: 'Project',
      sort: 'project',
      width: 240,
    },
    { id: 'tasks', label: 'Tasks', sort: 'tasks', width: 96, align: 'center' },
  ])
}
