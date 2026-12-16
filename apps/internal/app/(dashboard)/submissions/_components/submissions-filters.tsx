'use client'

import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { ListColumnsMenu } from '@/components/table/list-columns'
import { submissionListColumns, submissionListView } from '../_lib/list-columns'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { useListParams } from '@/hooks/use-list-params'
import {
  FORM_SUBMISSION_KIND_LABELS,
  FORM_SUBMISSION_KIND_TOKENS,
  FORM_SUBMISSION_KIND_VALUES,
  FORM_SUBMISSION_STATUS_LABELS,
  FORM_SUBMISSION_STATUS_TOKENS,
  FORM_SUBMISSION_STATUS_VALUES,
  isFormSubmissionKind,
  isFormSubmissionStatus,
  type FormSubmissionKind,
  type FormSubmissionStatus,
} from '@/lib/form-submissions/constants'
import { isContactFilterValue } from '@/lib/form-submissions/filters'
import {
  isSubmissionState,
  SUBMISSION_STATE_LABELS,
  SUBMISSION_STATE_TOKENS,
  SUBMISSION_STATES,
  type SubmissionRowState,
} from '@/lib/form-submissions/state'

const STATE_OPTIONS = SUBMISSION_STATES.map(state => ({
  value: state,
  label: SUBMISSION_STATE_LABELS[state],
  badgeClassName: SUBMISSION_STATE_TOKENS[state],
}))

// One param, two states: '1' or '0'; absent means no filter.
const CONTACT_OPTIONS = [
  { value: '1', label: 'With contact details only' },
  { value: '0', label: 'Anonymous only' },
]

const KIND_OPTIONS = FORM_SUBMISSION_KIND_VALUES.map(kind => ({
  value: kind,
  label: FORM_SUBMISSION_KIND_LABELS[kind],
  badgeClassName: FORM_SUBMISSION_KIND_TOKENS[kind],
}))

const STATUS_OPTIONS = FORM_SUBMISSION_STATUS_VALUES.map(status => ({
  value: status,
  label: FORM_SUBMISSION_STATUS_LABELS[status],
  badgeClassName: FORM_SUBMISSION_STATUS_TOKENS[status],
}))

type SubmissionsFiltersProps = {
  search?: string
  activeKind?: FormSubmissionKind
  activeStatus?: FormSubmissionStatus
  /** `?contact=` — true: identified rows only, false: anonymous only. */
  activeContact?: boolean
  /** `?state=`: New, Lead, Closed or Spam. */
  activeState?: SubmissionRowState
  /** Base path to push filter changes to — '/submissions' or '/submissions/archive'. */
  basePath: string
  mode: 'active' | 'archive'
}

export function SubmissionsFilters({
  search,
  activeKind,
  activeStatus,
  activeContact,
  activeState,
  basePath,
  mode,
}: SubmissionsFiltersProps) {
  // Filters reset to page 1 — staying on page 7 of a smaller result set
  // would render an empty table (offset pagination).
  const { update, hasActiveFilters, reset } = useListParams({
    basePath,
    resetKeys: ['page'],
    filters: {
      q: {},
      state: { isValid: value => isSubmissionState(value) },
      kind: { isValid: value => isFormSubmissionKind(value) },
      status: { isValid: value => isFormSubmissionStatus(value) },
      contact: { isValid: isContactFilterValue },
    },
  })

  return (
    <FilterBar
      columns={
        <ListColumnsMenu
          view={submissionListView(mode)}
          columns={submissionListColumns({ mode })}
        />
      }
      search={
        <SearchInput
          value={search}
          onCommit={value => update({ q: value })}
          placeholder='Search submissions…'
        />
      }
      activeFilterCount={
        [activeState, activeKind, activeStatus, activeContact].filter(
          value => value !== undefined
        ).length
      }
      showReset={hasActiveFilters}
      onReset={reset}
    >
      <FilterSelect
        value={activeState}
        onChange={value => update({ state: value })}
        placeholder='All submissions'
        options={STATE_OPTIONS}
      />
      <FilterSelect
        value={activeKind}
        onChange={value => update({ kind: value })}
        placeholder='All forms'
        options={KIND_OPTIONS}
      />
      <FilterSelect
        value={activeStatus}
        onChange={value => update({ status: value })}
        placeholder='All statuses'
        options={STATUS_OPTIONS}
      />
      <FilterSelect
        value={
          activeContact === undefined ? undefined : activeContact ? '1' : '0'
        }
        onChange={value => update({ contact: value })}
        placeholder='All visitors'
        options={CONTACT_OPTIONS}
      />
    </FilterBar>
  )
}
