import { TableCell } from '@placetostand/ui/table'

import { RunProgressLine } from '@/components/managed-services/run-progress'
import { EmptyValue } from '@/components/table/empty-value'
import type { ListCells } from '@/components/table/list-columns'
import type { MsRunRow } from '@/lib/managed-services/types'

import {
  REPORT_COUNT_COLUMNS,
  type ReportColumnId,
} from '../_lib/reports-list-columns'

type CountId = (typeof REPORT_COUNT_COLUMNS)[number]
const isCount = (id: string): id is CountId =>
  (REPORT_COUNT_COLUMNS as readonly string[]).includes(id)

/** A report still running, or one that didn't complete, has no counts yet. */
export const reportInProgress = (r: MsRunRow) =>
  r.status === 'RUNNING' || r.status === 'FAILED'

/**
 * The cells for a report with no counts yet: its progress (or "Didn't
 * complete") runs across the first unbroken stretch of count columns in the
 * person's order, and any count column outside that stretch shows a dash.
 */
export function progressCells(
  cells: ListCells<MsRunRow, ReportColumnId>,
  shownIds: readonly ReportColumnId[]
): ListCells<MsRunRow, ReportColumnId> {
  let start = shownIds.findIndex(isCount)
  if (start < 0) return cells
  let end = start
  while (end < shownIds.length && isCount(shownIds[end])) end++
  // The first shown column stays put when the list scrolls sideways, and a
  // spanning cell can't: start the line one column later (the first count
  // shows a dash), unless it is the only count.
  if (start === 0 && end > 1) start = 1
  const [host, ...covered] = shownIds.slice(start, end)
  const next = { ...cells }
  for (const id of REPORT_COUNT_COLUMNS) {
    next[id] = () => (
      <TableCell>
        <EmptyValue />
      </TableCell>
    )
  }
  for (const id of covered) next[id] = () => null
  next[host] = r => (
    <TableCell
      colSpan={end - start > 1 ? end - start : undefined}
      className='text-muted-foreground'
    >
      {r.status === 'RUNNING' ? (
        <RunProgressLine
          startedAt={r.startedAt}
          expectedMs={r.expectedMs}
          progress={r.progress}
        />
      ) : (
        'Didn’t complete'
      )}
    </TableCell>
  )
  return next
}
