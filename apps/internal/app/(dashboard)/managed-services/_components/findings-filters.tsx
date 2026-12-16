'use client'

import type { ReactNode } from 'react'

import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
import {
  MS_AREA_LABELS,
  MS_AREA_VALUES,
  type MsArea,
} from '@/lib/managed-services/areas'
import {
  MS_FINDING_STATUS_LABELS,
  MS_FINDING_STATUS_TINTS,
  MS_FINDING_STATUS_VALUES,
  MS_OCCURRENCE_LABELS,
  MS_OCCURRENCE_TINTS,
  MS_OCCURRENCE_VALUES,
} from '@/lib/managed-services/constants'
import {
  MS_SOURCE_LABELS,
  MS_SOURCE_VALUES,
  type MsSource,
} from '@/lib/managed-services/run-areas'
import type {
  MsFindingStatus,
  MsOccurrenceKind,
} from '@/lib/managed-services/types'

/** The Task filter: findings with a live task, or without one. */
export const TASK_FILTER_VALUES = ['tasked', 'untasked'] as const
export type TaskFilter = (typeof TASK_FILTER_VALUES)[number]
export const isTaskFilter = (v: string): v is TaskFilter =>
  (TASK_FILTER_VALUES as readonly string[]).includes(v)
const TASK_FILTER_LABELS: Record<TaskFilter, string> = {
  tasked: 'Tasked',
  untasked: 'No task',
}

/** The Findings list's search and filters. */
export function FindingsFilters({
  values: { status, area, source, result, task },
  q,
  update,
  showReset,
  onReset,
  columns,
}: {
  values: {
    status?: MsFindingStatus
    area?: MsArea
    source?: MsSource
    result?: MsOccurrenceKind
    task?: TaskFilter
  }
  q: string | undefined
  update: (next: Record<string, string | undefined>) => void
  showReset: boolean
  onReset: () => void
  /** The Columns button, at the end of the bar. */
  columns?: ReactNode
}) {
  return (
    <FilterBar
      search={
        <SearchInput
          value={q}
          onCommit={value => update({ q: value })}
          placeholder='Search findings…'
        />
      }
      activeFilterCount={
        [status, area, source, result, task].filter(Boolean).length
      }
      showReset={showReset}
      onReset={onReset}
      columns={columns}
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
        value={task}
        onChange={value => update({ task: value })}
        placeholder='Any task'
        options={TASK_FILTER_VALUES.map(value => ({
          value,
          label: TASK_FILTER_LABELS[value],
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
        value={source}
        onChange={value => update({ source: value })}
        placeholder='All sources'
        options={MS_SOURCE_VALUES.map(value => ({
          value,
          label: MS_SOURCE_LABELS[value],
        }))}
      />
    </FilterBar>
  )
}
