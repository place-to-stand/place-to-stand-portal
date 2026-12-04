'use client'

import { useMemo } from 'react'
import { Users } from 'lucide-react'

import { useOptimisticFilterValue } from '@/components/table-toolbar/optimistic-filter'
import { FILTER_TRIGGER_WIDTH } from '@/components/ui/field-trigger'
import {
  SearchableCombobox,
  type SearchableComboboxItem,
} from '@/components/ui/searchable-combobox'
import type { DbUser } from '@/lib/types'
import { isSelectableUser } from '@/lib/users/selectable'

const ALL_TASKS_VALUE = 'all'

type PersonSelectorProps = {
  admins: Pick<
    DbUser,
    'id' | 'full_name' | 'email' | 'avatar_url' | 'disabled_at' | 'deleted_at'
  >[]
  /** An admin id, or `'all'` for the everyone view. */
  selectedUserId: string
  currentUserId: string
  disabled?: boolean
  /** The everyone option's label ("All tasks" on My tasks, "All leads" on Leads). */
  allLabel?: string
  /**
   * Writes the pick (a user id or `'all'`) to the URL: the page's
   * `useListParams` update, so it builds on any filter change still loading.
   * Runs inside the pick's transition, which keeps the pick on screen.
   */
  onSelect: (userId: string) => void
  /**
   * What a Reset in the filter bar goes back to (a user id or `'all'`).
   * Defaults to the viewer, as on My tasks and Leads.
   */
  defaultUserId?: string
}

export function PersonSelector({
  admins,
  selectedUserId,
  currentUserId,
  disabled = false,
  allLabel = 'All tasks',
  onSelect,
  defaultUserId = currentUserId,
}: PersonSelectorProps) {
  // The pick shows at once, before the board it loads (see the hook).
  const [shownUserId, setShownUserId] = useOptimisticFilterValue(
    selectedUserId,
    defaultUserId
  )

  const items: SearchableComboboxItem[] = useMemo(() => {
    // Disabled admins are not offered, but a board already scoped to one
    // (via the URL) keeps them as a disabled entry so the trigger is named.
    const mappedItems = admins
      .filter(admin => isSelectableUser(admin) || admin.id === shownUserId)
      .map(admin => ({
        value: admin.id,
        label: admin.full_name ?? admin.email ?? 'Unknown',
        avatarUrl: admin.avatar_url,
        userId: admin.id,
        disabled: !isSelectableUser(admin),
      }))

    // Sort: current user first, then alphabetically by label
    mappedItems.sort((a, b) => {
      if (a.userId === currentUserId) return -1
      if (b.userId === currentUserId) return 1
      return a.label.localeCompare(b.label)
    })

    // Everyone's tasks — for the weekly planning walk-through.
    return [
      {
        value: ALL_TASKS_VALUE,
        label: allLabel,
        keywords: ['all', 'everyone'],
        icon: Users,
      },
      ...mappedItems,
    ]
  }, [admins, allLabel, currentUserId, shownUserId])

  const handleChange = (userId: string) => {
    // No × here, so '' never comes; a repeat pick has nothing to load.
    if (!userId || userId === shownUserId) return
    setShownUserId(userId, () => onSelect(userId))
  }

  // The shared filter trigger, at the filter width, in the board's filter bar.
  return (
    <SearchableCombobox
      items={items}
      value={shownUserId}
      onChange={handleChange}
      ariaLabel='Person'
      placeholder='Select person'
      searchPlaceholder='Search people…'
      emptyMessage='No people found.'
      disabled={disabled}
      className={FILTER_TRIGGER_WIDTH}
      itemClassName='whitespace-nowrap'
    />
  )
}
