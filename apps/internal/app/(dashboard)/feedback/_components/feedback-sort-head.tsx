'use client'

import { useListParams } from '@/hooks/use-list-params'
import {
  DEFAULT_FEEDBACK_SORT_VALUE,
  isFeedbackSortValue,
} from '@/lib/feedback/sort'

/**
 * The Feedback list's sort, for its column heads (`ListColumnHeads`), the
 * same as Submissions and the other lists. Sort changes go through
 * useListParams, so they reset paging.
 */
export function useFeedbackSort(basePath: string) {
  const { update, getParam } = useListParams({
    basePath,
    resetKeys: ['page'],
  })
  const raw = getParam('sort')
  return {
    sort: raw && isFeedbackSortValue(raw) ? raw : undefined,
    defaultSort: DEFAULT_FEEDBACK_SORT_VALUE,
    onSortChange: (next: string | undefined) => update({ sort: next }),
  }
}
