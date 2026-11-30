import { escapeHtml } from '@/lib/cli/markdown'

import { summarizeConsoleLog, type ConsoleLogEntry } from './console-log'
import { FEEDBACK_TYPE_LABELS, type FeedbackType } from './constants'

const TITLE_MAX = 80
const CONSOLE_FIRST_MAX = 300

/** The message's first line, shortened: a report's name in its sheet. */
export function feedbackHeadline(message: string): string {
  const firstLine =
    message
      .split('\n')
      .map(line => line.trim())
      .find(Boolean) ?? ''
  return firstLine.length > TITLE_MAX
    ? `${firstLine.slice(0, TITLE_MAX - 1).trimEnd()}…`
    : firstLine
}

/**
 * The task a report becomes: "Bug: <first line>" and a description holding
 * the whole message and where it came from. The description is the task
 * editor's HTML, so everything the reporter wrote is escaped.
 */
export function feedbackTaskDraft(report: {
  type: FeedbackType
  message: string
  pageUrl: string | null
  pageTitle: string | null
  reporterName: string | null
  reporterEmail: string | null
  posthogReplayUrl: string | null
  consoleLog?: readonly ConsoleLogEntry[] | null
}): { title: string; description: string } {
  const title = `${FEEDBACK_TYPE_LABELS[report.type]}: ${feedbackHeadline(report.message)}`

  const paragraphs = report.message
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(
      block =>
        `<p>${block
          .split('\n')
          .map(line => escapeHtml(line))
          .join('<br>')}</p>`
    )

  const details: string[] = []
  if (report.pageUrl) {
    details.push(
      `Page: <a href="${escapeHtml(report.pageUrl)}">${escapeHtml(
        report.pageTitle || report.pageUrl
      )}</a>`
    )
  }
  const reporter = [report.reporterName, report.reporterEmail]
    .filter(Boolean)
    .join(', ')
  if (reporter) details.push(`From: ${escapeHtml(reporter)}`)
  if (report.posthogReplayUrl) {
    details.push(
      `<a href="${escapeHtml(report.posthogReplayUrl)}">Session replay</a>`
    )
  }

  const consoleLog = report.consoleLog ?? []
  const consoleSummary = summarizeConsoleLog(consoleLog)
  if (consoleSummary) {
    const first =
      consoleLog.find(entry => entry.level === 'error') ?? consoleLog[0]
    const firstText = first
      ? first.message.length > CONSOLE_FIRST_MAX
        ? `${first.message.slice(0, CONSOLE_FIRST_MAX - 1)}…`
        : first.message
      : ''
    details.push(
      `Console: ${escapeHtml(consoleSummary)}${
        firstText ? `. First: <code>${escapeHtml(firstText)}</code>` : ''
      } (all of it is on the feedback report)`
    )
  }

  const description = [
    ...paragraphs,
    ...(details.length > 0 ? [`<p>${details.join('<br>')}</p>`] : []),
  ].join('')

  return { title, description }
}
