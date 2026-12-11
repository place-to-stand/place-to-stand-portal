import { formatRelativeTime } from '@placetostand/ui/dates'
import { TableCell } from '@placetostand/ui/table'

import { FindingTaskChip } from '@/components/managed-services/finding-task-chip'
import {
  MsFindingStatusBadge,
  MsOccurrenceBadge,
  MsSeverityBadge,
} from '@/components/managed-services/ms-badges'
import { MsFindingTitle } from '@/components/managed-services/ms-parts'
import { EmptyValue } from '@/components/table/empty-value'
import type { ListCells } from '@/components/table/list-columns'
import { msSourceLabel } from '@/lib/managed-services/run-areas'
import type { MsFindingRow } from '@/lib/managed-services/types'

import type { FindingColumnId } from '../_lib/findings-list-columns'

/** One cell per column, keyed by column id. */
export const FINDING_CELLS: ListCells<MsFindingRow, FindingColumnId> = {
  title: f => (
    <TableCell className='truncate font-medium' title={f.key}>
      <MsFindingTitle finding={f} />
    </TableCell>
  ),
  source: f => (
    <TableCell className='text-muted-foreground truncate' label='Source'>
      {msSourceLabel(f.key)}
    </TableCell>
  ),
  severity: f => (
    <TableCell>
      <MsSeverityBadge severity={f.severity} />
    </TableCell>
  ),
  result: f => (
    <TableCell>
      <MsOccurrenceBadge kind={f.latestKind} />
    </TableCell>
  ),
  status: f => (
    <TableCell>
      <MsFindingStatusBadge status={f.status} />
    </TableCell>
  ),
  task: f => (
    <TableCell label='Task'>
      {f.liveTask ? <FindingTaskChip finding={f} /> : <EmptyValue />}
    </TableCell>
  ),
  seen: f => (
    <TableCell className='text-right tabular-nums md:pr-4' label='Runs'>
      {f.timesSeen}
    </TableCell>
  ),
  last: f => (
    <TableCell className='text-muted-foreground' label='Last seen'>
      {f.lastSeenAt ? formatRelativeTime(f.lastSeenAt) : <EmptyValue />}
    </TableCell>
  ),
}
