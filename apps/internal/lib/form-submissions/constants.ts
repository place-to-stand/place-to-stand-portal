import { formSubmissionKind, formSubmissionStatus } from '@/lib/db/schema'
import { BADGE_TINTS } from '@placetostand/ui/badge-tints'

import type { AttributionChannel } from './attribution'

export const FORM_SUBMISSION_KIND_VALUES = formSubmissionKind.enumValues
export const FORM_SUBMISSION_STATUS_VALUES = formSubmissionStatus.enumValues

export type FormSubmissionKind = (typeof FORM_SUBMISSION_KIND_VALUES)[number]
export type FormSubmissionStatus =
  (typeof FORM_SUBMISSION_STATUS_VALUES)[number]

export const FORM_SUBMISSION_KIND_LABELS: Record<FormSubmissionKind, string> = {
  audit: 'Audit',
  contact: 'Contact', // oxlint-disable-line pts/copy -- the website's contact form
  subscribe: 'Subscribe',
}

export const FORM_SUBMISSION_STATUS_LABELS: Record<
  FormSubmissionStatus,
  string
> = {
  in_progress: 'In progress',
  abandoned: 'Abandoned',
  completed: 'Completed',
  captured: 'Captured',
}

export const FORM_SUBMISSION_STATUS_TOKENS: Record<
  FormSubmissionStatus,
  string
> = {
  in_progress: BADGE_TINTS.sky,
  abandoned: BADGE_TINTS.neutral,
  completed: BADGE_TINTS.violet,
  captured: BADGE_TINTS.emerald,
}

/** Source column badges. Always paired with the text label. */
export const ATTRIBUTION_CHANNEL_TOKENS: Record<AttributionChannel, string> = {
  paid: BADGE_TINTS.rose,
  organic: BADGE_TINTS.emerald,
  referral: BADGE_TINTS.sky,
  social: BADGE_TINTS.violet,
  email: BADGE_TINTS.amber,
  campaign: BADGE_TINTS.indigo,
  direct: 'text-muted-foreground',
}

export const FORM_SUBMISSION_KIND_TOKENS: Record<FormSubmissionKind, string> = {
  audit: BADGE_TINTS.indigo,
  contact: BADGE_TINTS.amber,
  subscribe: BADGE_TINTS.emerald,
}

/**
 * Only rows that warrant attention can be New: contact submissions (unless
 * flagged as spam) and audits that reached `completed`/`captured`. Subscribe
 * signups always arrive `captured`, so they flag through the status arm.
 * In-progress and abandoned audits are noise at ad volume and never flag.
 *
 * Must stay in sync with `newPredicate` in
 * `apps/internal/lib/queries/form-submissions.ts`.
 */
const ATTENTION_AUDIT_STATUSES = [
  'completed',
  'captured',
] as const satisfies readonly FormSubmissionStatus[]

/**
 * Whether the row can be New at all. In-progress and abandoned audits never
 * flag. Neither does spam (`spam_reason` set): "Not spam" makes it flag
 * again.
 */
export function submissionWarrantsAttention(submission: {
  kind: FormSubmissionKind
  status: FormSubmissionStatus
  spamReason: string | null
}): boolean {
  if (submission.spamReason !== null) return false
  return (
    submission.kind === 'contact' ||
    (ATTENTION_AUDIT_STATUSES as readonly string[]).includes(submission.status)
  )
}

export function isFormSubmissionKind(
  value: string | undefined
): value is FormSubmissionKind {
  return (
    value !== undefined &&
    (FORM_SUBMISSION_KIND_VALUES as readonly string[]).includes(value)
  )
}

export function isFormSubmissionStatus(
  value: string | undefined
): value is FormSubmissionStatus {
  return (
    value !== undefined &&
    (FORM_SUBMISSION_STATUS_VALUES as readonly string[]).includes(value)
  )
}
