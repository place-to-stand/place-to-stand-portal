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
 * The Companies list's columns, on every tab. Billing and commission
 * columns are for people who manage clients, so Sales never gets them.
 */
export function companyListColumns({ seesBilling }: { seesBilling: boolean }) {
  return listColumnsFor<CompanyColumnId>([
    { id: 'name', label: 'Company', sort: 'name', pinned: true, width: 280 },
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
      show: seesBilling,
    },
    {
      id: 'closer',
      label: 'Closer',
      sort: 'closer',
      width: 96,
      align: 'center',
      show: seesBilling,
    },
  ])
}
