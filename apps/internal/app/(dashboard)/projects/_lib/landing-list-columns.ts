import { listColumnsFor } from '@/lib/list-columns/columns'

export type LandingProjectColumnId =
  | 'name'
  | 'status'
  | 'progress'
  | 'owner'
  | 'links'

/** The Projects list's columns, shared by its client, internal and personal tables. */
export function landingProjectListColumns() {
  return listColumnsFor<LandingProjectColumnId>([
    {
      id: 'name',
      stretch: true,
      label: 'Project',
      sort: 'name',
      pinned: true,
      width: 280,
    },
    { id: 'status', label: 'Status', sort: 'status', width: 144 },
    { id: 'progress', label: 'Progress', sort: 'progress', width: 192 },
    { id: 'owner', label: 'Owner', sort: 'owner', width: 96 },
    { id: 'links', label: 'Links', sort: 'links', width: 104 },
  ])
}
