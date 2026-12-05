'use client'

import { useMemo } from 'react'

import { formatCalendarDate } from '@placetostand/ui/dates'
import { EmptyState } from '@placetostand/ui/empty-state'
import { formatCurrency } from '@placetostand/ui/numbers'
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'

import { MsRatingBadge } from '@/components/managed-services/ms-badges'
import { msDuration } from '@/components/managed-services/ms-parts'
import { EmptyValue } from '@/components/table/empty-value'
import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { SortableTableHead } from '@/components/table-toolbar/sortable-table-head'
import { useListParams } from '@/hooks/use-list-params'
import {
  MS_RATING_LABELS,
  MS_RATING_TINTS,
  MS_RATING_VALUES,
  MS_TIMESTAMP_STYLE,
} from '@/lib/managed-services/constants'
import type { MsRating, MsRunRow } from '@/lib/managed-services/types'
import { parseSortParam } from '@/lib/pagination/sort'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { sortRows } from '@/lib/table/sort-rows'
import { RunProgressLine } from '@/components/managed-services/run-progress'
import { MS_AREA_LABELS, MS_AREA_VALUES } from '@/lib/managed-services/areas'
import { msRunKindLabel } from '@/lib/managed-services/run-areas'

/** The filter: full reports, or runs that covered an area. */
const KINDS = ['full_report', ...MS_AREA_VALUES] as const
type KindFilter = (typeof KINDS)[number]
const KIND_LABELS: Record<KindFilter, string> = {
  full_report: 'Full report',
  ...MS_AREA_LABELS,
}
const SORT_FIELDS = [
  'kind',
  'started',
  'rating',
  'items',
  'new',
  'took',
  'cost',
] as const
const DEFAULT_SORT = { field: 'started', direction: 'desc' } as const

const isKind = (v: string): v is KindFilter =>
  (KINDS as readonly string[]).includes(v)
const isRating = (v: string): v is MsRating =>
  (MS_RATING_VALUES as readonly string[]).includes(v)
const isSortValue = (v: string) => {
  const [field, direction] = v.split(':')
  return (
    (SORT_FIELDS as readonly string[]).includes(field) &&
    (direction === 'asc' || direction === 'desc')
  )
}
const seconds = (r: MsRunRow) =>
  r.completedAt ? Date.parse(r.completedAt) - Date.parse(r.startedAt) : null

