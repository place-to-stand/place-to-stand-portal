'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import {
  feedbackArchivedEvent,
  feedbackClosedEvent,
  feedbackMarkedNotSpamEvent,
  feedbackMarkedSpamEvent,
  feedbackReopenedEvent,
  feedbackRestoredEvent,
} from '@/lib/activity/events'
import { logFeedbackActivity } from '@/lib/activity/feedback-log'
import { requirePage } from '@/lib/auth/session'
import {
  getFeedbackReportById,
  updateFeedbackReport,
} from '@/lib/queries/feedback'

import type { FeedbackActionResult } from './types'

const idSchema = z.object({ id: z.uuid() })

/**
 * The quick actions on a report: each is its own record change, saved on its
 * own click (a read-only sheet). `expect` keeps a stale screen from acting on
 * a report that has moved tabs since.
 */
async function change(
  input: unknown,
  patch: (userId: string) => Parameters<typeof updateFeedbackReport>[1],
  expect: Parameters<typeof updateFeedbackReport>[2],
  failure: string,
  eventFor: Parameters<typeof logFeedbackActivity>[2]
): Promise<FeedbackActionResult> {
  const user = await requirePage('feedback.manage')
  const parsed = idSchema.safeParse(input)
  if (!parsed.success) return { error: 'Invalid request.' }

  try {
    const updated = await updateFeedbackReport(
      parsed.data.id,
      patch(user.id),
      expect
    )
    if (!updated)
      return { error: 'This report has changed. Reload and try again.' }
  } catch (error) {
    console.error(failure, error)
    return { error: failure }
  }

  const report = await getFeedbackReportById(parsed.data.id)
  if (report) await logFeedbackActivity(user, report, eventFor)

  // The sidebar's count of new reports.
  revalidatePath('/', 'layout')
  return {}
}

/** Done with it, nothing to build: Closed, with who closed it. */
export async function closeFeedback(input: { id: string }) {
  return change(
    input,
    userId => ({ handledAt: new Date().toISOString(), handledBy: userId }),
    { archived: false, withoutTask: true, notSpam: true, handled: false },
    'Unable to close the report.',
    feedbackClosedEvent
  )
}

/** Back to New. */
export async function reopenFeedback(input: { id: string }) {
  return change(
    input,
    () => ({ handledAt: null, handledBy: null }),
    { archived: false, withoutTask: true, notSpam: true, handled: true },
    'Unable to reopen the report.',
    feedbackReopenedEvent
  )
}

export async function markFeedbackSpam(input: { id: string }) {
  return change(
    input,
    userId => ({
      spamReason: 'marked',
      handledAt: new Date().toISOString(),
      handledBy: userId,
    }),
    { archived: false, withoutTask: true, notSpam: true },
    'Unable to mark the report as spam.',
    feedbackMarkedSpamEvent
  )
}

/** Not spam makes the report New again, so somebody reads it. */
export async function markFeedbackNotSpam(input: { id: string }) {
  return change(
    input,
    () => ({ spamReason: null, handledAt: null, handledBy: null }),
    { archived: false, spam: true },
    'Unable to mark the report as not spam.',
    feedbackMarkedNotSpamEvent
  )
}

export async function archiveFeedback(input: { id: string }) {
  return change(
    input,
    () => ({ deletedAt: new Date().toISOString() }),
    { archived: false },
    'Unable to archive the report.',
    feedbackArchivedEvent
  )
}

export async function restoreFeedback(input: { id: string }) {
  return change(
    input,
    () => ({ deletedAt: null }),
    { archived: true },
    'Unable to restore the report.',
    feedbackRestoredEvent
  )
}
