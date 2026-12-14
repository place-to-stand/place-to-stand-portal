'use client'

import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
  ReactNode,
} from 'react'

import { TableHead } from '@placetostand/ui/table'

import {
  SortableTableHead,
  type SortValue,
} from '@/components/table-toolbar/sortable-table-head'
import {
  clampColumnWidth,
  MAX_COLUMN_WIDTH,
  type ResolvedListColumn,
} from '@/lib/list-columns/columns'
import { cn } from '@/lib/utils'

import type { ListColumnsState } from './use-list-columns'

/** The CSS variable the table's `md:min-w` reads (`listTableProps`). */
const MIN_WIDTH_VAR = '--list-min-width'
/** One arrow-key press on a resize handle. */
const KEY_STEP = 16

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
  const heads = columns.visible.map(column => {
    const style: CSSProperties = { width: column.currentWidth }
    const handle = (
      <ColumnResizeHandle
        column={column}
        onCommit={width => {
          // A key at the limit, or a reset of a default width, changes
          // nothing, so it saves nothing.
          if (width === null ? !column.resized : width === column.currentWidth)
            return
          columns.setWidth(column.id, width)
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
          <span className='block truncate'>{column.label}</span>
        )}
        {handle}
      </TableHead>
    )
  })
  return (
    <>
      {heads}
      {/* Every column keeps its width; the spare room collects here, after
          the last one, so dragging an edge moves only that edge. Phones
          stack rows, so it isn't drawn there. */}
      <TableHead aria-hidden className='p-0 max-md:hidden' />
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
): { style: CSSProperties; className: string } {
  return {
    style: { [MIN_WIDTH_VAR]: `${columns.minWidth(extra)}px` } as CSSProperties,
    // A column dragged narrower than its content ends its text in "…"
    // instead of painting over the next column; the margin keeps focus
    // rings whole. Text inside a cell's own row of icon and text truncates
    // through `truncate` on that span; badges may shrink and end in "…".
    className: cn(
      'md:min-w-(--list-min-width)',
      'md:[&_td,&_th]:overflow-clip md:[&_td,&_th]:[overflow-clip-margin:4px]',
      'md:[&_td]:text-ellipsis md:[&_td]:whitespace-nowrap md:[&_td>*]:max-w-full',
      'md:[&_td_[data-slot=badge]]:shrink'
    ),
  }
}

/**
 * The grab edge. While dragging it writes the header cell's width (and the
 * table's floor) straight to the DOM, so rows don't re-render on every move;
 * the width is saved once, on release.
 */
function ColumnResizeHandle({
  column,
  onCommit,
}: {
  column: ResolvedListColumn
  onCommit: (width: number | null) => void
}) {
  const start = column.currentWidth

  const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const handle = event.currentTarget
    const head = handle.closest('th')
    const table = handle.closest('table')
    if (!head || !table) return
    const startX = event.clientX
    const startFloor = Number.parseFloat(
      table.style.getPropertyValue(MIN_WIDTH_VAR) || '0'
    )
    let width = start
    handle.setPointerCapture(event.pointerId)
    document.body.style.cursor = 'col-resize'

    const move = (moveEvent: globalThis.PointerEvent) => {
      width = clampColumnWidth(column, start + moveEvent.clientX - startX)
      head.style.width = `${width}px`
      if (startFloor) {
        table.style.setProperty(
          MIN_WIDTH_VAR,
          `${startFloor + width - start}px`
        )
      }
    }
    let ended = false
    const end = () => {
      if (ended) return
      ended = true
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', end)
      handle.removeEventListener('pointercancel', end)
      document.body.style.cursor = ''
      if (width !== start) onCommit(width)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
    // Capture lost without a pointerup (the head unmounted mid-drag): end
    // the drag so the resize cursor doesn't stay on the page.
    handle.addEventListener('lostpointercapture', end, { once: true })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    const step =
      event.key === 'ArrowRight'
        ? KEY_STEP
        : event.key === 'ArrowLeft'
          ? -KEY_STEP
          : 0
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      onCommit(
        event.key === 'Home'
          ? clampColumnWidth(column, 0)
          : clampColumnWidth(column, MAX_COLUMN_WIDTH)
      )
      return
    }
    if (!step) return
    event.preventDefault()
    onCommit(clampColumnWidth(column, start + step))
  }

  return (
    // A focusable separator is the ARIA window-splitter widget, so it takes
    // keys and focus; jsx-a11y lists every separator as non-interactive.
    // oxlint-disable-next-line jsx-a11y-js/no-noninteractive-element-interactions -- focusable separator is a widget (WAI-ARIA window splitter)
    <span
      role='separator'
      aria-orientation='vertical'
      aria-label={`Resize ${column.label}`}
      aria-valuenow={start}
      aria-valuemin={clampColumnWidth(column, 0)}
      aria-valuemax={MAX_COLUMN_WIDTH}
      aria-valuetext={`${start} pixels wide`}
      // oxlint-disable-next-line jsx-a11y-js/no-noninteractive-tabindex -- the window splitter takes focus
      tabIndex={0}
      title='Drag to resize. Double-click for the default width.'
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onClick={event => event.stopPropagation()}
      onDoubleClick={() => onCommit(null)}
      className={cn(
        'absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none outline-none',
        // A thin line marks the edge while the header is hovered; the
        // grabbed or focused edge shows in the primary colour.
        'after:bg-border after:absolute after:inset-y-1.5 after:right-0 after:w-px after:opacity-0 after:transition-opacity',
        'hover:after:bg-primary focus-visible:after:bg-primary active:after:bg-primary focus-visible:after:opacity-100 [thead:hover_&]:after:opacity-100'
      )}
    />
  )
}
