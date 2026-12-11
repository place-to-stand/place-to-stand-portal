'use client'

import { invoiceStatusTint } from './invoice-status-badge'
import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { ListColumnsMenu } from '@/components/table/list-columns'
import { invoiceListColumns } from '../_lib/list-columns'
import { FilterSelect } from '@/components/table-toolbar/filter-select'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { useListParams } from '@/hooks/use-list-params'
import {
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_VALUES,
  isInvoiceStatus,
  type InvoiceStatusValue,
} from '@/lib/invoices/filters'

const STATUS_OPTIONS = INVOICE_STATUS_VALUES.map(value => ({
  value,
  label: INVOICE_STATUS_LABELS[value],
  badgeClassName: invoiceStatusTint(value),
}))

type InvoicesFiltersProps = {
  status?: InvoiceStatusValue
  search?: string
  /** Route the filter state lives on — '/invoices' or '/invoices/archive'. */
  basePath: string
}

export function InvoicesFilters({
  status,
  search,
  basePath,
}: InvoicesFiltersProps) {
  const { update, hasActiveFilters, reset } = useListParams({
    basePath,
    resetKeys: ['page'],
    filters: {
      status: { isValid: value => isInvoiceStatus(value) },
      q: {},
    },
  })

  return (
    <FilterBar
      columns={
        <ListColumnsMenu view='invoices' columns={invoiceListColumns()} />
      }
      search={
        <SearchInput
          value={search}
          onCommit={value => update({ q: value })}
          placeholder='Search invoices…'
        />
      }
      activeFilterCount={status ? 1 : 0}
      showReset={hasActiveFilters}
      onReset={reset}
    >
      <FilterSelect
        value={status}
        onChange={value => update({ status: value })}
        placeholder='All statuses'
        options={STATUS_OPTIONS}
      />
    </FilterBar>
  )
}
