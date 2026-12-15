'use client'

import { useCallback, useEffect, useRef } from 'react'
import type { MutableRefObject, UIEventHandler } from 'react'

import {
  parseScrollAnchor,
  readScrollAnchor,
  restoreScrollAnchor,
  stopScrollRestore,
} from '@/lib/dnd/board-scroll-anchor'

type UseColumnScrollPersistenceOptions = {
  storageKey: string
  columnIds: string[]
}

type ColumnScrollHandlers = {
  getColumnRef: (columnId: string) => MutableRefObject<HTMLDivElement | null>
  getScrollHandler: (columnId: string) => UIEventHandler<HTMLDivElement>
}

/**
 * Persists the vertical scroll position of each kanban column in
 * sessionStorage, keyed by its column id: the first card on screen as well
 * as the offset, since a lane renders only the cards near its view.
 */
export function useColumnScrollPersistence({
  storageKey,
  columnIds,
}: UseColumnScrollPersistenceOptions): ColumnScrollHandlers {
  const columnRefsMap = useRef<
    Map<string, MutableRefObject<HTMLDivElement | null>>
  >(new Map())

  useEffect(() => {
    columnIds.forEach(columnId => {
      if (!columnRefsMap.current.has(columnId)) {
        columnRefsMap.current.set(columnId, { current: null })
      }
    })
  }, [columnIds])

  const getStorageKey = useCallback(
    (columnId: string) => `${storageKey}-column-${columnId}`,
    [storageKey]
  )

  const persistScrollPosition = useCallback(
    (columnId: string) => {
      if (typeof window === 'undefined') {
        return
      }

      const ref = columnRefsMap.current.get(columnId)
      const node = ref?.current
      if (!node) {
        return
      }

      const value = readScrollAnchor(node)

      try {
        window.sessionStorage.setItem(
          getStorageKey(columnId),
          JSON.stringify(value)
        )
      } catch {
        // Ignore storage failures (private browsing, quota, etc.)
      }
    },
    [getStorageKey]
  )

  const restoreScrollPosition = useCallback(
    (columnId: string) => {
      if (typeof window === 'undefined') {
        return
      }

      const ref = columnRefsMap.current.get(columnId)
      const node = ref?.current
      if (!node) {
        return
      }

      try {
        const anchor = parseScrollAnchor(
          window.sessionStorage.getItem(getStorageKey(columnId))
        )
        if (anchor) restoreScrollAnchor(node, anchor)
      } catch {
        // Ignore storage failures (private browsing, quota, etc.)
      }
    },
    [getStorageKey]
  )

  // Restore scroll positions when refs are mounted or columnIds change
  useEffect(() => {
    // The panes restored here, so a later run (filters changed) can stop
    // restores still settling before it starts its own.
    const restored: HTMLElement[] = []
    const frame = window.requestAnimationFrame(() => {
      columnIds.forEach(columnId => {
        restoreScrollPosition(columnId)
        const node = columnRefsMap.current.get(columnId)?.current
        if (node) restored.push(node)
      })
    })

    return () => {
      window.cancelAnimationFrame(frame)
      restored.forEach(stopScrollRestore)
      // Persist all scroll positions on unmount
      columnIds.forEach(columnId => {
        persistScrollPosition(columnId)
      })
    }
  }, [columnIds, persistScrollPosition, restoreScrollPosition])

  const getColumnRef = useCallback((columnId: string) => {
    let ref = columnRefsMap.current.get(columnId)
    if (!ref) {
      ref = { current: null }
      columnRefsMap.current.set(columnId, ref)
    }
    return ref
  }, [])

  // React hears a scroll before the lane does (it listens on the root, in
  // the capture phase), so the cards now in view aren't rendered yet: read
  // the anchor a frame later, once per frame.
  const pendingFrames = useRef<Map<string, number>>(new Map())

  useEffect(() => {
    const frames = pendingFrames.current
    return () => {
      frames.forEach(frame => window.cancelAnimationFrame(frame))
      frames.clear()
    }
  }, [])

  const getScrollHandler = useCallback(
    (columnId: string): UIEventHandler<HTMLDivElement> => {
      return () => {
        const frames = pendingFrames.current
        if (frames.has(columnId)) return
        frames.set(
          columnId,
          window.requestAnimationFrame(() => {
            frames.delete(columnId)
            persistScrollPosition(columnId)
          })
        )
      }
    },
    [persistScrollPosition]
  )

  return {
    getColumnRef,
    getScrollHandler,
  }
}
