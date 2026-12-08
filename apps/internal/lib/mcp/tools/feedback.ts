import 'server-only'

import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import {
  fetchFeedbackReportById,
  fetchFeedbackReports,
} from '@/lib/data/feedback'
import { FEEDBACK_TYPES } from '@/lib/feedback/constants'
import type { FeedbackReportRecord } from '@/lib/feedback/types'
import { FEEDBACK_STATES } from '@/lib/feedback/types'
import { getFeedbackConsoleLog } from '@/lib/queries/feedback'

import { clip, listLimit, searchText } from '../output'
import { defineTool } from '../tool'

/** A report as agents read it: what was said, where, by whom, and its state. */
function serializeFeedback(report: FeedbackReportRecord) {
  return {
    id: report.id,
    type: report.type,
    message: report.message,
    pageUrl: report.pageUrl,
    pageTitle: report.pageTitle,
    reporterName: report.reporterName,
    reporterEmail: report.reporterEmail,
    project: { id: report.projectId, name: report.projectName },
    imageCount: report.images.length,
    consoleCounts: report.consoleCounts,
    replayUrl: report.posthogReplayUrl,
    spamReason: report.spamReason,
    task: report.taskId
      ? {
          id: report.taskId,
          title: report.taskTitle,
          status: report.taskStatus,
        }
      : null,
    handledAt: report.handledAt,
    handledBy: report.handledByName,
    createdAt: report.createdAt,
    archived: report.deletedAt !== null,
  }
}

/**
 * Feedback reports sent from project websites and the portal, read only.
 * Turning one into a task, closing it and marking spam stay in the portal.
 */
export function registerFeedbackTools(server: McpServer) {
  defineTool(server, {
    name: 'list_feedback',
    title: 'List feedback reports',
    description:
      'List feedback reports (bugs, requests and questions sent with the feedback widget), newest first, with the page, reporter, project and state. state new lists reports nobody has handled, task those turned into a task still open, done those whose task is done or archived. Messages are previews; get_feedback returns the whole report with its console log. Screenshots are not returned: imageCount says how many there are, and the portal shows them.',
    effect: 'read',
    input: {
      projectId: z.uuid().optional().describe('Only this project’s reports.'),
      type: z.enum(FEEDBACK_TYPES).optional(),
      state: z.enum(FEEDBACK_STATES).optional(),
      archived: z
        .boolean()
        .default(false)
        .describe('List archived reports instead.'),
      search: searchText
        .describe('Match on message, page, reporter or project.')
        .optional(),
      limit: listLimit,
    },
    run: async (
      { projectId, type, state, archived, search, limit },
      { user }
    ) => {
      const result = await fetchFeedbackReports(user, {
        page: 1,
        pageSize: limit,
        projectId,
        type,
        state,
        archived,
        search,
      })
      return {
        items: result.items.map(report => {
          const item = serializeFeedback(report)
          return { ...item, message: clip(item.message, 'get_feedback') }
        }),
        hasMore: result.totalCount > result.items.length,
        totalCount: result.totalCount,
      }
    },
  })

  defineTool(server, {
    name: 'get_feedback',
    title: 'Get feedback report',
    description:
      'One feedback report in full: the message, page, browser, reporter, task, and the console errors, warnings and failed requests sent with a bug.',
    effect: 'read',
    input: {
      feedbackId: z.uuid().describe('Feedback report UUID.'),
    },
    run: async ({ feedbackId }, { user }) => {
      const report = await fetchFeedbackReportById(user, feedbackId)
      return {
        feedback: {
          ...serializeFeedback(report),
          userAgent: report.userAgent,
          viewport: report.viewport,
          language: report.language,
          timezone: report.timezone,
          origin: report.origin,
          consoleLog: await getFeedbackConsoleLog(report.id),
        },
      }
    },
  })
}
