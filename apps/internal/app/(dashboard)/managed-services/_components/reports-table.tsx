'use client'

import { Fragment, useMemo, type ReactNode } from 'react'

import { formatCalendarDate } from '@placetostand/ui/dates'
import { EmptyState } from '@placetostand/ui/empty-state'
import { formatCurrency } from '@placetostand/ui/numbers'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'

import {
  MsRatingBadge,
  MsReportStateBadge,
} from '@/components/managed-services/ms-badges'
import { EmptyValue } from '@/components/table/empty-value'
import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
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
import {
  MS_REPORT_STATE_LABELS,
  MS_REPORT_STATE_TINTS,
  MS_REPORT_STATE_VALUES,
  type MsReportState,
} from '@/lib/managed-services/report-state'
import type { MsRunRow } from '@/lib/managed-services/types'
import { parseSortParam } from '@/lib/pagination/sort'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { sortRows } from '@/lib/table/sort-rows'
import { RunProgressLine } from '@/components/managed-services/run-progress'

import { GAPS_HELP, ReportGaps } from './report-gaps'
import { ReportStateHelp } from './report-state-help'

const SORT_FIELDS = [
  'date',
  ...MS_AREA_VALUES,
  'review',
  'new',
  'resolved',
  'gaps',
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

const isReportState = (v: string): v is MsReportState =>
  (MS_REPORT_STATE_VALUES as readonly string[]).includes(v)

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
    filters: { state: { isValid: isReportState }, q: {} },
  })

  // The reports listed (all of them, not just the filtered ones).
  const costs = reports.flatMap(r =>
    r.costUsd === null ? [] : [Number(r.costUsd)]
  )
  const totalCost = costs.reduce((a, b) => a + b, 0)
  const q = getParam('q')?.trim().toLowerCase() || undefined
  const rawState = getParam('state')
  const state = rawState && isReportState(rawState) ? rawState : undefined
  const rawSort = getParam('sort')
  const sortParam = rawSort && isSortValue(rawSort) ? rawSort : undefined
  const sort = parseSortParam(sortParam, SORT_FIELDS, DEFAULT_SORT)

  const rows = useMemo(() => {
    const filtered = reports.filter(
      r =>
        (!state || r.state === state) &&
        (!q || (r.reason ?? '').toLowerCase().includes(q))
    )
    return sortRows(
      filtered,
      r => {
        switch (sort.field) {
          case 'date':
            return Date.parse(r.startedAt)
          case 'code':
          case 'intrusion':
          case 'health': {
            const rating = areaRating(r, sort.field)
            return rating ? MS_RATING_VALUES.indexOf(rating) : null
          }
          case 'review':
            return r.toReview
          case 'new':
            return r.newItems
          case 'resolved':
            return r.resolvedItems
          case 'gaps':
            return r.gaps.length
          case 'cost':
            return r.costUsd === null ? null : Number(r.costUsd)
        }
      },
      sort.direction
    )
  }, [q, reports, sort.direction, sort.field, state])

  const sortHead = (
    field: (typeof SORT_FIELDS)[number],
    label: string,
    className: string,
    align?: 'right' | 'center',
    help?: { label: string; content: ReactNode }
  ) => (
    <SortableTableHead
      field={field}
      sort={sortParam}
      defaultSort='date:desc'
      onSortChange={next => update({ sort: next })}
      className={className}
      align={align}
      help={help}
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
        activeFilterCount={state ? 1 : 0}
        showReset={hasActiveFilters}
        onReset={reset}
        aside={
          costs.length ? (
            <span className='text-muted-foreground text-sm tabular-nums'>
              Total Cost: {formatCurrency(totalCost)} - Avg Cost / Report:{' '}
              {formatCurrency(totalCost / costs.length)}
            </span>
          ) : null
        }
      >
        <FilterSelect
          value={state}
          onChange={value => update({ state: value })}
          placeholder='All states'
          options={MS_REPORT_STATE_VALUES.map(value => ({
            value,
            label: MS_REPORT_STATE_LABELS[value],
            badgeClassName: MS_REPORT_STATE_TINTS[value],
          }))}
        />
      </FilterBar>
      <div className='overflow-hidden rounded-lg border'>
        <Table
          density='compact'
          layout='fixed'
          stack
          className='md:min-w-[56rem]'
        >
          <TableHeader>
            <TableRow className='bg-muted/40'>
              {sortHead('date', 'Date', 'w-[14%]')}
              <TableHead className='w-[10%]'>
                <span className='inline-flex items-center gap-1.5'>
                  State
                  <ReportStateHelp />
                </span>
              </TableHead>
              {MS_AREA_VALUES.map(area => (
                <Fragment key={area}>
                  {sortHead(area, MS_AREA_LABELS[area], 'w-[11%]')}
                </Fragment>
              ))}
              {sortHead('review', 'To review', 'w-[9%]', 'right')}
              {sortHead('new', 'New', 'w-[7%]', 'right')}
              {sortHead('resolved', 'Resolved', 'w-[9%]', 'right')}
              {sortHead('gaps', 'Gaps', 'w-[10%]', 'center', GAPS_HELP)}
              {sortHead('cost', 'Cost', '', 'right')}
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
                <TableCell label='State'>
                  {r.state ? <MsReportStateBadge state={r.state} /> : null}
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
                {r.status === 'RUNNING' || r.status === 'FAILED' ? (
                  <TableCell colSpan={4} className='text-muted-foreground'>
                    {r.status === 'RUNNING' ? (
                      <RunProgressLine
                        startedAt={r.startedAt}
                        expectedMs={r.expectedMs}
                        progress={r.progress}
                      />
                    ) : (
                      'Didn’t complete'
                    )}
                  </TableCell>
                ) : (
                  <>
                    <TableCell
                      className='text-right tabular-nums'
                      label='To review'
                    >
                      {r.toReview === null ? <EmptyValue /> : r.toReview}
                    </TableCell>
                    <TableCell className='text-right tabular-nums' label='New'>
                      {r.newItems}
                    </TableCell>
                    <TableCell
                      className='text-right tabular-nums'
                      label='Resolved'
                    >
                      {r.resolvedItems}
                    </TableCell>
                    <TableCell className='text-center' label='Gaps'>
                      <ReportGaps gaps={r.gaps} />
                    </TableCell>
                  </>
                )}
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
                <TableCell colSpan={7 + MS_AREA_VALUES.length} className='p-4'>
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
