'use client'

import {
  ListColumnCells,
  ListColumnHeads,
  ListColumnsMenu,
  listTableProps,
  useListColumns,
  type ListCells,
} from '@/components/table/list-columns'
import {
  reportListColumns,
  type ReportColumnId,
} from '../_lib/reports-list-columns'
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

import {
  MsRatingBadge,
  MsReportStateBadge,
} from '@/components/managed-services/ms-badges'
import { EmptyValue } from '@/components/table/empty-value'
import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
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

import { progressCells, reportInProgress } from './report-progress-cells'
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
  const columns = useListColumns('managed-reports', reportListColumns())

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

  const inProgressCells = progressCells(
    CELLS,
    columns.visible.map(column => column.id)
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
        columns={
          <ListColumnsMenu
            view='managed-reports'
            columns={reportListColumns()}
          />
        }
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
          {...listTableProps(columns)}
        >
          <TableHeader>
            <TableRow className='bg-muted/40'>
              <ListColumnHeads
                columns={columns}
                sort={sortParam}
                defaultSort='date:desc'
                onSortChange={next => update({ sort: next })}
                headHelp={{ gaps: GAPS_HELP }}
                headContent={{
                  state: (
                    <span className='flex min-w-0 items-center gap-1.5'>
                      <span data-column-label className='min-w-0 truncate'>
                        State
                      </span>
                      <span className='flex shrink-0'>
                        <ReportStateHelp />
                      </span>
                    </span>
                  ),
                }}
              />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(r => (
              <TableRow
                key={r.id}
                {...getClickableRowProps(() => open('run', r.id))}
                className={CLICKABLE_ROW_CLASS}
              >
                <ListColumnCells
                  columns={columns}
                  cells={reportInProgress(r) ? inProgressCells : CELLS}
                  row={r}
                />
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.span} className='p-4'>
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

function AreaCell({ report, area }: { report: MsRunRow; area: MsArea }) {
  const rating = areaRating(report, area)
  return (
    <TableCell label={MS_AREA_LABELS[area]}>
      {rating ? <MsRatingBadge rating={rating} /> : <EmptyValue />}
    </TableCell>
  )
}

/** One cell per column, keyed by column id (`reportListColumns`). */
const CELLS: ListCells<MsRunRow, ReportColumnId> = {
  date: r => (
    <TableCell className='font-medium'>
      {formatCalendarDate(r.startedAt, MS_TIMESTAMP_STYLE)}
    </TableCell>
  ),
  state: r => (
    <TableCell label='State'>
      {r.state ? <MsReportStateBadge state={r.state} /> : null}
    </TableCell>
  ),
  code: r => <AreaCell report={r} area='code' />,
  intrusion: r => <AreaCell report={r} area='intrusion' />,
  health: r => <AreaCell report={r} area='health' />,
  review: r => (
    <TableCell className='text-right tabular-nums' label='To review'>
      {r.toReview === null ? <EmptyValue /> : r.toReview}
    </TableCell>
  ),
  new: r => (
    <TableCell className='text-right tabular-nums' label='New'>
      {r.newItems}
    </TableCell>
  ),
  resolved: r => (
    <TableCell className='text-right tabular-nums' label='Resolved'>
      {r.resolvedItems}
    </TableCell>
  ),
  gaps: r => (
    <TableCell className='md:text-center' label='Gaps'>
      <ReportGaps gaps={r.gaps} />
    </TableCell>
  ),
  cost: r => (
    <TableCell className='text-right tabular-nums' label='Cost'>
      {r.costUsd === null ? <EmptyValue /> : formatCurrency(r.costUsd)}
    </TableCell>
  ),
}
