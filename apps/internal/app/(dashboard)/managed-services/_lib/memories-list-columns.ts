import { listColumnsFor } from '@/lib/list-columns/columns'

export type MemoryColumnId = 'title' | 'kind' | 'scope' | 'by' | 'added'

/** A managed client's Memory list's columns. */
export function memoryListColumns() {
  return listColumnsFor<MemoryColumnId>([
    {
      id: 'title',
      stretch: true,
      label: 'Memory',
      sort: 'title',
      pinned: true,
      width: 360,
    },
    { id: 'kind', label: 'Kind', sort: 'kind', width: 120 },
    { id: 'scope', label: 'Applies to', sort: 'scope', width: 240 },
    { id: 'by', label: 'Added by', sort: 'by', width: 160 },
    { id: 'added', label: 'Added', sort: 'added', width: 128 },
  ])
}
