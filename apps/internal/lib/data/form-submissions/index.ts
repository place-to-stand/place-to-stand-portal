import 'server-only'

import { cache } from 'react'

import type { AppUser } from '@/lib/auth/session'
import { assertAdmin, assertCan } from '@/lib/auth/permissions'
import { NotFoundError } from '@/lib/errors/http'
import {
  countFormSubmissions,
  countUnacknowledgedFormSubmissions,
  getFormSubmissionById,
  getFormSubmissionHandlers,
  listFormSubmissions,
  listFormSubmissionsForLead,
} from '@/lib/queries/form-submissions'
import {
  extractAuditResponses,
  extractAuditResult,
  type FormSubmissionKindValue,
  type FormSubmissionRecord,
  type FormSubmissionStatusValue,
} from '@/lib/form-submissions/types'
import type { SubmissionSortField } from '@/lib/form-submissions/filters'
import type { SubmissionRowState } from '@/lib/form-submissions/state'
import type { ParsedSort } from '@/lib/pagination/sort'
import type { FormSubmission } from '@pts/db/types'

type FormSubmissionsPage = {
  items: FormSubmissionRecord[]
  /** Rows matching the active filters (drives paging + `Showing N of M`). */
  totalCount: number
  /** Tab-scoped total ignoring filters (the PageShell count denominator). */
  unfilteredTotalCount: number
  totalPages: number
}

type FetchOptions = {
  page: number
  pageSize: number
  kind?: FormSubmissionKindValue
  status?: FormSubmissionStatusValue
  /** Rows that warrant attention and are not yet acknowledged. */
  unacknowledgedOnly?: boolean
  /** Complement of the quick filter: rows already acknowledged. */
  acknowledgedOnly?: boolean
  /** true: archived rows (Archive tab). Default: active rows. */
  archived?: boolean
  /** Fuzzy identity search: name, email, company. */
  search?: string
  /** `?contact=`: true for identified rows, false for anonymous ones. */
  hasContact?: boolean
  /** `?spam=`: true for spam only, false for everything but spam. */
  spam?: boolean
  /** `?state=`: New, Lead, Closed or Spam. */
  state?: SubmissionRowState
  /** Validated `?sort=`; defaults to received desc. */
  sort?: ParsedSort<SubmissionSortField>
}

async function toRecords(
  rows: FormSubmission[]
): Promise<FormSubmissionRecord[]> {
  const ids = (values: Array<string | null>) => [
    ...new Set(values.filter((value): value is string => value !== null)),
  ]
  const { people, leads } = await getFormSubmissionHandlers(
    ids(rows.map(row => row.acknowledgedBy)),
    ids(rows.map(row => row.leadId))
  )
  return rows.map(row => {
    // Spam the checks caught was nobody's call: whoever closed the row
    // before did not mark it.
    const caughtByChecks =
      row.spamReason !== null && row.spamReason !== 'marked'
    const handler =
      row.acknowledgedBy && !caughtByChecks
        ? people.get(row.acknowledgedBy)
        : null
    return {
      ...row,
      responses: extractAuditResponses(row.responses),
      result: extractAuditResult(row.result),
      handledByName: handler?.name ?? null,
      handledByHasPhoto: handler?.hasPhoto ?? false,
      lead: row.leadId ? (leads.get(row.leadId) ?? null) : null,
    }
  })
}

export const fetchFormSubmissions = cache(
  async (
    user: AppUser,
    {
      page,
      pageSize,
      kind,
      status,
      unacknowledgedOnly,
      acknowledgedOnly,
      archived,
      search,
      hasContact,
      spam,
      state,
      sort,
    }: FetchOptions
  ): Promise<FormSubmissionsPage> => {
    // Submissions are admin-only - enforce at data layer for defense in depth
    assertAdmin(user)

    const [rows, totalCount, unfilteredTotalCount] = await Promise.all([
      listFormSubmissions({
        offset: (page - 1) * pageSize,
        limit: pageSize,
        kind,
        status,
        unacknowledgedOnly,
        acknowledgedOnly,
        archived,
        search,
        hasContact,
        spam,
        state,
        sort,
      }),
      countFormSubmissions({
        kind,
        status,
        unacknowledgedOnly,
        acknowledgedOnly,
        archived,
        search,
        hasContact,
        spam,
        state,
      }),
      // Tab-scoped only: same active/archive slice, filters stripped.
      countFormSubmissions({ archived }),
    ])

    return {
      items: await toRecords(rows),
      totalCount,
      unfilteredTotalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    }
  }
)

export const fetchUnacknowledgedSubmissionCount = cache(
  async (user: AppUser): Promise<number> => {
    assertAdmin(user)

    return countUnacknowledgedFormSubmissions()
  }
)

export const fetchFormSubmissionById = cache(
  async (
    user: AppUser,
    id: string,
    includeArchived = false
  ): Promise<FormSubmissionRecord> => {
    assertAdmin(user)

    const row = await getFormSubmissionById(id, { includeArchived })

    if (!row) {
      throw new NotFoundError('Submission not found')
    }

    const [record] = await toRecords([row])
    return record
  }
)

/** The submissions a lead was made from (Submissions admins only). */
export const fetchLeadFormSubmissions = cache(
  async (user: AppUser, leadId: string) => {
    assertCan(user, 'submissions.manage')
    return listFormSubmissionsForLead(leadId)
  }
)
