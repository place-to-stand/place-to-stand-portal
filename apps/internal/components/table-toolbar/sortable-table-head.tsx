'use client'

import type { CSSProperties, ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'

import { TableHead } from '@placetostand/ui/table'
import { HelpTip } from '@/components/ui/help-tip'
import { cn } from '@/lib/utils'

export type SortValue = `${string}:${'asc' | 'desc'}`

type SortableTableHeadProps = {
  /** Allowlisted sort field this column controls. */
  field: string
  /** Current validated `?sort=` value (undefined = view default). */
  sort: string | undefined
  /** The view's default sort, e.g. 'name:asc'. Its column shows the arrow on load. */
  defaultSort: SortValue
  /** Receives the next `?sort=` value; undefined = back to default (URL param cleared). */
  onSortChange: (next: SortValue | undefined) => void
  children: ReactNode
  className?: string
  /** Header alignment, to match the column's cells. */
  align?: 'left' | 'center' | 'right'
  /**
   * A short explanation behind a ? beside the label (HelpTip), kept outside
   * the sort button so clicking it doesn't sort.
   */
  help?: { label: string; content: ReactNode }
  style?: CSSProperties
  /** Drawn after the sort button inside the cell (a column resize handle). */
  after?: ReactNode
  /** A resizable column: a narrow width shortens the label, never the arrow. */
  truncate?: boolean
}

function parseSort(value: string | undefined, fallback: SortValue) {
  const raw = value ?? fallback
  const [field, direction] = raw.split(':')
  return {
    field,
    direction: direction === 'desc' ? ('desc' as const) : ('asc' as const),
  }
}

/**
 * Column-header sort control. Only allowlisted columns render this; a plain
 * `TableHead` marks a column that cannot sort. A click cycles asc, desc, then
 * back to the default, and the default-sorted column always shows its arrow.
 */
export function SortableTableHead({
  field,
  sort,
  defaultSort,
  onSortChange,
  children,
  className,
  align = 'left',
  help,
  style,
  after,
  truncate = false,
}: SortableTableHeadProps) {
  const current = parseSort(sort, defaultSort)
  const isActive = current.field === field
  const defaultParsed = parseSort(undefined, defaultSort)

  const handleClick = () => {
    let next: SortValue | undefined = !isActive
      ? `${field}:asc`
      : current.direction === 'asc'
        ? `${field}:desc`
        : undefined

    // The click must always change the effective order:
    // - desc → clear would land right back on desc when this field IS the
    //   default-desc column (single-sort tables like submissions/hour
    //   blocks would be stuck) — flip to asc instead.
    // - an explicit value identical to the view default normalizes to a
    //   clean URL (param cleared).
    if (
      next === undefined &&
      defaultParsed.field === field &&
      defaultParsed.direction === 'desc'
    ) {
      next = `${field}:asc`
    } else if (next === defaultSort) {
      next = undefined
    }

    onSortChange(next)
  }

  // When the param is unset, the default column reads as sorted, for
  // assistive tech too.
  const showAsSorted =
    isActive && (sort !== undefined || defaultParsed.field === field)

  const button = (
    <button
      type='button'
      onClick={handleClick}
      className={cn(
        'hover:text-foreground flex h-full cursor-pointer',
        'w-full',
        'items-center gap-1 px-2 py-2 font-medium',
        // Room for the ? (and, centred, the same on the left), so a narrow
        // column shortens the label instead of sliding the arrow under it.
        help && (align === 'center' ? 'px-7' : 'pr-7'),
        align === 'center'
          ? 'justify-center text-center'
          : align === 'right'
            ? 'flex-row-reverse text-right'
            : 'text-left'
      )}
    >
      {/* Centered heads get a mirror-width spacer so the label sits at
          true center — the sort icon on the right otherwise pushes it
          ~9px off-axis relative to the centered cell content below.
          Right-aligned heads reverse the row, so the label ends at the
          edge the cells end at and the icon sits on its left. */}
      {align === 'center' ? (
        <span aria-hidden className='size-3.5 shrink-0' />
      ) : null}
      {/* In a resizable column a narrow width shortens the label, never
          the arrow, so the arrow stays clear of the column edge. */}
      <span
        data-column-label={truncate ? '' : undefined}
        className={cn(truncate && 'min-w-0 truncate')}
      >
        {children}
      </span>
      {showAsSorted ? (
        current.direction === 'asc' ? (
          <ArrowUp className='size-3.5 shrink-0' />
        ) : (
          <ArrowDown className='size-3.5 shrink-0' />
        )
      ) : (
        <ChevronsUpDown className='text-muted-foreground/50 size-3.5 shrink-0 opacity-0 transition-opacity group-hover/head:opacity-100' />
      )}
    </button>
  )

  // The cell carries `group/head` because that named group is what reveals
  // the neutral chevron below — it has to sit on an ancestor of the icon.
  return (
    <TableHead
      aria-sort={
        showAsSorted
          ? current.direction === 'asc'
            ? 'ascending'
            : 'descending'
          : undefined
      }
      className={cn('group/head p-0', className)}
      style={style}
    >
      {help ? (
        // The ? sits outside the button, over its right padding, so the
        // label keeps the column's alignment and clicking the ? doesn't sort.
        <div className='relative h-full'>
          {button}
          {/* Clear of a column's resize edge (its right 8px). */}
          <span className='absolute top-1/2 right-2.5 z-20 flex -translate-y-1/2'>
            <HelpTip label={help.label}>{help.content}</HelpTip>
          </span>
        </div>
      ) : (
        button
      )}
      {after}
    </TableHead>
  )
}
