'use client'

import { TableRow } from '@placetostand/ui/table'

import { SelectRowCell } from '@/components/table/bulk-select'
import {
  ListColumnCells,
  type ListColumnsState,
} from '@/components/table/list-columns'
import { msFindingRef } from '@/lib/managed-services/constants'
import type { MsFindingRow } from '@/lib/managed-services/types'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'

import type { FindingColumnId } from '../_lib/findings-list-columns'
import { FINDING_CELLS } from './finding-cells'

/** One row of the Findings list; clicking it opens the finding's sheet. */
export function FindingsTableRow({
  finding: f,
  columns,
  selected,
  onOpen,
}: {
  finding: MsFindingRow
  columns: ListColumnsState<FindingColumnId>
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
      <ListColumnCells columns={columns} cells={FINDING_CELLS} row={f} />
    </TableRow>
  )
}
