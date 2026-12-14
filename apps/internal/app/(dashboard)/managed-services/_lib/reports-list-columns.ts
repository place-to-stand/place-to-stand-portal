import type { MsArea } from '@/lib/managed-services/areas'
import { MS_AREA_LABELS, MS_AREA_VALUES } from '@/lib/managed-services/areas'
import { listColumnsFor, type ListColumn } from '@/lib/list-columns/columns'

export type ReportColumnId =
  | 'date'
  | 'state'
  | MsArea
  | 'review'
  | 'new'
  | 'resolved'
  | 'gaps'
  | 'cost'

/** The counts a running or failed report shows one line across instead. */
export const REPORT_COUNT_COLUMNS = [
  'review',
  'new',
  'resolved',
  'gaps',
] as const satisfies readonly ReportColumnId[]

/**
 * A managed client's Reports list's columns: one rating column per area,
 * then the report's counts, then Cost.
 */
export function reportListColumns() {
  const areas: ListColumn<ReportColumnId>[] = MS_AREA_VALUES.map(area => ({
    id: area,
    label: MS_AREA_LABELS[area],
    sort: area,
    width: 112,
  }))
  return listColumnsFor<ReportColumnId>([
    { id: 'date', label: 'Date', sort: 'date', width: 152, pinned: true },
    { id: 'state', label: 'State', width: 120 },
    ...areas,
    {
      id: 'review',
      label: 'To review',
      sort: 'review',
      width: 96,
      align: 'right',
    },
    { id: 'new', label: 'New', sort: 'new', width: 72, align: 'right' },
    {
      id: 'resolved',
      label: 'Resolved',
      sort: 'resolved',
      width: 96,
      align: 'right',
    },
    // Its ? needs room beside the sort arrow, so it can't go as narrow.
    {
      id: 'gaps',
      label: 'Gaps',
      sort: 'gaps',
      width: 136,
      minWidth: 104,
      align: 'center',
    },
    { id: 'cost', label: 'Cost', sort: 'cost', align: 'right', width: 112 },
  ])
}
