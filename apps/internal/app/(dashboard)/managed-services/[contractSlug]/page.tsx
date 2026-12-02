import type { Metadata } from 'next'

import { PagePanel } from '@/components/layout/page-panel'
import { PageShell } from '@/components/layout/page-shell'
import { fetchManagedRuns } from '@/lib/data/managed-services'

import { ReportsTable } from '../_components/reports-table'
import { RunReportDialog } from '../_components/run-report-dialog'
import { RunSync } from '../_components/run-sync'
import { NewScheduleButton } from '../_components/new-schedule-button'
import { loadClientPage } from '../_lib/client-page'

export const metadata: Metadata = { title: 'Reports | Managed services' }

/**
 * A client's first tab: its reports, each opening in the run sheet, plus
 * running one now and adding a schedule.
 */
export default async function ManagedClientReportsPage({
  params,
}: PageProps<'/managed-services/[contractSlug]'>) {
  const { contractSlug } = await params
  const { user, client, tabs, breadcrumbs, basePath } =
    await loadClientPage(contractSlug)
  const runs = await fetchManagedRuns(user, client.contractId)
  const reports = runs.filter(r => r.kind === 'full_report')

  return (
    <PageShell
      breadcrumbs={breadcrumbs}
      tabs={tabs}
      activeTab='reports'
      count={{ label: 'reports', total: reports.length }}
      primaryAction={
        <div className='flex items-center gap-2'>
          <NewScheduleButton
            contractId={client.contractId}
            schedules={client.schedules}
          />
          <RunReportDialog contractId={client.contractId} apps={client.apps} />
        </div>
      }
    >
      <RunSync
        contractId={client.contractId}
        running={runs.some(r => r.status === 'RUNNING')}
      />
      <PagePanel className='space-y-4'>
        <ReportsTable reports={reports} basePath={basePath} />
      </PagePanel>
    </PageShell>
  )
}
