'use client'

import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { ListColumnsMenu } from '@/components/table/list-columns'
import { archivedProjectListColumns } from '@/components/projects/table/list-columns'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { useListParams } from '@/hooks/use-list-params'

type ProjectsArchiveFiltersProps = {
  search?: string
}

export function ProjectsArchiveFilters({
  search,
}: ProjectsArchiveFiltersProps) {
  const { update, hasActiveFilters, reset } = useListParams({
    basePath: '/projects/archive',
    resetKeys: ['page'],
    filters: {
      q: {},
    },
  })

  return (
    <FilterBar
      columns={
        <ListColumnsMenu
          view='projects-archive'
          columns={archivedProjectListColumns()}
        />
      }
      search={
        <SearchInput
          value={search}
          onCommit={value => update({ q: value })}
          placeholder='Search projects…'
        />
      }
      showReset={hasActiveFilters}
      onReset={reset}
    />
  )
}
