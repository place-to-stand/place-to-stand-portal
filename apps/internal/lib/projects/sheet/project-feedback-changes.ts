import 'server-only'

import type { AppUser } from '@/lib/auth/session'
import { feedbackSettingsUpdatedEvent } from '@/lib/activity/events'
import { logActivity } from '@/lib/activity/logger'
import type { DbTx } from '@/lib/db'
import {
  writeProjectFeedbackSettings,
  type ProjectFeedbackSettings,
} from '@/lib/queries/feedback-settings'

/**
 * Writes the project sheet's Feedback section in the save's transaction.
 * Returns the settings saved when they changed, else null. An omitted section
 * leaves the settings untouched.
 */
export async function writeProjectFeedbackChanges(
  tx: DbTx,
  projectId: string,
  feedback: ProjectFeedbackSettings | undefined
): Promise<ProjectFeedbackSettings | null> {
  if (!feedback) return null
  const before = await writeProjectFeedbackSettings(tx, projectId, feedback)
  const changed =
    before &&
    (before.enabled !== feedback.enabled ||
      before.forPortal !== feedback.forPortal ||
      before.origins.join('\n') !== feedback.origins.join('\n'))
  return changed ? feedback : null
}

/** Logs a change to the feedback settings, after the save commits. */
export async function logProjectFeedbackChanges(
  actor: Pick<AppUser, 'id' | 'role'>,
  projectId: string,
  feedback: ProjectFeedbackSettings | null,
  project: { name: string; companyId: string | null }
) {
  if (!feedback) return
  const event = feedbackSettingsUpdatedEvent({
    projectName: project.name,
    ...feedback,
  })
  await logActivity({
    actorId: actor.id,
    actorRole: actor.role,
    verb: event.verb,
    summary: event.summary,
    targetType: 'PROJECT',
    targetId: projectId,
    targetProjectId: projectId,
    targetCompanyId: project.companyId,
    metadata: event.metadata,
  })
}
