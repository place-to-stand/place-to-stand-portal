import { listColumnsFor } from '@/lib/list-columns/columns'

export type ArchivedProjectColumnId = 'name' | 'owner' | 'timeline'

/** The Projects archive list's columns. */
export function archivedProjectListColumns() {
  return listColumnsFor<ArchivedProjectColumnId>([
    {
      id: 'name',
      stretch: true,
      label: 'Name',
      sort: 'name',
      pinned: true,
      width: 280,
    },
    { id: 'owner', label: 'Owner', sort: 'owner', width: 240 },
    { id: 'timeline', label: 'Timeline', sort: 'created', width: 320 },
  ])
}
