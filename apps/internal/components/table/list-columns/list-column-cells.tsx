'use client'

import { Fragment, type ReactNode } from 'react'

import { TableCell } from '@placetostand/ui/table'

import type { ListColumnsState } from './use-list-columns'

/**
 * Each column's cell for one row, as a `<TableCell>`. Keyed by column id so
 * the table draws them in the person's order and skips hidden ones.
 */
export type ListCells<Row, Id extends string> = Record<
  Id,
  (row: Row) => ReactNode
>

export function ListColumnCells<Row, Id extends string>({
  columns,
  cells,
  row,
}: {
  columns: ListColumnsState<Id>
  cells: ListCells<Row, Id>
  row: Row
}) {
  return (
    <>
      {columns.visible.map(column => (
        <Fragment key={column.id}>{cells[column.id](row)}</Fragment>
      ))}
      {/* The spare room (ListColumnHeads); phones stack rows, so none. */}
      <TableCell aria-hidden className='p-0 max-md:hidden' />
    </>
  )
}
