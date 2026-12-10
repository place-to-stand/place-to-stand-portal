'use client'

import { formatRelativeTime } from '@placetostand/ui/dates'
import { TableCell, TableRow } from '@placetostand/ui/table'

import { FindingTaskChip } from '@/components/managed-services/finding-task-chip'
import {
  MsFindingStatusBadge,
  MsOccurrenceBadge,
  MsSeverityBadge,
} from '@/components/managed-services/ms-badges'
import { MsFindingTitle } from '@/components/managed-services/ms-parts'
import { SelectRowCell } from '@/components/table/bulk-select'
import { EmptyValue } from '@/components/table/empty-value'
import { msFindingRef } from '@/lib/managed-services/constants'
import { msSourceLabel } from '@/lib/managed-services/run-areas'
import type { MsFindingRow } from '@/lib/managed-services/types'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'

/** One row of the Findings list; clicking it opens the finding's sheet. */
export function FindingsTableRow({
  finding: f,
  selected,
  onOpen,
}: {
  finding: MsFindingRow
  selected: boolean
  onOpen: () => void
}) {
  return (
    <TableRow
      {...getClickableRowProps(onOpen)}
      className={CLICKABLE_ROW_CLASS}
      data-selected={selected || undefined}
    >
      <SelectRowCell id={f.id} label={`${msFindingRef(f.number)} ${f.title}`} />
      <TableCell className='truncate font-medium' title={f.key}>
        <MsFindingTitle finding={f} />
      </TableCell>
      <TableCell className='text-muted-foreground truncate' label='Source'>
        {msSourceLabel(f.key)}
      </TableCell>
      <TableCell>
        <MsSeverityBadge severity={f.severity} />
      </TableCell>
      <TableCell>
        <MsOccurrenceBadge kind={f.latestKind} />
      </TableCell>
      <TableCell>
        <MsFindingStatusBadge status={f.status} />
      </TableCell>
      <TableCell label='Task'>
        {f.liveTask ? <FindingTaskChip finding={f} /> : <EmptyValue />}
      </TableCell>
      <TableCell className='text-right tabular-nums' label='Runs'>
        {f.timesSeen}
      </TableCell>
      <TableCell className='text-muted-foreground md:pl-4' label='Last seen'>
        {f.lastSeenAt ? formatRelativeTime(f.lastSeenAt) : <EmptyValue />}
      </TableCell>
    </TableRow>
  )
}
