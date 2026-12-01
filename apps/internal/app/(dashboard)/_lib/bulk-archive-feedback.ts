import 'server-only'

import { parseFeedbackListParams } from '@/lib/feedback/list-params'
import {
  countFeedbackReports,
  listFeedbackReports,
} from '@/lib/queries/feedback'
import { UUID_PATTERN } from '@/lib/sheets/entities'

import { archiveFeedback, restoreFeedback } from '../feedback/actions'
import type { BulkArchiveConfig } from './bulk-archive-registry'
import { BulkTooLargeError } from './bulk-too-large'

/**
 * Feedback reports in the bulk archive: the Feedback list and a project's
 * Feedback tab, whose `presetParams` name the project as `feedbackProject`.
 */
export const FEEDBACK_BULK_ARCHIVE = {
  feedback: {
    capability: 'feedback.manage',
    matchingIds: async (_user, params, archived, limit) => {
      const { type, state, search } = parseFeedbackListParams(params)
      const projectId = UUID_PATTERN.test(params.feedbackProject ?? '')
        ? params.feedbackProject
        : undefined
      const filters = { archived, projectId, type, state, search }
      const total = await countFeedbackReports(filters)
      if (total > limit) throw new BulkTooLargeError()
      const rows = await listFeedbackReports(filters, {
        limit: total,
        offset: 0,
      })
      return rows.map(row => row.id)
    },
    apply: async (_user, id, archive) => {
      const result = archive
        ? await archiveFeedback({ id })
        : await restoreFeedback({ id })
      return { error: result.error, warning: null }
    },
  },
} satisfies Record<'feedback', BulkArchiveConfig>
