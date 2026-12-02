import type { Metadata } from 'next'

import { PagePanel } from '@/components/layout/page-panel'
import { PageShell } from '@/components/layout/page-shell'
import { fetchManagedRuns } from '@/lib/data/managed-services'

import { RunSync } from '../../_components/run-sync'
import { RunsTable } from '../../_components/runs-table'
import { loadClientPage } from '../../_lib/client-page'

export const metadata: Metadata = { title: 'Runs | Managed services' }

export default async function ManagedClientRunsPage({
  params,
}: PageProps<'/managed-services/[contractSlug]/runs'>) {
  const { contractSlug } = await params
  const { user, client, tabs, breadcrumbs, basePath } =
    await loadClientPage(contractSlug)
  const runs = await fetchManagedRuns(user, client.contractId)

  return (
    <PageShell
      breadcrumbs={breadcrumbs}
      tabs={tabs}
      activeTab='runs'
      count={{ label: 'runs', total: runs.length }}
    >
      <RunSync
        contractId={client.contractId}
        running={runs.some(r => r.status === 'RUNNING')}
      />
      <PagePanel className='space-y-4'>
        <RunsTable runs={runs} basePath={`${basePath}/runs`} />
      </PagePanel>
    </PageShell>
  )
}
