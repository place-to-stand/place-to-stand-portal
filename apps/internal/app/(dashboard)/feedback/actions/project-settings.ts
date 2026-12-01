'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { feedbackSettingsUpdatedEvent } from '@/lib/activity/events'
import { logActivity } from '@/lib/activity/logger'
import type { ActivityEvent } from '@/lib/activity/types'
import { requirePage } from '@/lib/auth/session'
import {
  feedbackSettingsOrigins,
  feedbackSettingsSchema,
} from '@/lib/feedback/settings-form'
import { updateProjectFeedbackSettings } from '@/lib/queries/feedback-settings'

const inputSchema = z.object({
  projectId: z.uuid(),
  settings: feedbackSettingsSchema,
})

const eventFields = ({ verb, summary, metadata }: ActivityEvent) => ({
  verb,
  summary,
  metadata,
})

export type SaveFeedbackSettingsResult =
  | { ok: true }
  | {
      ok: false
      error: string
      fieldErrors?: { origins?: string; forPortal?: string }
    }

/** Saves a project's Feedback tab: on or off, and its allowed websites. */
export async function saveProjectFeedbackSettings(input: {
  projectId: string
  settings: { enabled: boolean; origins: string; forPortal: boolean }
}): Promise<SaveFeedbackSettingsResult> {
  const user = await requirePage('feedback.manage')
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) {
    const issueAt = (field: string) =>
      parsed.error.issues.find(issue => issue.path.at(-1) === field)?.message
    const origins = issueAt('origins')
    const forPortal = issueAt('forPortal')
    return {
      ok: false,
      error: origins ?? forPortal ?? 'Invalid settings.',
      fieldErrors: origins || forPortal ? { origins, forPortal } : undefined,
    }
  }

  const settings = {
    enabled: parsed.data.settings.enabled,
    origins: feedbackSettingsOrigins(parsed.data.settings.origins),
    forPortal: parsed.data.settings.forPortal,
  }
  try {
    const saved = await updateProjectFeedbackSettings(
      parsed.data.projectId,
      settings
    )
    if (!saved) return { ok: false, error: 'Project not found.' }
    await logActivity({
      actorId: user.id,
      actorRole: user.role,
      ...eventFields(
        feedbackSettingsUpdatedEvent({ projectName: saved.name, ...settings })
      ),
      targetType: 'PROJECT',
      targetId: saved.id,
      targetProjectId: saved.id,
      targetCompanyId: saved.companyId,
    })
  } catch (error) {
    console.error('Failed to save feedback settings', error)
    return { ok: false, error: 'Unable to save the feedback settings.' }
  }

  // The layout reads which project takes the portal's own feedback.
  revalidatePath('/', 'layout')
  return { ok: true }
}
