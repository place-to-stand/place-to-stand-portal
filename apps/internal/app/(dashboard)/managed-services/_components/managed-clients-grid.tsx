'use client'

import { useMemo } from 'react'

import { EmptyState } from '@placetostand/ui/empty-state'

import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { useListParams } from '@/hooks/use-list-params'
import {
  MS_RATING_LABELS,
  MS_RATING_TINTS,
  MS_RATING_VALUES,
} from '@/lib/managed-services/constants'
import type { MsClientRow, MsRating } from '@/lib/managed-services/types'

import { ManagedClientCard } from './managed-client-card'

const isRating = (v: string): v is MsRating =>
  (MS_RATING_VALUES as readonly string[]).includes(v)

/** Worst latest rating first (no report last), then by name. */
const rank = (c: MsClientRow) =>
  c.latestReport?.rating
    ? MS_RATING_VALUES.indexOf(c.latestReport.rating)
    : MS_RATING_VALUES.length

/** Monitored clients as cards; each opens the client's reports. */
export function ManagedClientsGrid({ clients }: { clients: MsClientRow[] }) {
  const { update, getParam, hasActiveFilters, reset } = useListParams({
    basePath: '/managed-services',
    resetKeys: [],
    filters: { rating: { isValid: isRating }, q: {} },
  })

  const rawRating = getParam('rating')
  const rating = rawRating && isRating(rawRating) ? rawRating : undefined
  const q = getParam('q')?.trim().toLowerCase() || undefined

  const cards = useMemo(
    () =>
      clients
        .filter(
          c =>
            (!rating || c.latestReport?.rating === rating) &&
            (!q ||
              c.name.toLowerCase().includes(q) ||
              c.apps.some(a => a.name.toLowerCase().includes(q)))
        )
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
    [clients, q, rating]
  )

  return (
    <>
      <FilterBar
        search={
          <SearchInput
            value={getParam('q')}
            onCommit={value => update({ q: value })}
            placeholder='Search clients…'
          />
        }
        activeFilterCount={rating ? 1 : 0}
        showReset={hasActiveFilters}
        onReset={reset}
      >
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
      {cards.length ? (
        <div className='grid grid-cols-[repeat(auto-fill,minmax(min(100%,27rem),27rem))] gap-4'>
          {cards.map(c => (
            <ManagedClientCard key={c.companyId} client={c} />
          ))}
        </div>
      ) : (
        <EmptyState
          message={
            clients.length === 0
              ? 'No clients are monitored yet.'
              : 'No clients match the current filters.'
          }
        />
      )}
    </>
  )
}
