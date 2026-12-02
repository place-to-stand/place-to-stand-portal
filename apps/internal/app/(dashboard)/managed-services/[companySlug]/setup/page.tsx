import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { PagePanel } from '@/components/layout/page-panel'
import { PageShell } from '@/components/layout/page-shell'
import {
  fetchCompanyProjects,
  fetchContractSetup,
} from '@/lib/data/managed-services'

import { NewScheduleButton } from '../../_components/new-schedule-button'
import { RunReportDialog } from '../../_components/run-report-dialog'
import { SetupChecklist } from '../../_components/setup-checklist'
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
}: PageProps<'/managed-services/[companySlug]/setup'>) {
  const { companySlug } = await params
  const { user, client, tabs, breadcrumbs, basePath } =
    await loadClientPage(companySlug)
  const [setup, companyProjects] = await Promise.all([
    fetchContractSetup(user, client.companyId),
    fetchCompanyProjects(user, client.companyId),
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
            companyId={client.companyId}
            schedules={client.schedules}
          />
          <RunReportDialog companyId={client.companyId} apps={client.apps} />
        </div>
      }
    >
      <PagePanel className='space-y-6'>
        <SetupChecklist setup={setup} basePath={basePath} />
        <SetupProjects
          companyId={client.companyId}
          apps={setup.apps}
          companyProjects={companyProjects}
        />
        <SetupServices setup={setup} />
      </PagePanel>
    </PageShell>
  )
}
