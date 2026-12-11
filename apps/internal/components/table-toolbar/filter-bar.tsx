'use client'

import {
  Children,
  startTransition,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { RefreshSpinner } from '@/components/layout/list-refresh'
import { cn } from '@/lib/utils'

import { FilterSheetButton } from './filter-sheet'
import { FilterResetProvider, nextFilterOrder } from './optimistic-filter'
import { ResetFiltersButton } from './reset-filters-button'
import { useFiltersFit } from './use-filters-fit'

type FilterBarProps = {
  /** The bar's SearchInput. */
  search: ReactNode
  /** The filter controls (FilterSelects). */
  children?: ReactNode
  /** Non-default filters, search excluded: the count on the phone button. */
  activeFilterCount?: number
  /** Whether Reset shows: any filter or the search differs from its default. */
  showReset?: boolean
  onReset?: () => void
  /**
   * Read-only summary pinned to the row's right end (a filtered total).
   * Wraps onto its own line below md.
   */
  aside?: ReactNode
  /** The list's Columns button (`ListColumnsMenu`), at the row's right end. */
  columns?: ReactNode
  className?: string
}

/**
 * Toolbar row above a table: search + filters, unlabeled. Sorting lives in
 * the column headers, never here.
 *
 * The filters and Reset sit inline after the search while they fit on one
 * line. When they don't (below md always, and on wider screens whenever the
 * bar is too narrow for them, `useFiltersFit`), the search keeps the row
 * beside a Filters button and the filters open in a sheet
 * (`FilterSheetButton`) instead of wrapping onto a second line. The inline
 * copies sit in `md:contents` wrappers, so the inline layout is one flex row.
 */
export function FilterBar({
  search,
  children,
  activeFilterCount = 0,
  showReset = false,
  onReset,
  aside,
  columns,
  className,
}: FilterBarProps) {
  const filterCount = Children.toArray(children).length
  const hasFilters = filterCount > 0
  const barRef = useRef<HTMLDivElement>(null)
  const inlineRef = useRef<HTMLDivElement>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const { folded, measured } = useFiltersFit(
    barRef,
    inlineRef,
    hasFilters,
    filterCount,
    sheetOpen
  )
  // Reset is optimistic like every pick: the controls show their defaults
  // and Reset hides at once, until the reloaded list lands (or the shallow
  // URL write settles) and the page's own values take over again.
  const [resetAt, setResetAt] = useOptimistic<number | null>(null)
  const resetting = resetAt !== null
  const handleReset = onReset
    ? () =>
        startTransition(() => {
          setResetAt(nextFilterOrder())
          onReset()
        })
    : undefined
  const shownActiveCount = resetting ? 0 : activeFilterCount
  const shownReset = showReset && !resetting

  return (
    <FilterResetProvider resetAt={resetAt}>
      <div
        ref={barRef}
        data-slot='filter-bar'
        className={cn(
          'flex flex-wrap items-center gap-2',
          // Controls keep their own widths, so the measurement is true; and
          // until it has run the row stays on one line instead of showing
          // wrapped for a moment before it folds.
          'md:[&>*]:shrink-0 md:[&>*>*]:shrink-0',
          !measured && 'md:flex-nowrap md:overflow-hidden',
          className
        )}
      >
        <div
          className={cn(
            'flex min-w-0 flex-1 max-md:[&>*]:w-full',
            folded ? 'md:flex-none' : 'md:contents'
          )}
        >
          {search}
        </div>
        {hasFilters ? (
          <FilterSheetButton
            className={folded ? undefined : 'md:hidden'}
            activeCount={shownActiveCount}
            onReset={handleReset}
            onOpenChange={setSheetOpen}
          >
            {children}
          </FilterSheetButton>
        ) : null}
        <div
          ref={inlineRef}
          className={cn(
            hasFilters && 'max-md:hidden',
            folded ? 'hidden' : 'md:contents'
          )}
        >
          {children}
          {handleReset ? (
            <ResetFiltersButton show={shownReset} onReset={handleReset} />
          ) : null}
        </div>
        {aside ? (
          <div className='ml-auto shrink-0 text-sm max-md:w-full'>{aside}</div>
        ) : null}
        {columns ? (
          <div
            data-slot='filter-bar-columns'
            // The left padding is the spinner's room (22px, 12px from the
            // button), kept always so the bar never moves when it shows and
            // it never covers an aside.
            className={cn(
              'relative flex shrink-0 pl-[34px]',
              !aside && 'ml-auto'
            )}
          >
            <RefreshSpinner className='absolute top-0 left-0 w-[22px]' />
            {columns}
          </div>
        ) : (
          // The panel's top right, while the list reloads.
          <RefreshSpinner className={cn(!aside && 'ml-auto')} />
        )}
      </div>
    </FilterResetProvider>
  )
}
