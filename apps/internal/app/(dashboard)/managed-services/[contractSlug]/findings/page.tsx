import type { Metadata } from 'next'

import { PagePanel } from '@/components/layout/page-panel'
import { PageShell } from '@/components/layout/page-shell'
import { fetchManagedFindings } from '@/lib/data/managed-services'

import { FindingsTable } from '../../_components/findings-table'
import { loadClientPage } from '../../_lib/client-page'

export const metadata: Metadata = { title: 'Findings | Managed services' }

export default async function ManagedClientFindingsPage({
  params,
}: PageProps<'/managed-services/[contractSlug]/findings'>) {
  const { contractSlug } = await params
  const { user, client, tabs, breadcrumbs, basePath } =
    await loadClientPage(contractSlug)
  const findings = await fetchManagedFindings(user, client.contractId)

  return (
    <PageShell
      breadcrumbs={breadcrumbs}
      tabs={tabs}
      activeTab='findings'
      count={{ label: 'findings', total: findings.length }}
    >
      <PagePanel className='space-y-4'>
        <FindingsTable
          findings={findings}
          basePath={`${basePath}/findings`}
          contractId={client.contractId}
          acceptedRiskDays={client.acceptedRiskDays}
        />
      </PagePanel>
    </PageShell>
  )
}
