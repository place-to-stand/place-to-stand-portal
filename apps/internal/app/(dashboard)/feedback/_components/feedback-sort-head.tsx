'use client'

import { SortableTableHead } from '@/components/table-toolbar/sortable-table-head'
import { useListParams } from '@/hooks/use-list-params'
import {
  DEFAULT_FEEDBACK_SORT_VALUE,
  isFeedbackSortValue,
  type FeedbackSortField,
} from '@/lib/feedback/sort'

/**
 * The Feedback list's sortable column headers, the same as Submissions and
 * the other lists. Sort changes go through useListParams, so they reset
 * paging.
 */
export function useFeedbackSortHead(basePath: string) {
  const { update, getParam } = useListParams({
    basePath,
    resetKeys: ['page'],
  })
  const raw = getParam('sort')
  const sort = raw && isFeedbackSortValue(raw) ? raw : undefined
  return (field: FeedbackSortField, label: string, className?: string) => (
    <SortableTableHead
      field={field}
      sort={sort}
      defaultSort={DEFAULT_FEEDBACK_SORT_VALUE}
      onSortChange={next => update({ sort: next })}
      className={className}
    >
      {label}
    </SortableTableHead>
  )
}
