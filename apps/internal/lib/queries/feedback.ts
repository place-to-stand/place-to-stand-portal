import 'server-only'

import {
  and,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'

import { db } from '@/lib/db'
import { companies, feedbackReports, projects, tasks } from '@/lib/db/schema'
import {
  readConsoleLog,
  type ConsoleLogEntry,
} from '@/lib/feedback/console-log'
import type { FeedbackType } from '@/lib/feedback/constants'
import type {
  FeedbackImageRef,
  FeedbackReportRecord,
  FeedbackState,
} from '@/lib/feedback/types'
import { createSearchPattern } from '@/lib/pagination/cursor'
import type { ParsedSort } from '@/lib/pagination/sort'
import {
  DEFAULT_FEEDBACK_SORT,
  type FeedbackSortField,
} from '@/lib/feedback/sort'

import {
  feedbackSortKeys,
  handler,
  reporter,
  reporterEmailSql,
  reporterNameSql,
  taskDoneSql,
} from './feedback-columns'
import { personAvatarOf, personNameOf } from '@pts/db/names'
import type { NewFeedbackReport } from '@pts/db/types'

export type FeedbackFilters = {
  /** false/undefined: active rows. true: archived rows. */
  archived?: boolean
  projectId?: string
  type?: FeedbackType
  state?: FeedbackState
  /** Message, page, reporter name or email, project name. */
  search?: string
}

/**
 * New: nobody has handled it. Not closed, not spam, not a task (the list
 * shows those as Closed, Spam and Task, so they never count as new).
 */
const newReportSql = and(
  isNull(feedbackReports.handledAt),
  isNull(feedbackReports.spamReason),
  isNull(feedbackReports.taskId)
)

function buildFilters({
  archived,
  projectId,
  type,
  state,
  search,
}: FeedbackFilters): SQL | undefined {
  const pattern = search?.trim() ? createSearchPattern(search) : null

  return and(
    archived
      ? isNotNull(feedbackReports.deletedAt)
      : isNull(feedbackReports.deletedAt),
    projectId ? eq(feedbackReports.projectId, projectId) : undefined,
    type ? eq(feedbackReports.type, type) : undefined,
    state === 'new' ? newReportSql : undefined,
    state === 'task'
      ? and(
          isNotNull(feedbackReports.taskId),
          isNull(feedbackReports.spamReason),
          sql`not (${taskDoneSql})`
        )
      : undefined,
    state === 'done'
      ? and(
          isNotNull(feedbackReports.taskId),
          isNull(feedbackReports.spamReason),
          taskDoneSql
        )
      : undefined,
    state === 'closed'
      ? and(
          isNotNull(feedbackReports.handledAt),
          isNull(feedbackReports.taskId),
          isNull(feedbackReports.spamReason)
        )
      : undefined,
    state === 'spam' ? isNotNull(feedbackReports.spamReason) : undefined,
    state === 'not_spam' ? isNull(feedbackReports.spamReason) : undefined,
    pattern
      ? or(
          ilike(feedbackReports.message, pattern),
          ilike(feedbackReports.pageUrl, pattern),
          ilike(reporterEmailSql, pattern),
          ilike(reporterNameSql, pattern),
          ilike(projects.name, pattern)
        )
      : undefined
  )
}

/** The outer row's log, named in full so the subquery can't rebind it. */
const CONSOLE_LOG_COLUMN = sql.raw('"feedback_reports"."console_log"')

/** How many times console lines of one level happened, from `console_log`. */
const consoleTotal = (level: string) =>
  sql<number>`coalesce((
    select sum(case when jsonb_typeof(entry->'count') = 'number' then (entry->>'count')::numeric else 1 end)
    from jsonb_array_elements(
      case when jsonb_typeof(${CONSOLE_LOG_COLUMN}) = 'array'
        then ${CONSOLE_LOG_COLUMN} else '[]'::jsonb end
    ) as entry
    where entry->>'level' = ${level}
  ), 0)::int`

/**
 * The report's pictures in order. A report sent before the images table (or
 * by the old portal while the migration and the deploy were apart) has only
 * `screenshot_path`: it shows as one screenshot.
 */
const feedbackImagesSql = sql<FeedbackImageRef[]>`coalesce(
  (select jsonb_agg(jsonb_build_object('position', image.position, 'source', image.source) order by image.position)
    from feedback_report_images as image
    where image.report_id = "feedback_reports"."id"),
  case when "feedback_reports"."screenshot_path" is not null
    then jsonb_build_array(jsonb_build_object('position', 0, 'source', 'screenshot'))
    else '[]'::jsonb end
)`

const recordColumns = {
  id: feedbackReports.id,
  type: feedbackReports.type,
  message: feedbackReports.message,
  pageUrl: feedbackReports.pageUrl,
  pageTitle: feedbackReports.pageTitle,
  screenshotPath: feedbackReports.screenshotPath,
  screenshotMimeType: feedbackReports.screenshotMimeType,
  screenshotSize: feedbackReports.screenshotSize,
  images: feedbackImagesSql,
  reporterUserId: feedbackReports.reporterUserId,
  reporterName: reporterNameSql,
  reporterEmail: reporterEmailSql,
  origin: feedbackReports.origin,
  userAgent: feedbackReports.userAgent,
  viewport: feedbackReports.viewport,
  language: feedbackReports.language,
  timezone: feedbackReports.timezone,
  posthogReplayUrl: feedbackReports.posthogReplayUrl,
  consoleCounts: {
    errors: consoleTotal('error'),
    warnings: consoleTotal('warn'),
    requests: consoleTotal('request'),
  },
  spamReason: feedbackReports.spamReason,
  taskId: feedbackReports.taskId,
  taskTitle: tasks.title,
  taskStatus: tasks.status,
  taskArchived: sql<boolean>`${tasks.deletedAt} is not null`,
  handledAt: feedbackReports.handledAt,
  handledById: handler.id,
  handledByName: personNameOf('feedback_handler'),
  handledByHasPhoto: sql<boolean>`${personAvatarOf('feedback_handler')} is not null`,
  createdAt: feedbackReports.createdAt,
  deletedAt: feedbackReports.deletedAt,
  projectId: projects.id,
  projectName: projects.name,
  projectSlug: projects.slug,
  projectType: projects.type,
  companyId: projects.companyId,
  clientName: companies.name,
  clientSlug: companies.slug,
}

function selectRecords() {
  return db
    .select(recordColumns)
    .from(feedbackReports)
    .innerJoin(projects, eq(projects.id, feedbackReports.projectId))
    .leftJoin(companies, eq(companies.id, projects.companyId))
    .leftJoin(tasks, eq(tasks.id, feedbackReports.taskId))
    .leftJoin(reporter, eq(reporter.id, feedbackReports.reporterUserId))
    .leftJoin(handler, eq(handler.id, feedbackReports.handledBy))
}

function countRecords(where: SQL | undefined) {
  return db
    .select({ value: count() })
    .from(feedbackReports)
    .innerJoin(projects, eq(projects.id, feedbackReports.projectId))
    .leftJoin(tasks, eq(tasks.id, feedbackReports.taskId))
    .leftJoin(reporter, eq(reporter.id, feedbackReports.reporterUserId))
    .where(where)
}

export async function listFeedbackReports(
  filters: FeedbackFilters,
  {
    limit,
    offset,
    sort = DEFAULT_FEEDBACK_SORT,
  }: {
    limit: number
    offset: number
    sort?: ParsedSort<FeedbackSortField>
  }
): Promise<FeedbackReportRecord[]> {
  return (
    selectRecords()
      .where(buildFilters(filters))
      // Newest first, then the id, break ties, so offset pages stay stable.
      .orderBy(
        ...feedbackSortKeys(sort),
        desc(feedbackReports.createdAt),
        desc(feedbackReports.id)
      )
      .limit(limit)
      .offset(offset)
  )
}

export async function countFeedbackReports(
  filters: FeedbackFilters
): Promise<number> {
  const [row] = await countRecords(buildFilters(filters))
  return Number(row?.value ?? 0)
}

/** New reports, not archived (the nav pill). */
export async function countNewFeedbackReports(): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(feedbackReports)
    .where(and(isNull(feedbackReports.deletedAt), newReportSql))
  return Number(row?.value ?? 0)
}

