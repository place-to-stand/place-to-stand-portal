import { listColumnsFor } from '@/lib/list-columns/columns'

export type RunColumnId =
  | 'kind'
  | 'started'
  | 'rating'
  | 'items'
  | 'new'
  | 'took'
  | 'cost'

/** A managed client's Runs list's columns. */
export function runListColumns() {
  return listColumnsFor<RunColumnId>([
    {
      id: 'kind',
      stretch: true,
      label: 'Run',
      sort: 'kind',
      pinned: true,
      width: 200,
    },
    { id: 'started', label: 'Started', sort: 'started', width: 176 },
    { id: 'rating', label: 'Rating', sort: 'rating', width: 120 },
    {
      id: 'items',
      label: 'Findings',
      sort: 'items',
      width: 96,
      align: 'right',
    },
    { id: 'new', label: 'New', sort: 'new', width: 72, align: 'right' },
    { id: 'took', label: 'Took', sort: 'took', width: 88, align: 'right' },
    { id: 'cost', label: 'Cost', sort: 'cost', width: 88, align: 'right' },
  ])
}
