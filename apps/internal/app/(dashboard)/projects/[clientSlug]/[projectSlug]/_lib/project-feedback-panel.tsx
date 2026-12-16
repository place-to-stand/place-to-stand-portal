import 'server-only'

import { PagePanel } from '@/components/layout/page-panel'
import type { AppUser } from '@/lib/auth/session'
import { fetchFeedbackReports } from '@/lib/data/feedback'
import { parseFeedbackListParams } from '@/lib/feedback/list-params'
import { readPageSize } from '@/lib/pagination/page-size.server'

import { FeedbackFilters } from '../../../../feedback/_components/feedback-filters'
import { FeedbackTable } from '../../../../feedback/_components/feedback-table'

/**
 * A project's Feedback tab: this project's reports (the Feedback list held to
 * the project). Reports open their sheet over the tab. The settings are in
 * the project sheet.
 */
export async function ProjectFeedbackPanel({
  user,
  projectId,
  basePath,
  searchParams,
}: {
  user: AppUser
  projectId: string
  basePath: string
  searchParams: Record<string, string | string[] | undefined>
}) {
  const { page, type, state, search, sort } =
    parseFeedbackListParams(searchParams)
  const pageSize = await readPageSize()
  const reports = await fetchFeedbackReports(user, {
    projectId,
    page,
    pageSize,
    type,
    state,
    search,
    sort,
  })

  return (
    <PagePanel>
      <div className='space-y-4'>
        <FeedbackFilters
          search={search}
          activeType={type}
          activeState={state}
          basePath={basePath}
          showProject={false}
        />
        <FeedbackTable
          reports={reports.items}
          totalCount={reports.totalCount}
          currentPage={page}
          totalPages={reports.totalPages}
          pageSize={pageSize}
          mode='active'
          basePath={basePath}
          showProject={false}
          projectId={projectId}
        />
      </div>
    </PagePanel>
  )
}
