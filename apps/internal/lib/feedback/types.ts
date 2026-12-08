import type { FeedbackType } from './constants'

/** The list's state filter. */
export const FEEDBACK_STATES = [
  'new',
  'task',
  'done',
  'closed',
  'spam',
  'not_spam',
] as const
export type FeedbackState = (typeof FEEDBACK_STATES)[number]

/** One picture on a report, by its place in the report's order. */
export type FeedbackImageRef = {
  position: number
  /** `screenshot` (taken by the widget) or `upload` (pasted or dropped). */
  source: 'screenshot' | 'upload'
}

/** One report as the triage list, its sheet and a project's tab show it. */
export type FeedbackReportRecord = {
  id: string
  type: FeedbackType
  message: string
  pageUrl: string | null
  pageTitle: string | null
  screenshotPath: string | null
  screenshotMimeType: string | null
  screenshotSize: number | null
  /** Its pictures in order: served by `/api/storage/feedback-screenshot/<id>?n=<position>`. */
  images: FeedbackImageRef[]
  reporterUserId: string | null
  reporterName: string | null
  reporterEmail: string | null
  origin: string | null
  userAgent: string | null
  viewport: string | null
  language: string | null
  timezone: string | null
  posthogReplayUrl: string | null
  /** How often each kind of console line happened (lines load separately). */
  consoleCounts: { errors: number; warnings: number; requests: number }
  spamReason: string | null
  taskId: string | null
  taskTitle: string | null
  taskStatus: string | null
  taskArchived: boolean
  /** When and by whom it was closed, turned into a task or marked spam. */
  handledAt: string | null
  handledById: string | null
  handledByName: string | null
  handledByHasPhoto: boolean
  createdAt: string
  deletedAt: string | null
  projectId: string
  projectName: string
  projectSlug: string | null
  projectType: string
  companyId: string | null
  clientName: string | null
  clientSlug: string | null
}
