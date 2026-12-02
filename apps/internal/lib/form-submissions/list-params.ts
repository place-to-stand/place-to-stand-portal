import {
  isFormSubmissionKind,
  isFormSubmissionStatus,
} from '@/lib/form-submissions/constants'
import {
  parseContactFilter,
  parseSubmissionsSort,
} from '@/lib/form-submissions/filters'
import { isSubmissionState } from '@/lib/form-submissions/state'
import { firstParam, type RawSearchParams } from '@/lib/pagination/params'

/**
 * The submissions list's filters, read from its URL. Shared by the list
 * page and bulk actions on "every matching submission", so both see the
 * same rows.
 */
export function parseSubmissionsListParams(
  params: RawSearchParams,
  mode: 'active' | 'archive'
) {
  const kindParam = firstParam(params.kind)
  const statusParam = firstParam(params.status)
  const stateParam = firstParam(params.state)
  // Links from before the State filter: ?unacknowledged=1|0 and ?spam=1.
  const unacknowledged = firstParam(params.unacknowledged)
  const legacyState =
    mode === 'active' && unacknowledged === '1'
      ? 'new'
      : mode === 'active' && unacknowledged === '0'
        ? 'closed'
        : firstParam(params.spam) === '1'
          ? 'spam'
          : undefined

  return {
    page: Math.max(1, Number.parseInt(firstParam(params.page) ?? '1', 10) || 1),
    kind: isFormSubmissionKind(kindParam) ? kindParam : undefined,
    status: isFormSubmissionStatus(statusParam) ? statusParam : undefined,
    /** New, Lead, Closed or Spam. */
    state: isSubmissionState(stateParam) ? stateParam : legacyState,
    search: firstParam(params.q)?.trim() || undefined,
    // oxlint-disable-next-line pts/sheets -- the has-contact filter (yes/no), not a person sheet
    hasContact: parseContactFilter(firstParam(params.contact)),
    sort: parseSubmissionsSort(firstParam(params.sort)),
  }
}
