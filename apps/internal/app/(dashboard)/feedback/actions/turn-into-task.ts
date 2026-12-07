'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { feedbackTurnedIntoTaskEvent } from '@/lib/activity/events'
import { logFeedbackActivity } from '@/lib/activity/feedback-log'

import { requirePage } from '@/lib/auth/session'
import { feedbackTaskDraft } from '@/lib/feedback/task-draft'
import {
  getFeedbackConsoleLog,
  getFeedbackReportById,
  updateFeedbackReport,
} from '@/lib/queries/feedback'
import { listFeedbackImageFiles } from '@/lib/queries/feedback-images'
import { projectTaskHref } from '@/lib/sheets/hrefs'
import { TASK_ATTACHMENT_BUCKET } from '@/lib/storage/task-attachment-constants'
import {
  deleteAttachmentObject,
  ensureTaskAttachmentBucket,
  generatePendingAttachmentPath,
  resolveAttachmentExtension,
} from '@/lib/storage/task-attachments'
import { getSupabaseServiceClient } from '@/lib/supabase/service'
import { archiveTask } from '@/lib/tasks/archive-task'
import { revalidateTaskViews } from '@/lib/tasks/revalidate-task-views'
import { saveTaskForActor } from '@/lib/tasks/save-task-core'

import type { TurnIntoTaskResult } from './types'

const idSchema = z.object({ id: z.uuid() })

/**
 * Makes a task on the report's project from the report: its message, page,
 * reporter and replay link in the description, and copies of its pictures
 * as attachments (the report keeps its own). The task starts On deck with
 * nobody assigned. The report then points at the task, handled by whoever made it.
 */
export async function turnFeedbackIntoTask(input: {
  id: string
}): Promise<TurnIntoTaskResult> {
  const user = await requirePage('feedback.manage')
  const parsed = idSchema.safeParse(input)
  if (!parsed.success) return { error: 'Invalid request.' }

  const report = await getFeedbackReportById(parsed.data.id)
  if (!report || report.deletedAt) return { error: 'Report not found.' }
  if (report.taskId) return { error: 'This report is already a task.' }
  if (report.spamReason) {
    return {
      error: 'This report is marked as spam. Mark it as not spam first.',
    }
  }

  const storage = getSupabaseServiceClient()
  const pending: {
    path: string
    originalName: string
    mimeType: string
    fileSize: number
  }[] = []
  const removePending = () =>
    Promise.all(
      pending.map(file =>
        deleteAttachmentObject({ client: storage, path: file.path }).catch(
          () => {}
        )
      )
    )

  const images = await listFeedbackImageFiles(report.id)
  if (images.length) await ensureTaskAttachmentBucket(storage)
  for (const [index, image] of images.entries()) {
    const extension = resolveAttachmentExtension(image.mimeType)
    if (!extension) continue
    const path = generatePendingAttachmentPath({
      actorId: user.id,
      extension,
    })
    const { error } = await storage.storage
      .from(TASK_ATTACHMENT_BUCKET)
      .copy(image.storagePath, path)
    if (error) {
      console.error('Failed to copy feedback image', error)
      await removePending()
      return { error: 'Unable to copy the images to the task.' }
    }
    pending.push({
      path,
      originalName:
        images.length > 1
          ? `screenshot-${index + 1}.${extension}`
          : `screenshot.${extension}`,
      mimeType: image.mimeType,
      fileSize: Math.max(1, image.size),
    })
  }

  const draft = feedbackTaskDraft({
    ...report,
    consoleLog: await getFeedbackConsoleLog(report.id),
  })
  const result = await saveTaskForActor(
    user,
    {
      projectId: report.projectId,
      title: draft.title,
      description: draft.description,
      status: 'ON_DECK',
      assigneeIds: [],
      attachments: {
        toAttach: pending,
        toRemove: [],
      },
    },
    'ADMIN_UI'
  )

  if (!result.taskId) {
    await removePending()
    return { error: result.error ?? 'Unable to create the task.' }
  }

  // Claim the report for this task. If someone else turned it into a task a
  // moment ago, this one is a duplicate: archive it and point at theirs.
  const claimed = await updateFeedbackReport(
    report.id,
    {
      taskId: result.taskId,
      handledAt: new Date().toISOString(),
      handledBy: user.id,
    },
    { archived: false, withoutTask: true, notSpam: true }
  )
  if (!claimed) {
    await archiveTask(user, result.taskId).catch(error =>
      console.error('Failed to archive duplicate feedback task', error)
    )
    return { error: 'This report has changed. Reload and try again.' }
  }

  await logFeedbackActivity(user, report, args =>
    feedbackTurnedIntoTaskEvent({
      ...args,
      taskId: result.taskId,
      taskTitle: draft.title,
    })
  )

  revalidateTaskViews()
  revalidatePath('/', 'layout')

  return {
    taskId: result.taskId,
    href: projectTaskHref(
      {
        projectSlug: report.projectSlug,
        projectType: report.projectType,
        clientSlug: report.clientSlug,
      },
      result.taskId
    ),
  }
}