/** One client's runs; a row opens the run's sheet. */
export function RunsTable({
  runs,
  basePath,
}: {
  runs: MsRunRow[]
  basePath: string
}) {
  const { open } = useSheetParams()
  const { update, getParam, hasActiveFilters, reset } = useListParams({
    basePath,
    resetKeys: [],
    filters: {
      kind: { isValid: isKind },
      rating: { isValid: isRating },
      q: {},
    },
  })

  const rawKind = getParam('kind')
  const kind = rawKind && isKind(rawKind) ? rawKind : undefined
  const rawRating = getParam('rating')
  const rating = rawRating && isRating(rawRating) ? rawRating : undefined
  const q = getParam('q')?.trim().toLowerCase() || undefined
  const rawSort = getParam('sort')
  const sortParam = rawSort && isSortValue(rawSort) ? rawSort : undefined
  const sort = parseSortParam(sortParam, SORT_FIELDS, DEFAULT_SORT)

  const rows = useMemo(() => {
    const filtered = runs.filter(
      r =>
        (!kind ||
          (kind === 'full_report'
            ? r.kind === 'full_report'
            : r.covers.includes(kind))) &&
        (!rating || r.rating === rating) &&
        (!q || (r.reason ?? '').toLowerCase().includes(q))
    )
    return sortRows(
      filtered,
      r => {
        switch (sort.field) {
          case 'kind':
            return msRunKindLabel(r.kind, r.codeScan)
          case 'started':
            return Date.parse(r.startedAt)
          case 'rating':
            return r.rating ? MS_RATING_VALUES.indexOf(r.rating) : null
          case 'items':
            return r.items
          case 'new':
            return r.newItems
          case 'took':
            return seconds(r)
          case 'cost':
            return r.costUsd === null ? null : Number(r.costUsd)
        }
      },
      sort.direction
    )
  }, [kind, q, rating, runs, sort.direction, sort.field])

  const sortHead = (
    field: (typeof SORT_FIELDS)[number],
    label: string,
    className: string,
    align?: 'right'
  ) => (
    <SortableTableHead
      field={field}
      sort={sortParam}
      defaultSort='started:desc'
      onSortChange={next => update({ sort: next })}
      className={className}
      align={align}
    >
      {label}
    </SortableTableHead>
  )

  return (
    <>
      <FilterBar
        search={
          <SearchInput
            value={getParam('q')}
            onCommit={value => update({ q: value })}
            placeholder='Search runs…'
          />
        }
        activeFilterCount={[kind, rating].filter(Boolean).length}
        showReset={hasActiveFilters}
        onReset={reset}
      >
        <FilterSelect
          value={kind}
          onChange={value => update({ kind: value })}
          placeholder='All areas'
          options={KINDS.map(value => ({
            value,
            label: KIND_LABELS[value],
          }))}
        />
        <FilterSelect
          value={rating}
          onChange={value => update({ rating: value })}
          placeholder='All ratings'
          options={MS_RATING_VALUES.map(value => ({
            value,
            label: MS_RATING_LABELS[value],
            badgeClassName: MS_RATING_TINTS[value],
          }))}
        />
      </FilterBar>
      <div className='overflow-hidden rounded-lg border'>
        <Table
          density='compact'
          layout='fixed'
          stack
          className='md:min-w-[52rem]'
        >
          <TableHeader>
            <TableRow className='bg-muted/40'>
              {sortHead('kind', 'Run', '')}
              {sortHead('started', 'Started', 'w-[20%]')}
              {sortHead('rating', 'Rating', 'w-[11%]')}
              {sortHead('items', 'Findings', 'w-[11%]', 'right')}
              {sortHead('new', 'New', 'w-[8%]', 'right')}
              {sortHead('took', 'Took', 'w-[10%]', 'right')}
              {sortHead('cost', 'Cost', 'w-[10%]', 'right')}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(r => (
              <TableRow
                key={r.id}
                {...getClickableRowProps(() => open('run', r.id))}
                className={CLICKABLE_ROW_CLASS}
              >
                <TableCell
                  className='truncate font-medium'
                  title={r.reason ?? undefined}
                >
                  {msRunKindLabel(r.kind, r.codeScan)}
                </TableCell>
                <TableCell className='text-muted-foreground' label='Started'>
                  {formatCalendarDate(r.startedAt, MS_TIMESTAMP_STYLE)}
                </TableCell>
                <TableCell>
                  {r.rating ? (
                    <MsRatingBadge rating={r.rating} />
                  ) : r.status === 'RUNNING' ? (
                    <RunProgressLine
                      startedAt={r.startedAt}
                      expectedMs={r.expectedMs}
                      progress={r.progress}
                    />
                  ) : r.status === 'FAILED' ? (
                    <span className='text-muted-foreground'>Failed</span>
                  ) : (
                    <EmptyValue />
                  )}
                </TableCell>
                <TableCell className='text-right tabular-nums' label='Findings'>
                  {r.items}
                </TableCell>
                <TableCell className='text-right tabular-nums' label='New'>
                  {r.newItems}
                </TableCell>
                <TableCell className='text-right tabular-nums' label='Took'>
                  {msDuration(r.startedAt, r.completedAt) ?? <EmptyValue />}
                </TableCell>
                <TableCell className='text-right tabular-nums' label='Cost'>
                  {r.costUsd === null ? (
                    <EmptyValue />
                  ) : (
                    formatCurrency(r.costUsd)
                  )}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className='p-4'>
                  <EmptyState
                    message={
                      runs.length === 0
                        ? 'No runs yet.'
                        : 'No runs match the current filters.'
                    }
                  />
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </>
  )
}
