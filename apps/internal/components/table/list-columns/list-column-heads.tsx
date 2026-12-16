'use client'

import type { CSSProperties, ReactNode } from 'react'

import { TableHead } from '@placetostand/ui/table'

import {
  SortableTableHead,
  type SortValue,
} from '@/components/table-toolbar/sortable-table-head'
import { cn } from '@/lib/utils'

import { ColumnResizeHandle, MIN_WIDTH_VAR } from './column-resize-handle'
import { trackScroll } from './track-frozen'
import type { ListColumnsState } from './use-list-columns'

type SortProps = {
  sort: string | undefined
  defaultSort: SortValue
  onSortChange: (next: SortValue | undefined) => void
}

/**
 * The header cells for a list's shown columns, in the person's order. A
 * column with a `sort` field sorts on click; every column has a grab
 * edge on its right to drag its width (arrow keys when focused, double-click
 * for the default). The select-all and Actions heads stay the table's own.
 */
export function ListColumnHeads<Id extends string>({
  columns,
  headContent,
  headHelp,
  ...sortProps
}: {
  columns: ListColumnsState<Id>
  /** A header drawn as more than its label (a help button beside it). */
  headContent?: Partial<Record<Id, ReactNode>>
  /** A sortable header's ? beside its sort button (`SortableTableHead` help). */
  headHelp?: Partial<Record<Id, { label: string; content: ReactNode }>>
} & Partial<SortProps>) {
  const { stretch } = columns
  const heads = columns.visible.map(column => {
    // Until anything is resized, the list's `stretch` column takes the spare room
    // (no width of its own; its default is still the table's floor).
    const stretches = stretch === column.id
    const style: CSSProperties | undefined = stretches
      ? undefined
      : { width: column.currentWidth }
    const handle = (
      <ColumnResizeHandle
        column={column}
        stretchesWith={stretch === null ? null : stretches ? 'self' : 'other'}
        onCommit={(width, frozen) => {
          // A key at the limit, or a reset of a default width, changes
          // nothing, so it saves nothing.
          // While a column stretches, any width freezes it, so it saves.
          if (
            width === null
              ? !column.resized
              : stretch === null && width === column.currentWidth
          )
            return
          const widths: Partial<Record<Id, number | null>> = {}
          if (frozen !== undefined && stretch !== null) widths[stretch] = frozen
          widths[column.id] = width
          columns.setWidths(widths)
        }}
      />
    )
    const className = cn('relative', column.headClassName)
    if (column.sort && sortProps.onSortChange && sortProps.defaultSort) {
      return (
        <SortableTableHead
          key={column.id}
          field={column.sort}
          sort={sortProps.sort}
          defaultSort={sortProps.defaultSort}
          onSortChange={sortProps.onSortChange}
          align={column.align}
          className={className}
          style={style}
          after={handle}
          help={headHelp?.[column.id]}
          truncate
        >
          {headContent?.[column.id] ?? column.label}
        </SortableTableHead>
      )
    }
    return (
      <TableHead
        key={column.id}
        style={style}
        className={cn(
          className,
          column.align === 'center' && 'text-center',
          column.align === 'right' && 'text-right'
        )}
      >
        {/* A plain label ends in "…" when narrow; drawn content (a label
            with a ? beside it) lays itself out: its label truncates and the
            ? keeps its size. */}
        {headContent?.[column.id] ? (
          <div className='flex min-w-0'>{headContent[column.id]}</div>
        ) : (
          <span data-column-label className='block truncate'>
            {column.label}
          </span>
        )}
        {handle}
      </TableHead>
    )
  })
  return (
    <>
      {heads}
      {/* Every column keeps its width; the spare room collects here, after
          the last one, so dragging an edge moves only that edge. Before
          anything is resized it is 0 wide and the `stretch` column grows
          instead; the first drag freezes it where it is. Phones
          stack rows, so it isn't drawn there. */}
      <TableHead
        ref={trackScroll}
        aria-hidden
        data-spare-column
        data-empty={stretch === null ? undefined : ''}
        style={stretch === null ? undefined : { width: 0 }}
        className='p-0 max-md:hidden'
      />
    </>
  )
}

/**
 * Spreads onto a list's `<Table>`: the floor its columns need from `md` up,
 * so wide layouts scroll sideways instead of squeezing the name. `extra`
 * counts columns outside the model (select box 32, Actions).
 */
export function listTableProps(
  columns: Pick<ListColumnsState, 'minWidth'>,
  extra = 0
): { style: CSSProperties; className: string; 'data-list-table': '' } {
  return {
    // Freezes the select box and first column when the list scrolls
    // sideways (styles/list-table.css).
    'data-list-table': '',
    style: { [MIN_WIDTH_VAR]: `${columns.minWidth(extra)}px` } as CSSProperties,
    // A column dragged narrower than its content ends its text in "…"
    // instead of painting over the next column; the margin keeps focus
    // rings whole. Text inside a cell's own row of icon and text truncates
    // through `truncate` on that span. A badge never shrinks while text
    // beside it can (flex would squeeze both): the text goes first, and only
    // a cell narrower than the badge itself cuts it to "…" (its max-w-full).
    className: cn(
      'md:min-w-(--list-min-width)',
      'md:[&_td,&_th]:overflow-clip md:[&_td,&_th]:[overflow-clip-margin:4px]',
      'md:[&_td]:text-ellipsis md:[&_td]:whitespace-nowrap md:[&_td>*]:max-w-full'
    ),
  }
}
