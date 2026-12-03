import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { PagePanel } from '@/components/layout/page-panel'
import { PageShell } from '@/components/layout/page-shell'
import {
  fetchContractProjectOptions,
  fetchContractSetup,
} from '@/lib/data/managed-services'

import { NewScheduleButton } from '../../_components/new-schedule-button'
import { RunReportDialog } from '../../_components/run-report-dialog'
import { SetupChecklist } from '../../_components/setup-checklist'
import { SetupFindings } from '../../_components/setup-findings'
import { SetupProjects } from '../../_components/setup-projects'
import { SetupServices } from '../../_components/setup-services'
import { loadClientPage } from '../../_lib/client-page'

export const metadata: Metadata = { title: 'Setup | Managed services' }

/**
 * A contract's setup: the projects it monitors, a token per service, and
 * the checklist that ends in Activate. Stays as the place to change them.
 */
export default async function ManagedClientSetupPage({
  params,
}: PageProps<'/managed-services/[contractSlug]/setup'>) {
  const { contractSlug } = await params
  const { user, client, tabs, breadcrumbs, basePath } =
    await loadClientPage(contractSlug)
  const [setup, projectOptions] = await Promise.all([
    fetchContractSetup(user, client.contractId),
    fetchContractProjectOptions(user, client.contractId),
  ])
  if (!setup) notFound()

  return (
    <PageShell
      breadcrumbs={breadcrumbs}
      tabs={tabs}
      activeTab='setup'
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
      <PagePanel className='space-y-6'>
        <SetupChecklist setup={setup} basePath={basePath} />
        <SetupProjects
          contractId={client.contractId}
          apps={setup.apps}
          projectOptions={projectOptions}
        />
        <SetupServices setup={setup} />
        <SetupFindings setup={setup} />
      </PagePanel>
    </PageShell>
  )
}
