import type { MsArea } from '@/lib/managed-services/areas'
import { MS_AREA_LABELS, MS_AREA_VALUES } from '@/lib/managed-services/areas'
import { listColumnsFor, type ListColumn } from '@/lib/list-columns/columns'

export type ReportColumnId =
  | 'date'
  | 'state'
  | MsArea
  | 'summary'
  | 'items'
  | 'new'
  | 'cost'

/** A managed client's Reports list's columns: one rating column per area. */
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
    { id: 'summary', label: 'Summary', sort: 'summary' },
    {
      id: 'items',
      label: 'Findings',
      sort: 'items',
      width: 96,
      align: 'right',
    },
    { id: 'new', label: 'New', sort: 'new', width: 64, align: 'right' },
    { id: 'cost', label: 'Cost', sort: 'cost', width: 88, align: 'right' },
  ])
}
