import { listColumnsFor } from '@/lib/list-columns/columns'

export type FindingColumnId =
  | 'title'
  | 'source'
  | 'severity'
  | 'result'
  | 'status'
  | 'task'
  | 'seen'
  | 'last'

/** A managed client's Findings list's columns. */
export function findingListColumns() {
  return listColumnsFor<FindingColumnId>([
    { id: 'title', label: 'Finding', sort: 'title', pinned: true },
    { id: 'source', label: 'Source', sort: 'source', width: 160 },
    { id: 'severity', label: 'Severity', sort: 'severity', width: 120 },
    { id: 'result', label: 'Result', sort: 'result', width: 112 },
    { id: 'status', label: 'Status', sort: 'status', width: 136 },
    { id: 'task', label: 'Task', sort: 'task', width: 176 },
    { id: 'seen', label: 'Runs', sort: 'seen', width: 72, align: 'right' },
    {
      id: 'last',
      label: 'Last seen',
      sort: 'last',
      width: 128,
      headClassName: 'pl-2',
    },
  ])
}
