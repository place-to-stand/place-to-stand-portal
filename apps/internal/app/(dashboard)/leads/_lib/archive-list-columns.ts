import { listColumnsFor } from '@/lib/list-columns/columns'

export type ArchivedLeadColumnId =
  | 'name'
  | 'company'
  | 'email'
  | 'status'
  | 'archived'

/** The Leads archive list's columns. */
export function archivedLeadListColumns() {
  return listColumnsFor<ArchivedLeadColumnId>([
    {
      id: 'name',
      stretch: true,
      label: 'Person',
      sort: 'name',
      pinned: true,
      width: 240,
    },
    { id: 'company', label: 'Company', sort: 'company', width: 176 },
    { id: 'email', label: 'Email', sort: 'email', width: 208 },
    { id: 'status', label: 'Last status', sort: 'status', width: 176 },
    { id: 'archived', label: 'Archived', sort: 'archived', width: 120 },
  ])
}
