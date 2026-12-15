import { listColumnsFor } from '@/lib/list-columns/columns'

export type PersonColumnId = 'name' | 'role' | 'companies' | 'email' | 'phone'

/** The People list's columns. Sign-in roles are for people who manage clients. */
export function personListColumns({ seesAccess }: { seesAccess: boolean }) {
  return listColumnsFor<PersonColumnId>([
    {
      id: 'name',
      stretch: true,
      label: 'Name',
      sort: 'name',
      pinned: true,
      width: 240,
    },
    { id: 'role', label: 'Role', sort: 'signIn', width: 96, show: seesAccess },
    { id: 'companies', label: 'Companies', sort: 'companies', width: 224 },
    { id: 'email', label: 'Email', sort: 'email', width: 208 },
    { id: 'phone', label: 'Phone', sort: 'phone', width: 160 },
  ])
}
