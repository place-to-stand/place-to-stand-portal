import 'server-only'

import { cache } from 'react'

import type { AppUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import { NotFoundError } from '@/lib/errors/http'
import type { FeedbackSortField } from '@/lib/feedback/sort'
import type { FeedbackReportRecord } from '@/lib/feedback/types'
import type { ParsedSort } from '@/lib/pagination/sort'
import {
  countFeedbackReports,
  countNewFeedbackReports,
  getFeedbackReportById,
  listFeedbackReports,
  listFeedbackReportsForTask,
  type FeedbackFilters,
} from '@/lib/queries/feedback'
import {
  getPortalFeedbackProjectId,
  getProjectFeedbackSettings,
} from '@/lib/queries/feedback-settings'

type FeedbackPage = {
  items: FeedbackReportRecord[]
  /** Rows matching the filters (paging and "Showing N of M"). */
  totalCount: number
  /** The tab's rows with no filters (the page count). */
  unfilteredTotalCount: number
  totalPages: number
}

export const fetchFeedbackReports = cache(
  async (
    user: AppUser,
    {
      page,
      pageSize,
      sort,
      ...filters
    }: FeedbackFilters & {
      page: number
      pageSize: number
      sort?: ParsedSort<FeedbackSortField>
    }
  ): Promise<FeedbackPage> => {
    assertCan(user, 'feedback.manage')

    const tabFilters: FeedbackFilters = {
      archived: filters.archived,
      projectId: filters.projectId,
    }
    const [items, totalCount, unfilteredTotalCount] = await Promise.all([
      listFeedbackReports(filters, {
        limit: pageSize,
        offset: (page - 1) * pageSize,
        sort,
      }),
      countFeedbackReports(filters),
      countFeedbackReports(tabFilters),
    ])

    return {
      items,
      totalCount,
      unfilteredTotalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    }
  }
)

export const fetchFeedbackReportById = cache(
  async (user: AppUser, id: string): Promise<FeedbackReportRecord> => {
    assertCan(user, 'feedback.manage')
    const report = await getFeedbackReportById(id)
    if (!report) throw new NotFoundError('Feedback report not found')
    return report
  }
)

export const fetchNewFeedbackCount = cache(
  async (user: AppUser): Promise<number> => {
    assertCan(user, 'feedback.manage')
    return countNewFeedbackReports()
  }
)

export const fetchProjectFeedbackSettings = cache(
  async (user: AppUser, projectId: string) => {
    assertCan(user, 'feedback.manage')
    const settings = await getProjectFeedbackSettings(projectId)
    if (!settings) throw new NotFoundError('Project not found')
    return settings
  }
)

/**
 * The project the portal's own Send feedback files into. Anyone signed in may
 * send; the id is not a secret (it is the widget key).
 */
// permission: portal.sign_in — every staff member can report a portal problem
export const fetchPortalFeedbackProjectId = cache(getPortalFeedbackProjectId)

/** The feedback reports a task was made from (Feedback admins only). */
export const fetchTaskFeedbackReports = cache(
  async (user: AppUser, taskId: string) => {
    assertCan(user, 'feedback.manage')
    return listFeedbackReportsForTask(taskId)
  }
)
