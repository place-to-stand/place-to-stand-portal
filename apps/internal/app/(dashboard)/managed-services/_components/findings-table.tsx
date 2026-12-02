'use client'

import { useMemo } from 'react'

import { formatRelativeTime } from '@placetostand/ui/dates'
import { EmptyState } from '@placetostand/ui/empty-state'
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'

import {
  MsFindingStatusBadge,
  MsOccurrenceBadge,
  MsSeverityBadge,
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
  msFindingArea,
  type MsArea,
} from '@/lib/managed-services/areas'
import {
  MS_FINDING_STATUS_LABELS,
  MS_FINDING_STATUS_TINTS,
  MS_FINDING_STATUS_VALUES,
  MS_JOB_VALUES,
  MS_OCCURRENCE_LABELS,
  MS_OCCURRENCE_TINTS,
  MS_OCCURRENCE_VALUES,
  MS_RUN_KIND_LABELS,
  msSeverityRank,
} from '@/lib/managed-services/constants'
import type {
  MsFindingRow,
  MsFindingStatus,
  MsJob,
  MsOccurrenceKind,
} from '@/lib/managed-services/types'
import { parseSortParam } from '@/lib/pagination/sort'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { sortRows } from '@/lib/table/sort-rows'

const SORT_FIELDS = [
  'title',
  'job',
  'severity',
  'result',
  'status',
  'seen',
  'last',
] as const
const DEFAULT_SORT = { field: 'status', direction: 'asc' } as const

const oneOf =
  <T extends string>(values: readonly T[]) =>
  (v: string): v is T =>
    (values as readonly string[]).includes(v)
const isStatus = oneOf<MsFindingStatus>(MS_FINDING_STATUS_VALUES)
const isJob = oneOf<MsJob>(MS_JOB_VALUES)
const isArea = oneOf<MsArea>(MS_AREA_VALUES)
const isResult = oneOf<MsOccurrenceKind>(MS_OCCURRENCE_VALUES)
const isSortValue = (v: string) => {
  const [field, direction] = v.split(':')
  return (
    (SORT_FIELDS as readonly string[]).includes(field) &&
    (direction === 'asc' || direction === 'desc')
  )
}