/** A report's console lines (left out of the list: they can be long). */
export async function getFeedbackConsoleLog(
  id: string
): Promise<ConsoleLogEntry[] | null> {
  const [row] = await db
    .select({ consoleLog: feedbackReports.consoleLog })
    .from(feedbackReports)
    .where(eq(feedbackReports.id, id))
    .limit(1)
  return row ? readConsoleLog(row.consoleLog) : null
}

export async function getFeedbackReportById(
  id: string
): Promise<FeedbackReportRecord | null> {
  const [row] = await selectRecords().where(eq(feedbackReports.id, id)).limit(1)
  return row ?? null
}

export async function insertFeedbackReport(
  row: NewFeedbackReport
): Promise<{ id: string }> {
  const [inserted] = await db
    .insert(feedbackReports)
    .values(row)
    .returning({ id: feedbackReports.id })
  if (!inserted) throw new Error('Feedback report insert returned no row')
  return inserted
}

/**
 * Updates one report. `expect` narrows the row the update may touch (active
 * or archived, its state), so a stale screen can't act twice.
 * Returns false when no row matched.
 */
export async function updateFeedbackReport(
  id: string,
  patch: Partial<NewFeedbackReport>,
  expect: {
    archived?: boolean
    withoutTask?: boolean
    /** Only a report that isn't spam (closing it, turning it into a task). */
    notSpam?: boolean
    /** Only a spam report (Not spam). */
    spam?: boolean
    /** True: only a closed report; false: only one nobody has handled. */
    handled?: boolean
  } = {}
): Promise<boolean> {
  const rows = await db
    .update(feedbackReports)
    .set({ ...patch, updatedAt: sql`now()` })
    .where(
      and(
        eq(feedbackReports.id, id),
        expect.archived === undefined
          ? undefined
          : expect.archived
            ? isNotNull(feedbackReports.deletedAt)
            : isNull(feedbackReports.deletedAt),
        expect.withoutTask ? isNull(feedbackReports.taskId) : undefined,
        expect.notSpam ? isNull(feedbackReports.spamReason) : undefined,
        expect.spam ? isNotNull(feedbackReports.spamReason) : undefined,
        expect.handled === undefined
          ? undefined
          : expect.handled
            ? isNotNull(feedbackReports.handledAt)
            : isNull(feedbackReports.handledAt)
      )
    )
    .returning({ id: feedbackReports.id })
  return rows.length > 0
}

/** The reports a task was made from, for its record cards. */
export async function listFeedbackReportsForTask(taskId: string) {
  return db
    .select({
      id: feedbackReports.id,
      message: feedbackReports.message,
      type: feedbackReports.type,
      createdAt: feedbackReports.createdAt,
      archived: sql<boolean>`${feedbackReports.deletedAt} is not null`,
    })
    .from(feedbackReports)
    .where(eq(feedbackReports.taskId, taskId))
    .orderBy(desc(feedbackReports.createdAt))
}
