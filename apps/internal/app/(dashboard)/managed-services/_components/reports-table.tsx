'use client'

import { Fragment, useMemo } from 'react'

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
import { EmptyValue } from '@/components/table/empty-value'
import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { SortableTableHead } from '@/components/table-toolbar/sortable-table-head'
import { useListParams } from '@/hooks/use-list-params'
import {
  MS_AREA_LABELS,
  MS_AREA_VALUES,
  type MsArea,
} from '@/lib/managed-services/areas'
import {
  MS_RATING_VALUES,
  MS_TIMESTAMP_STYLE,
} from '@/lib/managed-services/constants'
import type { MsRunRow } from '@/lib/managed-services/types'
import { parseSortParam } from '@/lib/pagination/sort'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { sortRows } from '@/lib/table/sort-rows'
import { RunProgressLine } from '@/components/managed-services/run-progress'

const SORT_FIELDS = [
  'date',
  'summary',
  ...MS_AREA_VALUES,
  'items',
  'new',
  'cost',
] as const
const areaRating = (report: MsRunRow, area: MsArea) =>
  report.areas.find(a => a.area === area)?.rating ?? null

const DEFAULT_SORT = { field: 'date', direction: 'desc' } as const

const isSortValue = (v: string) => {
  const [field, direction] = v.split(':')
  return (
    (SORT_FIELDS as readonly string[]).includes(field) &&
    (direction === 'asc' || direction === 'desc')
  )
}

/**
 * One client's reports (full-report runs), with each area's rating rather
 * than an overall one; a row opens the report in the run sheet.
 */
export function ReportsTable({
  reports,
  basePath,
}: {
  reports: MsRunRow[]
  basePath: string
}) {
  const { open } = useSheetParams()
  const { update, getParam, hasActiveFilters, reset } = useListParams({
    basePath,
    resetKeys: [],
    filters: { q: {} },
  })

  const q = getParam('q')?.trim().toLowerCase() || undefined
  const rawSort = getParam('sort')
  const sortParam = rawSort && isSortValue(rawSort) ? rawSort : undefined
  const sort = parseSortParam(sortParam, SORT_FIELDS, DEFAULT_SORT)

  const rows = useMemo(() => {
    const filtered = reports.filter(
      r => !q || (r.reason ?? '').toLowerCase().includes(q)
    )
    return sortRows(
      filtered,
      r => {
        switch (sort.field) {
          case 'date':
            return Date.parse(r.startedAt)
          case 'summary':
            return r.reason
          case 'code':
          case 'intrusion':
          case 'health': {
            const rating = areaRating(r, sort.field)
            return rating ? MS_RATING_VALUES.indexOf(rating) : null
          }
          case 'items':
            return r.items
          case 'new':
            return r.newItems
          case 'cost':
            return r.costUsd === null ? null : Number(r.costUsd)
        }
      },
      sort.direction
    )
  }, [q, reports, sort.direction, sort.field])

  const sortHead = (
    field: (typeof SORT_FIELDS)[number],
    label: string,
    className: string,
    align?: 'right'
  ) => (
    <SortableTableHead
      field={field}
      sort={sortParam}
      defaultSort='date:desc'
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
            placeholder='Search reports…'
          />
        }
        activeFilterCount={0}
        showReset={hasActiveFilters}
        onReset={reset}
      />
      <div className='overflow-hidden rounded-lg border'>
        <Table
          density='compact'
          layout='fixed'
          stack
          className='md:min-w-[56rem]'
        >
          <TableHeader>
            <TableRow className='bg-muted/40'>
              {sortHead('date', 'Date', 'w-[16%]')}
              {sortHead('summary', 'Summary', '')}
              {MS_AREA_VALUES.map(area => (
                <Fragment key={area}>
                  {sortHead(area, MS_AREA_LABELS[area], 'w-[11%]')}
                </Fragment>
              ))}
              {sortHead('items', 'Findings', 'w-[9%]', 'right')}
              {sortHead('new', 'New', 'w-[6%]', 'right')}
              {sortHead('cost', 'Cost', 'w-[8%]', 'right')}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(r => (
              <TableRow
                key={r.id}
                {...getClickableRowProps(() => open('run', r.id))}
                className={CLICKABLE_ROW_CLASS}
              >
                <TableCell className='font-medium'>
                  {formatCalendarDate(r.startedAt, MS_TIMESTAMP_STYLE)}
                </TableCell>
                <TableCell
                  className='text-muted-foreground truncate'
                  title={r.reason ?? undefined}
                >
                  {r.status === 'RUNNING' ? (
                    <RunProgressLine
                      startedAt={r.startedAt}
                      expectedMs={r.expectedMs}
                      progress={r.progress}
                    />
                  ) : r.status === 'FAILED' ? (
                    'Didn’t complete'
                  ) : (
                    (r.reason ?? <EmptyValue />)
                  )}
                </TableCell>
                {MS_AREA_VALUES.map(area => {
                  const rating = areaRating(r, area)
                  return (
                    <TableCell key={area} label={MS_AREA_LABELS[area]}>
                      {rating ? (
                        <MsRatingBadge rating={rating} />
                      ) : (
                        <EmptyValue />
                      )}
                    </TableCell>
                  )
                })}
                <TableCell className='text-right tabular-nums' label='Findings'>
                  {r.items}
                </TableCell>
                <TableCell className='text-right tabular-nums' label='New'>
                  {r.newItems}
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
                <TableCell colSpan={5 + MS_AREA_VALUES.length} className='p-4'>
                  <EmptyState
                    message={
                      reports.length === 0
                        ? 'No reports yet.'
                        : 'No reports match the current filters.'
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
