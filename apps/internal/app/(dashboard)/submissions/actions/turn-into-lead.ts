'use server'

import { revalidatePath } from 'next/cache'

import { submissionTurnedIntoLeadEvent } from '@/lib/activity/events'
import { logActivity } from '@/lib/activity/logger'
import { assertAdmin } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import { FORM_SUBMISSION_KIND_LABELS } from '@/lib/form-submissions/constants'
import { submissionMessageToNotesHtml } from '@/lib/form-submissions/lead-notes'
import { saveLeadForActor } from '@/lib/leads/save-lead-core'
import { revalidateLeadsPath } from '@/lib/leads/revalidate'
import {
  getFormSubmissionById,
  linkFormSubmissionLead,
} from '@/lib/queries/form-submissions'

import { submissionIdSchema } from './schemas'
import type { SubmissionActionInput } from './types'

const ALREADY_HANDLED =
  'This submission is already a lead or marked as spam. Reload to see it.'

/**
 * Turn into lead: one click makes a New lead from the submission's name,
 * email, company, website and message (reusing the person when the email is
 * known), and marks the submission a Lead, all in one transaction.
 */
export async function turnSubmissionIntoLead(
  input: SubmissionActionInput
): Promise<{ error?: string; leadId?: string }> {
  const user = await requireUser()
  assertAdmin(user)

  const parsed = submissionIdSchema.safeParse(input)
  if (!parsed.success) return { error: 'Invalid request.' }

  const submission = await getFormSubmissionById(parsed.data.id)
  if (!submission) return { error: 'Submission not found.' }
  if (submission.leadId || submission.spamReason) {
    return { error: ALREADY_HANDLED }
  }

  const name = submission.contactName?.trim() || submission.contactEmail?.trim()
  if (!name) {
    return { error: 'This submission has no name or email to make a lead.' }
  }

  const result = await saveLeadForActor(
    user,
    {
      contactName: name,
      contactEmail: submission.contactEmail?.trim() || null,
      companyName: submission.contactCompany?.trim() || null,
      companyWebsite: submission.contactWebsite?.trim() || null,
      status: 'NEW_OPPORTUNITIES',
      sourceType: 'WEBSITE',
      sourceDetail: (
        submission.subject?.trim() ||
        `${FORM_SUBMISSION_KIND_LABELS[submission.kind]} form`
      ).slice(0, 160),
      notes: submissionMessageToNotesHtml(submission.message),
    },
    'ADMIN_UI',
    {
      afterWrite: async (tx, leadId) =>
        (await linkFormSubmissionLead(tx, {
          id: submission.id,
          leadId,
          userId: user.id,
        }))
          ? null
          : ALREADY_HANDLED,
    }
  )

  if (!result.success || !result.leadId) {
    return { error: result.error ?? 'Unable to make the lead.' }
  }

  const event = submissionTurnedIntoLeadEvent({
    kind: submission.kind,
    contactName: submission.contactName,
    contactEmail: submission.contactEmail,
    status: submission.status,
    leadId: result.leadId,
  })
  await logActivity({
    actorId: user.id,
    actorRole: user.role,
    verb: event.verb,
    summary: event.summary,
    targetType: 'SUBMISSION',
    targetId: submission.id,
    // Submissions precede any client relationship.
    targetCompanyId: null,
    metadata: event.metadata,
  })

  revalidateLeadsPath()
  // The New count lives in the (dashboard) layout.
  revalidatePath('/', 'layout')

  return { leadId: result.leadId }
}
