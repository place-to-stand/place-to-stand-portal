'use client'

import { useMemo } from 'react'

import { Badge } from '@placetostand/ui/badge'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { EmptyState } from '@placetostand/ui/empty-state'
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'

import { EmptyValue } from '@/components/table/empty-value'
import { MetaLink } from '@/components/ui/meta-link'
import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
import {
  ListColumnCells,
  ListColumnHeads,
  listTableProps,
  useListColumns,
  type ListCells,
} from '@/components/table/list-columns'
import {
  memoryListColumns,
  type MemoryColumnId,
} from '../_lib/memories-list-columns'
import { ListColumnsMenu } from '@/components/table/list-columns'
import { useListParams } from '@/hooks/use-list-params'
import {
  memoryAppliesTo as appliesTo,
  memoryFindingName,
  memoryScopeLine,
} from '@/lib/managed-services/memory-applies-to'
import {
  MS_MEMORY_KIND_LABELS,
  MS_MEMORY_KIND_VALUES,
} from '@/lib/managed-services/memory-form'
import type { MsMemory, MsMemoryKind } from '@/lib/managed-services/types'
import { parseSortParam } from '@/lib/pagination/sort'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { sortRows } from '@/lib/table/sort-rows'

const SORT_FIELDS = ['title', 'kind', 'scope', 'by', 'added'] as const
const DEFAULT_SORT = { field: 'added', direction: 'desc' } as const

const isKind = (v: string): v is MsMemoryKind =>
  (MS_MEMORY_KIND_VALUES as readonly string[]).includes(v)
const isSortValue = (v: string) => {
  const [field, direction] = v.split(':')
  return (
    (SORT_FIELDS as readonly string[]).includes(field) &&
    (direction === 'asc' || direction === 'desc')
  )
}

/** One client's memories; a row opens the memory's sheet. */
export function MemoriesTable({
  memories,
  basePath,
}: {
  memories: MsMemory[]
  basePath: string
}) {
  const { open } = useSheetParams()
  const { update, getParam, hasActiveFilters, reset } = useListParams({
    basePath,
    resetKeys: [],
    filters: { kind: { isValid: isKind }, q: {} },
  })

  const rawKind = getParam('kind')
  const kind = rawKind && isKind(rawKind) ? rawKind : undefined
  const q = getParam('q')?.trim().toLowerCase() || undefined
  const rawSort = getParam('sort')
  const sortParam = rawSort && isSortValue(rawSort) ? rawSort : undefined
  const sort = parseSortParam(sortParam, SORT_FIELDS, DEFAULT_SORT)
  const columns = useListColumns('managed-memories', memoryListColumns())

  const rows = useMemo(() => {
    const filtered = memories.filter(
      m =>
        (!kind || m.kind === kind) &&
        (!q ||
          m.title.toLowerCase().includes(q) ||
          m.body.toLowerCase().includes(q) ||
          appliesTo(m).toLowerCase().includes(q))
    )
    return sortRows(
      filtered,
      m => {
        switch (sort.field) {
          case 'title':
            return m.title
          case 'kind':
            return MS_MEMORY_KIND_VALUES.indexOf(m.kind)
          case 'scope':
            return appliesTo(m) || null
          case 'by':
            return m.createdBy
          case 'added':
            return Date.parse(m.createdAt)
        }
      },
      sort.direction
    )
  }, [kind, memories, q, sort.direction, sort.field])

  return (
    <>
      <FilterBar
        search={
          <SearchInput
            value={getParam('q')}
            onCommit={value => update({ q: value })}
            placeholder='Search memories…'
          />
        }
        activeFilterCount={kind ? 1 : 0}
        showReset={hasActiveFilters}
        onReset={reset}
        columns={
          <ListColumnsMenu
            view='managed-memories'
            columns={memoryListColumns()}
          />
        }
      >
        <FilterSelect
          value={kind}
          onChange={value => update({ kind: value })}
          placeholder='All kinds'
          options={MS_MEMORY_KIND_VALUES.map(value => ({
            value,
            label: MS_MEMORY_KIND_LABELS[value],
            badgeClassName: '',
          }))}
        />
      </FilterBar>
      <div className='overflow-hidden rounded-lg border'>
        <Table
          density='compact'
          layout='fixed'
          stack
          {...listTableProps(columns, 0)}
        >
          <TableHeader>
            <TableRow className='bg-muted/40'>
              <ListColumnHeads
                columns={columns}
                sort={sortParam}
                defaultSort='added:desc'
                onSortChange={next => update({ sort: next })}
              />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(m => (
              <TableRow
                key={m.id}
                {...getClickableRowProps(() => open('memory', m.id))}
                className={CLICKABLE_ROW_CLASS}
              >
                <ListColumnCells columns={columns} cells={CELLS} row={m} />
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.span} className='p-4'>
                  <EmptyState
                    message={
                      memories.length === 0
                        ? 'No memories yet.'
                        : 'No memories match the current filters.'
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

/** One cell per column, keyed by column id. */
const CELLS: ListCells<MsMemory, MemoryColumnId> = {
  title: m => (
    <TableCell className='truncate font-medium' title={m.body}>
      {m.title}
    </TableCell>
  ),
  kind: m => (
    <TableCell>
      <Badge variant='outline'>{MS_MEMORY_KIND_LABELS[m.kind]}</Badge>
    </TableCell>
  ),
  scope: m => (
    <TableCell className='text-muted-foreground' label='Applies to'>
      <AppliesTo memory={m} />
    </TableCell>
  ),
  by: m => (
    <TableCell className='text-muted-foreground truncate' label='Added by'>
      {m.createdBy}
    </TableCell>
  ),
  added: m => (
    <TableCell className='text-muted-foreground' label='Added'>
      {formatCalendarDate(m.createdAt) ?? <EmptyValue />}
    </TableCell>
  ),
}

/**
 * The finding it's about first ("Finding 14" opens the finding's sheet over
 * the list, its title on hover), then its repo and path.
 */
function AppliesTo({ memory: m }: { memory: MsMemory }) {
  const scope = memoryScopeLine(m.scope)
  if (!m.finding) {
    return <span className='block truncate'>{scope || 'Any'}</span>
  }
  return (
    <div className='flex min-w-0 items-center gap-1' title={m.finding.title}>
      <MetaLink
        sheet={{ entity: 'finding', id: m.finding.id }}
        className='shrink-0'
      >
        {memoryFindingName(m.finding.number)}
      </MetaLink>
      {scope ? <span className='min-w-0 truncate'>· {scope}</span> : null}
    </div>
  )
}
