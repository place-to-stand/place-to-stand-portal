import type { Metadata } from 'next'

import { PagePanel } from '@/components/layout/page-panel'
import { PageShell } from '@/components/layout/page-shell'
import { SheetCreateButton } from '@/components/sheets/sheet-create-button'
import { fetchManagedMemories } from '@/lib/data/managed-services'

import { MemoriesTable } from '../../_components/memories-table'
import { loadClientPage } from '../../_lib/client-page'

export const metadata: Metadata = { title: 'Memory | Managed services' }

export default async function ManagedClientMemoryPage({
  params,
}: PageProps<'/managed-services/[contractSlug]/memory'>) {
  const { contractSlug } = await params
  const { user, client, tabs, breadcrumbs, basePath } =
    await loadClientPage(contractSlug)
  const memories = await fetchManagedMemories(user, client.contractId)

  return (
    <PageShell
      breadcrumbs={breadcrumbs}
      tabs={tabs}
      activeTab='memory'
      count={{ label: 'memories', total: memories.length }}
      primaryAction={
        <SheetCreateButton
          entity='memory'
          label='Create memory'
          aux={{ memoryContractId: client.contractId }}
        />
      }
    >
      <PagePanel className='space-y-4'>
        <MemoriesTable memories={memories} basePath={`${basePath}/memory`} />
      </PagePanel>
    </PageShell>
  )
}
