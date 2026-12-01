import { ActivityVerbs, type ActivityEvent } from '@/lib/activity/types'

import { toMetadata } from './shared'

type SubmissionEventArgs = {
  kind: 'audit' | 'contact' | 'subscribe'
  contactName?: string | null
  contactEmail?: string | null
  status: string
}

/** "Jane Doe (jane@x.com)" | name | email | "anonymous audit submission" */
const describeSubmission = (args: SubmissionEventArgs): string => {
  const name = args.contactName?.trim()
  const email = args.contactEmail?.trim()

  if (name && email) {
    return `submission from ${name} (${email})`
  }

  if (name || email) {
    return `submission from ${name || email}`
  }

  return `anonymous ${args.kind} submission`
}

export const submissionAcknowledgedEvent = (
  args: SubmissionEventArgs
): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSION_ACKNOWLEDGED,
  summary: `Closed ${describeSubmission(args)}`,
  metadata: toMetadata({ status: args.status }),
})

export const submissionUnacknowledgedEvent = (
  args: SubmissionEventArgs
): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSION_UNACKNOWLEDGED,
  summary: `Reopened ${describeSubmission(args)}`,
  metadata: toMetadata({ status: args.status }),
})

export const submissionTurnedIntoLeadEvent = (
  args: SubmissionEventArgs & { leadId: string }
): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSION_TURNED_INTO_LEAD,
  summary: `Turned ${describeSubmission(args)} into a lead`,
  metadata: toMetadata({ status: args.status, leadId: args.leadId }),
})

export const submissionArchivedEvent = (
  args: SubmissionEventArgs
): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSION_ARCHIVED,
  summary: `Archived ${describeSubmission(args)}`,
  metadata: toMetadata({ status: args.status }),
})

export const submissionRestoredEvent = (
  args: SubmissionEventArgs
): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSION_RESTORED,
  summary: `Restored ${describeSubmission(args)}`,
  metadata: toMetadata({ status: args.status }),
})

export const submissionMarkedSpamEvent = (
  args: SubmissionEventArgs
): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSION_MARKED_SPAM,
  summary: `Marked ${describeSubmission(args)} as spam`,
  metadata: toMetadata({ status: args.status }),
})

export const submissionMarkedNotSpamEvent = (
  args: SubmissionEventArgs
): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSION_MARKED_NOT_SPAM,
  summary: `Marked ${describeSubmission(args)} as not spam`,
  metadata: toMetadata({ status: args.status }),
})

/**
 * Machine-emitted on first insert only (never on a later audit beacon).
 * PII-free on purpose: the row itself carries the contact details, so the
 * audit trail never needs to repeat them.
 */
export const submissionReceivedEvent = (args: {
  formType: 'audit' | 'contact' | 'subscribe'
  status: string
}): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSION_RECEIVED,
  summary:
    args.formType === 'subscribe'
      ? 'Received a new mailing list signup'
      : `Received a new ${args.formType} submission`,
  metadata: toMetadata({ formType: args.formType, status: args.status }),
})

/** One row per cron sweep that actually flipped something. */
export const submissionsAbandonedEvent = (args: {
  count: number
  staleAfterHours: number
}): ActivityEvent => ({
  verb: ActivityVerbs.SUBMISSIONS_ABANDONED,
  summary: `Marked ${args.count} stale in-progress audit submission${
    args.count === 1 ? '' : 's'
  } as abandoned`,
  metadata: toMetadata({
    count: args.count,
    staleAfterHours: args.staleAfterHours,
  }),
})
