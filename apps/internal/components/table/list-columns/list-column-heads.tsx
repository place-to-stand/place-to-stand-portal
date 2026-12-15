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

import { labelFloor } from './label-floor'
import type { ListColumnsState } from './use-list-columns'

/** The CSS variable the table's `md:min-w` reads (`listTableProps`). */
const MIN_WIDTH_VAR = '--list-min-width'
/** One arrow-key press on a resize handle. */
const KEY_STEP = 16
/** Pointer travel before a press on an edge counts as a drag. */
const DRAG_THRESHOLD = 4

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
        style={stretch === null ? undefined : { width: 0 }}
        className='p-0 max-md:hidden'
      />
    </>
  )
}

/**
 * Marks the table `data-scrolled` while its container is scrolled
 * sideways, so the frozen columns show their edge (styles/list-table.css).
 * A ref callback on a head: it runs when the table mounts and cleans up
 * when it goes.
 */
function trackScroll(head: HTMLTableCellElement | null) {
  const table = head?.closest('table')
  const box = table?.closest<HTMLElement>('[data-slot=table-container]')
  if (!table || !box) return
  const update = () => {
    table.toggleAttribute('data-scrolled', box.scrollLeft > 0)
  }
  update()
  box.addEventListener('scroll', update, { passive: true })
  return () => box.removeEventListener('scroll', update)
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
 * the width is saved once, on release. A column never goes narrower than
 * its header label. While the first column still stretches, the first
 * drag or key freezes it at the width it has on screen, so the edge being
 * moved is the only thing that moves.
 */
function ColumnResizeHandle({
  column,
  stretchesWith,
  onCommit,
}: {
  column: ResolvedListColumn
  /** Whether the first column still stretches, and if this is that column. */
  stretchesWith: 'self' | 'other' | null
  /** `frozen`: the stretching column's on-screen width, to save with it. */
  onCommit: (width: number | null, frozen?: number) => void
}) {
  /** Where this edge starts and what a drag needs, read from the page. */
  const measure = (handle: HTMLElement) => {
    const head = handle.closest('th')
    const table = handle.closest('table')
    if (!head || !table) return null
    const stretchHead =
      stretchesWith === 'self'
        ? head
        : stretchesWith === 'other'
          ? (table
              .querySelector('thead [data-stretch-default]')
              ?.closest('th') ?? null)
          : null
    // Frozen at what it shows (rounded down, so the row never overflows by
    // a pixel), within the widest a column may be.
    const frozen = stretchHead
      ? Math.min(
          MAX_COLUMN_WIDTH,
          Math.floor(stretchHead.getBoundingClientRect().width)
        )
      : undefined
    const start =
      stretchesWith === 'self' && frozen !== undefined
        ? frozen
        : column.currentWidth
    // Never narrower than the header's label and arrow; a column already
    // narrower (saved before) may stay so, but not shrink further.
    const min = Math.min(
      start,
      Math.max(clampColumnWidth(column, 0), labelFloor(head))
    )
    const clamp = (width: number) =>
      clampColumnWidth(column, Math.max(min, width))
    return { head, table, stretchHead, frozen, start, min, clamp }
  }

  const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const handle = event.currentTarget
    const m = measure(handle)
    if (!m) return
    const { head, table, stretchHead, frozen, start, clamp } = m
    const startX = event.clientX
    const startFloor = Number.parseFloat(
      table.style.getPropertyValue(MIN_WIDTH_VAR) || '0'
    )
    // The floor counts the stretching column at its default; frozen, it
    // counts what it has on screen.
    const stretchDefault = Number(
      table
        .querySelector<HTMLElement>('thead [data-stretch-default]')
        ?.getAttribute('data-stretch-default') ?? 0
    )
    const floorBase =
      startFloor + (frozen !== undefined ? frozen - stretchDefault : 0)
    if (stretchHead && frozen !== undefined) {
      stretchHead.style.width = `${frozen}px`
      const spare = table.querySelector<HTMLElement>(
        'thead th[data-spare-column]'
      )
      if (spare) spare.style.width = ''
    }
    let width = start
    handle.setPointerCapture(event.pointerId)
    document.body.style.cursor = 'col-resize'

    // A wobble of a few px while clicking isn't a drag, so it can't freeze
    // the stretching column by accident.
    let dragging = false
    const move = (moveEvent: globalThis.PointerEvent) => {
      const dx = moveEvent.clientX - startX
      if (!dragging && Math.abs(dx) < DRAG_THRESHOLD) return
      dragging = true
      width = clamp(start + dx)
      head.style.width = `${width}px`
      if (startFloor) {
        table.style.setProperty(MIN_WIDTH_VAR, `${floorBase + width - start}px`)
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
      if (dragging && width !== start) {
        onCommit(width, stretchesWith === 'other' ? frozen : undefined)
      } else if (stretchHead) {
        // A click without a move: back to stretching.
        stretchHead.style.width = ''
        const spare = table.querySelector<HTMLElement>(
          'thead th[data-spare-column]'
        )
        if (spare) spare.style.width = '0px'
        if (startFloor)
          table.style.setProperty(MIN_WIDTH_VAR, `${startFloor}px`)
      }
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
    const edge = event.key === 'Home' || event.key === 'End'
    if (!step && !edge) return
    event.preventDefault()
    const m = measure(event.currentTarget)
    if (!m) return
    const width = edge
      ? m.clamp(event.key === 'Home' ? 0 : MAX_COLUMN_WIDTH)
      : m.clamp(m.start + step)
    if (width === m.start && stretchesWith !== null) return
    onCommit(width, stretchesWith === 'other' ? m.frozen : undefined)
  }

  const start = column.currentWidth
  return (
    // A focusable separator is the ARIA window-splitter widget, so it takes
    // keys and focus; jsx-a11y lists every separator as non-interactive.
    // oxlint-disable-next-line jsx-a11y-js/no-noninteractive-element-interactions -- focusable separator is a widget (WAI-ARIA window splitter)
    <span
      role='separator'
      aria-orientation='vertical'
      aria-label={`Resize ${column.label}`}
      aria-valuenow={stretchesWith === 'self' ? undefined : start}
      aria-valuemin={clampColumnWidth(column, 0)}
      aria-valuemax={MAX_COLUMN_WIDTH}
      aria-valuetext={
        stretchesWith === 'self'
          ? 'Fills the spare room'
          : `${start} pixels wide`
      }
      // oxlint-disable-next-line jsx-a11y-js/no-noninteractive-tabindex -- the window splitter takes focus
      tabIndex={0}
      data-stretch-default={
        stretchesWith === 'self' ? column.currentWidth : undefined
      }
      title='Drag to resize. Double-click for the default width.'
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onClick={event => event.stopPropagation()}
      onDoubleClick={() => onCommit(null)}
      className={cn(
        'absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none outline-none',
        // A faint line always marks the edge, so people see columns can be
        // resized; the hovered, grabbed or focused edge shows in the
        // primary colour.
        'after:bg-border after:absolute after:inset-y-2 after:right-0 after:w-px',
        'hover:after:bg-primary focus-visible:after:bg-primary active:after:bg-primary'
      )}
    />
  )
}
