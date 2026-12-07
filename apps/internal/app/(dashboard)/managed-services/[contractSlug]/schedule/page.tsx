import type { Metadata } from 'next'

import { PagePanel } from '@/components/layout/page-panel'
import { PageShell } from '@/components/layout/page-shell'

import { NewScheduleButton } from '../../_components/new-schedule-button'
import { ScheduleView } from '../../_components/schedule-view'
import { loadClientPage } from '../../_lib/client-page'

export const metadata: Metadata = { title: 'Schedule | Managed services' }

/** A client's schedules and their next runs, across every schedule. */
export default async function ManagedClientSchedulePage({
  params,
}: PageProps<'/managed-services/[contractSlug]/schedule'>) {
  const { contractSlug } = await params
  const { client, tabs, breadcrumbs } = await loadClientPage(contractSlug)
  const runs = client.upcoming.filter(
    r => r.state === 'scheduled' || r.state === 'duplicate'
  )

  return (
    <PageShell
      breadcrumbs={breadcrumbs}
      tabs={tabs}
      activeTab='schedule'
      count={{ label: 'upcoming runs', total: runs.length }}
      primaryAction={
        <NewScheduleButton
          contractId={client.contractId}
          schedules={client.schedules}
        />
      }
    >
      <PagePanel className='space-y-4'>
        <ScheduleView
          contractId={client.contractId}
          schedules={client.schedules}
          undecided={client.undecided}
          upcoming={client.upcoming}
        />
      </PagePanel>
    </PageShell>
  )
}