/** One client's findings; a row opens the finding's sheet. */
export function FindingsTable({
  findings,
  basePath,
}: {
  findings: MsFindingRow[]
  basePath: string
}) {
  const { open } = useSheetParams()
  const { update, getParam, hasActiveFilters, reset } = useListParams({
    basePath,
    resetKeys: [],
    filters: {
      status: { isValid: isStatus },
      area: { isValid: isArea },
      job: { isValid: isJob },
      result: { isValid: isResult },
      q: {},
    },
  })

  const pick = <T extends string>(key: string, is: (v: string) => v is T) => {
    const v = getParam(key)
    return v && is(v) ? v : undefined
  }
  const status = pick('status', isStatus)
  const area = pick('area', isArea)
  const job = pick('job', isJob)
  const result = pick('result', isResult)
  const q = getParam('q')?.trim().toLowerCase() || undefined
  const rawSort = getParam('sort')
  const sortParam = rawSort && isSortValue(rawSort) ? rawSort : undefined
  const sort = parseSortParam(sortParam, SORT_FIELDS, DEFAULT_SORT)

  const rows = useMemo(() => {
    const filtered = findings.filter(
      f =>
        (!status || f.status === status) &&
        (!area || msFindingArea(f) === area) &&
        (!job || f.job === job) &&
        (!result || f.latestKind === result) &&
        (!q ||
          f.title.toLowerCase().includes(q) ||
          f.key.toLowerCase().includes(q))
    )
    // Most severe first within any sort (the sort below is stable).
    const bySeverity = [...filtered].sort(
      (a, b) => msSeverityRank(a.severity) - msSeverityRank(b.severity)
    )
    return sortRows(
      bySeverity,
      f => {
        switch (sort.field) {
          case 'title':
            return f.title
          case 'job':
            return MS_JOB_VALUES.indexOf(f.job)
          case 'severity':
            return msSeverityRank(f.severity)
          case 'result':
            return MS_OCCURRENCE_VALUES.indexOf(f.latestKind)
          case 'status':
            return MS_FINDING_STATUS_VALUES.indexOf(f.status)
          case 'seen':
            return f.timesSeen
          case 'last':
            return f.lastSeenAt ? Date.parse(f.lastSeenAt) : null
        }
      },
      sort.direction
    )
  }, [area, findings, job, q, result, sort.direction, sort.field, status])

  const sortHead = (
    field: (typeof SORT_FIELDS)[number],
    label: string,
    className: string,
    align?: 'right'
  ) => (
    <SortableTableHead
      field={field}
      sort={sortParam}
      defaultSort='status:asc'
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
            placeholder='Search findings…'
          />
        }
        activeFilterCount={[status, area, job, result].filter(Boolean).length}
        showReset={hasActiveFilters}
        onReset={reset}
      >
        <FilterSelect
          value={status}
          onChange={value => update({ status: value })}
          placeholder='All statuses'
          options={MS_FINDING_STATUS_VALUES.map(value => ({
            value,
            label: MS_FINDING_STATUS_LABELS[value],
            badgeClassName: MS_FINDING_STATUS_TINTS[value],
          }))}
        />
        <FilterSelect
          value={result}
          onChange={value => update({ result: value })}
          placeholder='All results'
          options={MS_OCCURRENCE_VALUES.map(value => ({
            value,
            label: MS_OCCURRENCE_LABELS[value],
            badgeClassName: MS_OCCURRENCE_TINTS[value],
          }))}
        />
        <FilterSelect
          value={area}
          onChange={value => update({ area: value })}
          placeholder='All areas'
          options={MS_AREA_VALUES.map(value => ({
            value,
            label: MS_AREA_LABELS[value],
          }))}
        />
        <FilterSelect
          value={job}
          onChange={value => update({ job: value })}
          placeholder='All jobs'
          options={MS_JOB_VALUES.map(value => ({
            value,
            label: MS_RUN_KIND_LABELS[value],
          }))}
        />
      </FilterBar>
      <div className='overflow-hidden rounded-lg border'>
        <Table
          density='compact'
          layout='fixed'
          stack
          className='md:min-w-[64rem]'
        >
          <TableHeader>
            <TableRow className='bg-muted/40'>
              {sortHead('title', 'Finding', '')}
              {sortHead('job', 'Job', 'w-[15%]')}
              {sortHead('severity', 'Severity', 'w-[12%]')}
              {sortHead('result', 'Result', 'w-[11%]')}
              {sortHead('status', 'Status', 'w-[13%]')}
              {sortHead('seen', 'Runs', 'w-[7%]', 'right')}
              {sortHead('last', 'Last seen', 'w-[12%]')}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(f => (
              <TableRow
                key={f.id}
                {...getClickableRowProps(() => open('finding', f.id))}
                className={CLICKABLE_ROW_CLASS}
              >
                <TableCell className='truncate font-medium' title={f.key}>
                  {f.title}
                </TableCell>
                <TableCell
                  className='text-muted-foreground truncate'
                  label='Job'
                >
                  {MS_RUN_KIND_LABELS[f.job]}
                </TableCell>
                <TableCell>
                  <MsSeverityBadge severity={f.severity} />
                </TableCell>
                <TableCell>
                  <MsOccurrenceBadge kind={f.latestKind} />
                </TableCell>
                <TableCell>
                  <MsFindingStatusBadge status={f.status} />
                </TableCell>
                <TableCell className='text-right tabular-nums' label='Runs'>
                  {f.timesSeen}
                </TableCell>
                <TableCell
                  className='text-muted-foreground md:pl-4'
                  label='Last seen'
                >
                  {f.lastSeenAt ? (
                    formatRelativeTime(f.lastSeenAt)
                  ) : (
                    <EmptyValue />
                  )}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className='p-4'>
                  <EmptyState
                    message={
                      findings.length === 0
                        ? 'No findings yet.'
                        : 'No findings match the current filters.'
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
