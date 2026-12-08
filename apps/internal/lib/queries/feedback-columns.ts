import 'server-only'

import { alias } from 'drizzle-orm/pg-core'
import { eq, isNotNull, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm'

import { feedbackReports, projects, tasks, users } from '@/lib/db/schema'
import type { FeedbackSortField } from '@/lib/feedback/sort'
import type { ParsedSort } from '@/lib/pagination/sort'
import { personNameOf } from '@pts/db/names'

/** The people and values the Feedback list's queries share. */

export const reporter = alias(users, 'feedback_reporter')
export const handler = alias(users, 'feedback_handler')

/** The reporter's name: their person's when signed in, else what they typed. */
export const reporterNameSql = sql<string | null>`coalesce(${personNameOf(
  'feedback_reporter'
)}, ${feedbackReports.reporterName})`

/** The reporter's email: their sign-in's when signed in, else what they typed. */
export const reporterEmailSql = sql<
  string | null
>`coalesce(${reporter.email}, ${feedbackReports.reporterEmail})`

/** Its task is done or archived: the report shows as Done. */
export const taskDoneSql = or(
  eq(tasks.status, 'DONE'),
  isNotNull(tasks.deletedAt)
)

/** The State column's order: where each report stands in its flow. */
const stateRankSql = sql<number>`case
  when ${feedbackReports.spamReason} is not null then 4
  when ${feedbackReports.taskId} is not null
    and (${tasks.status} = 'DONE' or ${tasks.deletedAt} is not null) then 2
  when ${feedbackReports.taskId} is not null then 1
  when ${feedbackReports.handledAt} is not null then 3
  else 0
end`

/** One sort key in the chosen direction, empty values last either way. */
type Order = (column: SQLWrapper) => SQL

const SORT_EXPRESSIONS: Record<FeedbackSortField, (by: Order) => SQL[]> = {
  received: by => [by(feedbackReports.createdAt)],
  type: by => [by(feedbackReports.type)],
  message: by => [by(sql`lower(${feedbackReports.message})`)],
  project: by => [by(sql`lower(${projects.name})`)],
  from: by => [
    by(sql`lower(coalesce(${reporterNameSql}, ${reporterEmailSql}, ''))`),
  ],
  state: by => [by(stateRankSql)],
  archived: by => [by(feedbackReports.deletedAt)],
}

/** The ORDER BY keys for a sort, before the tie-breakers. */
export function feedbackSortKeys(sort: ParsedSort<FeedbackSortField>): SQL[] {
  const by: Order = column =>
    sort.direction === 'asc'
      ? sql`${column} asc nulls last`
      : sql`${column} desc nulls last`
  return SORT_EXPRESSIONS[sort.field](by)
}
