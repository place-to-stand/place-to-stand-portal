'use server'

import { z } from 'zod'

import { roleCan } from '@/lib/auth/capabilities'
import { requirePage } from '@/lib/auth/session'
import type {
  BulkActionResult,
  BulkSelectionInput,
} from '@/lib/bulk/archive-entities'
import { feedbackRowState } from '@/lib/feedback/tokens'
import { getFeedbackReportById } from '@/lib/queries/feedback'

import { bulkSelectionSchema, resolveBulkIds } from '../../_lib/bulk-selection'
import { runBulk } from '../../_lib/run-bulk'
import { closeFeedback } from './report-actions'

const inputSchema = z.object({ selection: bulkSelectionSchema })

/**
 * Close many reports through the row action, so each keeps its activity
 * entry. Reports that aren't New (a task, spam, closed already) are left as
 * they are.
 */
// permission: portal.sign_in — then feedback.manage, and each row's closeFeedback checks again
export async function bulkCloseFeedback(input: {
  selection: BulkSelectionInput
}): Promise<BulkActionResult> {
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) {
    return { done: 0, failed: [], warnings: [], error: 'Invalid request.' }
  }
  const user = await requirePage('portal.sign_in')
  if (!roleCan(user.role, 'feedback.manage')) {
    return {
      done: 0,
      failed: [],
      warnings: [],
      error: 'You do not have access to do that.',
    }
  }

  const resolved = await resolveBulkIds(
    user,
    'feedback',
    parsed.data.selection,
    false
  )
  if ('error' in resolved) {
    return { done: 0, failed: [], warnings: [], error: resolved.error }
  }

  return runBulk(resolved.ids, async id => {
    const report = await getFeedbackReportById(id)
    if (!report) return { error: 'Report not found.' }
    if (feedbackRowState(report) !== 'new') {
      return {
        warning:
          'Only New reports were closed. The rest were left as they are.',
      }
    }
    return closeFeedback({ id })
  })
}
