import type { Metadata } from 'next'

import { PagePanel } from '@/components/layout/page-panel'
import { PageShell } from '@/components/layout/page-shell'
import { requirePage } from '@/lib/auth/session'
import {
  fetchContractCandidates,
  fetchManagedClients,
} from '@/lib/data/managed-services'
import { crumbsForNav } from '@/lib/navigation/breadcrumbs'

import { ManagedClientsGrid } from './_components/managed-clients-grid'
import { NewContractDialog } from './_components/new-contract-dialog'

export const metadata: Metadata = { title: 'Managed services' }

export default async function ManagedServicesPage() {
  const user = await requirePage('managed_services.manage')
  const [clients, candidates] = await Promise.all([
    fetchManagedClients(user),
    fetchContractCandidates(user),
  ])

  return (
    <PageShell
      breadcrumbs={crumbsForNav('/managed-services')}
      count={{ label: 'contracts', total: clients.length }}
      primaryAction={<NewContractDialog candidates={candidates} />}
    >
      <PagePanel className='space-y-4'>
        <ManagedClientsGrid clients={clients} />
      </PagePanel>
    </PageShell>
  )
}
