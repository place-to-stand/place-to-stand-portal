import { listColumnsFor } from '@/lib/list-columns/columns'

export type CompanyColumnId =
  | 'name'
  | 'tags'
  | 'billingType'
  | 'hours'
  | 'people'
  | 'leads'
  | 'projects'
  | 'origination'
  | 'closer'

/**
 * The Companies list's columns, on every tab. Commission (Origination,
 * Closer) starts hidden so the list fits a laptop without scrolling
 * sideways; the Columns menu turns it on. Billing and commission
 * columns are for people who manage clients, so Sales never gets them.
 */
export function companyListColumns({ seesBilling }: { seesBilling: boolean }) {
  return listColumnsFor<CompanyColumnId>([
    // Takes the spare room until something is resized, so its default is
    // only its floor.
    {
      id: 'name',
      stretch: true,
      label: 'Company',
      sort: 'name',
      pinned: true,
      width: 200,
    },
    { id: 'tags', label: 'Tags', sort: 'tags', width: 160 },
    {
      id: 'billingType',
      label: 'Billing type',
      sort: 'client',
      width: 112,
      show: seesBilling,
    },
    {
      id: 'hours',
      label: 'Hours',
      sort: 'hours',
      width: 168,
      show: seesBilling,
    },
    {
      id: 'people',
      label: 'People',
      sort: 'people',
      width: 96,
      align: 'center',
    },
    { id: 'leads', label: 'Leads', sort: 'leads', width: 96, align: 'center' },
    {
      id: 'projects',
      label: 'Projects',
      sort: 'projects',
      width: 104,
      align: 'center',
    },
    {
      id: 'origination',
      label: 'Origination',
      sort: 'origination',
      width: 120,
      align: 'center',
      hiddenByDefault: true,
      show: seesBilling,
    },
    {
      id: 'closer',
      label: 'Closer',
      sort: 'closer',
      width: 96,
      align: 'center',
      hiddenByDefault: true,
      show: seesBilling,
    },
  ])
}
