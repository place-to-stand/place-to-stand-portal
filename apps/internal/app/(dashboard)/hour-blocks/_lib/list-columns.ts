import { listColumnsFor } from '@/lib/list-columns/columns'

export type HourBlockColumnId = 'hours' | 'client' | 'invoice' | 'created'

/** The Hour blocks list's columns. The client takes the room left over. */
export function hourBlockListColumns() {
  return listColumnsFor<HourBlockColumnId>([
    {
      id: 'hours',
      label: 'Hours purchased',
      sort: 'hours',
      width: 168,
      pinned: true,
    },
    {
      id: 'client',
      stretch: true,
      label: 'Client',
      sort: 'client',
      width: 240,
    },
    { id: 'invoice', label: 'Invoice #', sort: 'invoice', width: 152 },
    { id: 'created', label: 'Created on', sort: 'created', width: 136 },
  ])
}
