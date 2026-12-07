'use client'

import { useOptimistic } from 'react'

import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { ListColumnsMenu } from '@/components/table/list-columns'
import { timeLogListColumns } from '../_lib/list-columns'
import { FilterCombobox } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { FILTER_TRIGGER_WIDTH } from '@/components/ui/field-trigger'
import type { SearchableComboboxItem } from '@/components/ui/searchable-combobox'
import { useListParams } from '@/hooks/use-list-params'
import { isAllTimeRange } from '@/lib/dates/calendar-date'
import type { TimeLogsListParams } from '@/lib/time-logs/filters'

type TimeLogsFiltersProps = {
  /** The list these filters drive (`/time-logs`, its archive, a project tab). */
  basePath: string
  params: TimeLogsListParams
  /** Left out on a project's tab, where the client and project are fixed. */
  clients?: SearchableComboboxItem[]
  projects?: SearchableComboboxItem[]
  people: SearchableComboboxItem[]
}

/**
 * Search (note, person, project, client, task), then date range (All time by
 * default), client, project and person. Changing the client clears a project
 * from another client. The filtered hours total sits in the table footer.
 */
export function TimeLogsFilters({
  basePath,
  params,
  clients,
  projects,
  people,
}: TimeLogsFiltersProps) {
  const { update, hasActiveFilters, reset } = useListParams({
    basePath,
    resetKeys: ['page'],
    filters: {
      q: {},
      from: {},
      to: {},
      companyId: {},
      projectId: {},
      personId: {},
    },
  })

  const [projectCleared, clearProject] = useOptimistic(false)

  const activeCount =
    (params.isDefaultRange ? 0 : 1) +
    [params.companyId, params.projectId, params.personId].filter(Boolean).length

  return (
    <FilterBar
      columns={
        <ListColumnsMenu view='time-logs' columns={timeLogListColumns()} />
      }
      search={
        <SearchInput
          value={params.q ?? ''}
          onCommit={value => update({ q: value })}
          placeholder='Search time logs…'
        />
      }
      activeFilterCount={activeCount}
      showReset={hasActiveFilters}
      onReset={reset}
    >
      <DateRangePicker
        className={FILTER_TRIGGER_WIDTH}
        isDefault={params.isDefaultRange}
        onClear={() => update({ from: undefined, to: undefined })}
        value={{ from: params.from, to: params.to }}
        onChange={range =>
          update(
            isAllTimeRange(range)
              ? { from: undefined, to: undefined }
              : { from: range.from, to: range.to }
          )
        }
      />
      {clients ? (
        <FilterCombobox
          ariaLabel='Client'
          items={clients}
          value={params.companyId}
          // A project from another client goes with it. (Called inside the
          // pick's transition, so the cleared project holds until it lands.)
          onChange={value => {
            if (params.projectId) clearProject(true)
            update({ companyId: value, projectId: undefined })
          }}
          placeholder='All clients'
          searchPlaceholder='Search clients…'
          emptyMessage='No clients found.'
        />
      ) : null}
      {projects ? (
        <FilterCombobox
          ariaLabel='Project'
          items={projects}
          // A client pick clears the project in the URL: show that at once.
          value={projectCleared ? undefined : params.projectId}
          onChange={value => update({ projectId: value })}
          placeholder='All projects'
          searchPlaceholder='Search projects…'
          emptyMessage='No projects found.'
        />
      ) : null}
      <FilterCombobox
        ariaLabel='Person'
        items={people}
        value={params.personId}
        onChange={value => update({ personId: value })}
        placeholder='Everyone'
        searchPlaceholder='Search people…'
        emptyMessage='No one found.'
      />
    </FilterBar>
  )
}
