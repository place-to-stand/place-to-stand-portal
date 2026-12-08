import { parseSortParam, type ParsedSort } from '@/lib/pagination/sort'

/**
 * Sort allowlist for the Feedback lists (offset paged, so each field needs
 * only an ORDER BY expression in the query). One per column.
 */
export const FEEDBACK_SORT_FIELDS = [
  'received',
  'type',
  'message',
  'project',
  'from',
  'state',
  'archived',
] as const
export type FeedbackSortField = (typeof FEEDBACK_SORT_FIELDS)[number]

export const DEFAULT_FEEDBACK_SORT = {
  field: 'received',
  direction: 'desc',
} as const satisfies ParsedSort<FeedbackSortField>

export const DEFAULT_FEEDBACK_SORT_VALUE = 'received:desc' as const

export function isFeedbackSortValue(value: string): boolean {
  const [field, direction] = value.split(':')
  return (
    (FEEDBACK_SORT_FIELDS as readonly string[]).includes(field) &&
    (direction === 'asc' || direction === 'desc')
  )
}

/** `?sort=`: anything else falls back to newest first. */
export function parseFeedbackSort(
  raw: string | undefined
): ParsedSort<FeedbackSortField> {
  return parseSortParam(raw, FEEDBACK_SORT_FIELDS, DEFAULT_FEEDBACK_SORT)
}
