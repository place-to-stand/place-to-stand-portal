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
    {
      id: 'title',
      stretch: true,
      label: 'Finding',
      sort: 'title',
      pinned: true,
      width: 360,
    },
    { id: 'source', label: 'Source', sort: 'source', width: 160 },
    { id: 'severity', label: 'Severity', sort: 'severity', width: 120 },
    { id: 'result', label: 'Result', sort: 'result', width: 112 },
    { id: 'status', label: 'Status', sort: 'status', width: 136 },
    { id: 'task', label: 'Task', sort: 'task', width: 176 },
    // The right padding keeps the count clear of the next column, wherever
    // the person moves either.
    {
      id: 'seen',
      label: 'Runs',
      sort: 'seen',
      width: 80,
      align: 'right',
      headClassName: 'md:pr-2',
    },
    { id: 'last', label: 'Last seen', sort: 'last', width: 128 },
  ])
}
