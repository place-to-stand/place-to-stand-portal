import { BADGE_TINTS } from '@placetostand/ui/badge-tints'

import type { FeedbackType } from './constants'

/** Type badges. Always paired with the text label. */
export const FEEDBACK_TYPE_TOKENS: Record<FeedbackType, string> = {
  bug: BADGE_TINTS.rose,
  request: BADGE_TINTS.sky,
  question: BADGE_TINTS.amber,
}

/** Where a report stands, shown in the list's State column. */
export const FEEDBACK_STATE_TOKENS = {
  new: BADGE_TINTS.violet,
  task: BADGE_TINTS.emerald,
  done: BADGE_TINTS.teal,
  closed: BADGE_TINTS.neutral,
  spam: BADGE_TINTS.rose,
} as const

export const FEEDBACK_STATE_LABELS = {
  new: 'New',
  task: 'Task',
  done: 'Done',
  closed: 'Closed',
  spam: 'Spam',
} as const

export type FeedbackRowState = keyof typeof FEEDBACK_STATE_LABELS

/**
 * One flow: a report is New until someone turns it into a task, closes it
 * or marks it as spam (or the intake flagged it as spam). Its task done or
 * archived makes it Done. Matches the State filter's SQL in
 * `lib/queries/feedback.ts`.
 */
export function feedbackRowState(report: {
  spamReason: string | null
  taskId: string | null
  taskStatus: string | null
  taskArchived: boolean
  handledAt: string | null
}): FeedbackRowState {
  if (report.spamReason !== null) return 'spam'
  if (report.taskId !== null) {
    return report.taskStatus === 'DONE' || report.taskArchived ? 'done' : 'task'
  }
  return report.handledAt === null ? 'new' : 'closed'
}

/** "Closed by Ada Lovelace", for the sheet and the State column's avatar. */
export function feedbackHandledLabel(
  state: FeedbackRowState,
  name: string | null
): string | null {
  if (!name || state === 'new') return null
  if (state === 'task' || state === 'done')
    return `Turned into a task by ${name}`
  if (state === 'spam') return `Marked as spam by ${name}`
  return `Closed by ${name}`
}
