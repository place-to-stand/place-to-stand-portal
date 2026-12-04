'use client'

import {
  createContext,
  startTransition,
  useContext,
  useOptimistic,
  type ReactNode,
} from 'react'

/**
 * Picks and Resets are numbered in the order they happen, so a control can
 * tell whether its own pick came before or after a Reset that is still
 * loading: the newer one shows.
 */
let lastOrder = 0
export function nextFilterOrder() {
  lastOrder += 1
  return lastOrder
}

/**
 * The order number of the filter bar's Reset from its click until the list
 * it reloads lands (null otherwise), so every control in the bar shows its
 * default at once instead of waiting.
 */
const FilterResetContext = createContext<number | null>(null)

export function FilterResetProvider({
  resetAt,
  children,
}: {
  resetAt: number | null
  children: ReactNode
}) {
  return (
    <FilterResetContext.Provider value={resetAt}>
      {children}
    </FilterResetContext.Provider>
  )
}

/** The pending Reset's order number, or null (see above). */
export function useFilterResetAt() {
  return useContext(FilterResetContext)
}

/** True when a pick numbered `pickedAt` is older than the pending Reset. */
export function isResetNewer(resetAt: number | null, pickedAt: number | null) {
  return resetAt !== null && (pickedAt === null || pickedAt < resetAt)
}

/**
 * Filters are optimistic: a pick shows at once, and the list catches up
 * behind it. The pick holds while its navigation is pending, then the
 * control shows what the page actually applied (the prop), so it can never
 * show a filter the list doesn't use. A Reset in the same filter bar shows
 * `defaultValue` the same way, unless a pick came after it.
 *
 * `commit` must start the navigation (a `useListParams` update, a router
 * push or a shallow URL write): it runs inside the same transition as the
 * pick, which is what keeps the pick on screen until the page lands.
 *
 * Returns the value to show, the setter, and whether the shown value is
 * still waiting on the page.
 */
export function useOptimisticFilterValue<T>(value: T, defaultValue: T) {
  const resetAt = useFilterResetAt()
  const [pick, setPick] = useOptimistic<{ value: T; at: number } | null>(null)
  const set = (next: T, commit: () => void) =>
    startTransition(() => {
      setPick({ value: next, at: nextFilterOrder() })
      commit()
    })
  if (isResetNewer(resetAt, pick?.at ?? null)) {
    return [defaultValue, set, true] as const
  }
  if (pick) return [pick.value, set, true] as const
  return [value, set, false] as const
}
