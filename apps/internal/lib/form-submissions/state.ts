import { BADGE_TINTS } from '@placetostand/ui/badge-tints'

import { submissionWarrantsAttention } from './constants'
import type { FormSubmissionKind, FormSubmissionStatus } from './constants'

/** Where a submission stands, shown in the list's State column. */
export const SUBMISSION_STATE_TOKENS = {
  new: BADGE_TINTS.violet,
  lead: BADGE_TINTS.emerald,
  closed: BADGE_TINTS.neutral,
  spam: BADGE_TINTS.rose,
} as const

export const SUBMISSION_STATE_LABELS = {
  new: 'New',
  lead: 'Lead',
  closed: 'Closed',
  spam: 'Spam',
} as const

export type SubmissionRowState = keyof typeof SUBMISSION_STATE_LABELS

/**
 * One flow, the same as Feedback: a submission is New until someone turns it
 * into a lead, closes it or marks it as spam (or the intake flagged it as
 * spam). Rows that never ask for attention (an audit still in progress or
 * abandoned) have no state until someone acts on them.
 */
export function submissionRowState(submission: {
  kind: FormSubmissionKind
  status: FormSubmissionStatus
  spamReason: string | null
  leadId: string | null
  acknowledgedAt: string | null
}): SubmissionRowState | null {
  if (submission.spamReason !== null) return 'spam'
  if (submission.leadId !== null) return 'lead'
  if (submission.acknowledgedAt !== null) return 'closed'
  return submissionWarrantsAttention(submission) ? 'new' : null
}

/** "Closed by Ada Lovelace", for the sheet and the State column's avatar. */
export function submissionHandledLabel(
  state: SubmissionRowState | null,
  name: string | null
): string | null {
  if (!name || !state || state === 'new') return null
  if (state === 'lead') return `Turned into a lead by ${name}`
  if (state === 'spam') return `Marked as spam by ${name}`
  return `Closed by ${name}`
}

export const SUBMISSION_STATES = Object.keys(
  SUBMISSION_STATE_LABELS
) as SubmissionRowState[]

/** `?state=`: one of the four states. */
export function isSubmissionState(
  value: string | undefined
): value is SubmissionRowState {
  return (SUBMISSION_STATES as readonly string[]).includes(value ?? '')
}
