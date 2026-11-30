'use client'

import { useSyncExternalStore } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { useViewerAccess } from '@/components/providers/viewer-access-provider'
import { roleCan } from '@/lib/auth/capabilities'
import { getJson } from '@/lib/http/get-json'

import {
  RECENT_ITEMS_LIMIT,
  recentRefsParam,
  type RecentRef,
} from './recent-items-utils'
import type { PaletteRecord } from './types'

// What recent items are, and why they live here: `recent-items-utils.ts`.

const storageKey = (userId: string) => `pts:recent-items:${userId}`
const EMPTY: RecentRef[] = []

const listeners = new Set<() => void>()
/** Parsed once per write, so every reader gets the same array. */
const cache = new Map<string, RecentRef[]>()

function read(userId: string): RecentRef[] {
  const cached = cache.get(userId)
  if (cached) return cached
  let refs: RecentRef[] = EMPTY
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(storageKey(userId)) ?? '[]'
    )
    if (Array.isArray(parsed)) {
      refs = parsed
        .filter(
          (ref): ref is RecentRef =>
            typeof ref?.group === 'string' && typeof ref?.id === 'string'
        )
        .slice(0, RECENT_ITEMS_LIMIT)
    }
  } catch {
    // Blocked or broken storage: nothing recent.
  }
  cache.set(userId, refs)
  return refs
}

/** Puts a record at the top of the list (once). */
export function rememberRecent(userId: string, ref: RecentRef) {
  const current = read(userId)
  if (current[0]?.group === ref.group && current[0]?.id === ref.id) return
  const next = [
    ref,
    ...current.filter(
      item => !(item.group === ref.group && item.id === ref.id)
    ),
  ].slice(0, RECENT_ITEMS_LIMIT)
  cache.set(userId, next)
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(next))
  } catch {
    // Kept for this page only (the cache above).
  }
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab opened something.
  const onStorage = (event: StorageEvent) => {
    if (!event.key?.startsWith('pts:recent-items:')) return
    cache.clear()
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** The signed-in person's recent items, newest first. */
export function useRecentRefs(userId: string | null): RecentRef[] {
  return useSyncExternalStore(
    subscribe,
    () => (userId ? read(userId) : EMPTY),
    () => EMPTY
  )
}

/**
 * The records behind the signed-in person's recent items, newest first, as
 * ⌘K results. Archived records and kinds they can't open drop out.
 */
export function useRecentRecords({
  enabled = true,
}: { enabled?: boolean } = {}) {
  const { userId, role } = useViewerAccess()
  const allowed = Boolean(role && roleCan(role, 'portal.recent_items'))
  const refs = useRecentRefs(allowed ? userId : null)
  const param = recentRefsParam(refs)
  const query = useQuery({
    queryKey: ['recent-items', param],
    queryFn: () =>
      getJson<PaletteRecord[]>(
        `/api/command-palette/recent?r=${encodeURIComponent(param)}`
      ),
    enabled: enabled && allowed && refs.length > 0,
    staleTime: 30_000,
    // The list reorders as you open things; keep the old one on screen
    // until the new order lands.
    placeholderData: keepPreviousData,
  })
  return {
    allowed,
    records: refs.length > 0 ? (query.data ?? null) : [],
    isLoading: refs.length > 0 && query.isPending,
  }
}
