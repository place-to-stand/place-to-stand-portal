'use client'

import { useQuery } from '@tanstack/react-query'

import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import type { AssigneeOption } from '@/lib/assignees/types'
import { getJson } from '@/lib/http/get-json'

/**
 * Who a task made from findings goes to: the task sheet's Assignee picker,
 * offering only people a task save would accept on its project (or, for
 * several findings, on every project of the contract). Empty is
 * "Unassigned", the default.
 */
export function FindingTaskAssignee({
  scope,
  value,
  onChange,
  disabled,
}: {
  /** The project the task goes on, or the contract a bulk run covers. */
  scope: { projectId: string } | { contractId: string } | null
  value: string | null
  onChange: (assigneeId: string | null) => void
  disabled?: boolean
}) {
  const url = scope
    ? `/api/managed-services/assignee-options?${new URLSearchParams(scope)}`
    : null
  const options = useQuery({
    queryKey: ['assigneeOptions', url],
    queryFn: () => getJson<AssigneeOption[]>(url ?? ''),
    staleTime: 30_000,
    enabled: Boolean(url),
  })
  const items = (options.data ?? []).map(person => ({
    value: person.id,
    label: person.name,
    userId: person.id,
    avatarUrl: person.avatarUrl,
  }))
  // A person no longer offered (another project picked) is dropped.
  const current =
    value && items.some(item => item.value === value) ? value : null

  return (
    <SearchableCombobox
      items={items}
      value={current}
      onChange={onChange}
      onClear={() => onChange(null)}
      clearLabel='assignee'
      ariaLabel='Assignee'
      placeholder='Unassigned'
      searchPlaceholder='Search people…'
      emptyMessage={
        options.isPending
          ? 'Loading people…'
          : options.isError
            ? 'Unable to load people.'
            : 'Nobody can take these tasks.'
      }
      disabled={disabled || !url}
    />
  )
}
