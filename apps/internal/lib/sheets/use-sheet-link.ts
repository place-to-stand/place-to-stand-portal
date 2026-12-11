'use client'

import {
  useCallback,
  useEffect,
  useRef,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { usePathname } from 'next/navigation'

import { useViewerAccess } from '@/components/providers/viewer-access-provider'
import { canLoadSheetInit } from '@/lib/auth/roles'

import type { SheetEntityKey } from './entities'
import { preloadSheetWrapper } from './registry'
import { isStackItemClaimed, openTarget } from './stack'
import { useSheetParams } from './use-sheet-params'
import { prefetchSheetInit } from './wrappers/use-sheet-init'

/** The record a link opens: its sheet param and id (`company`, `<uuid>`). */
export type SheetTarget = {
  entity: SheetEntityKey
  id: string
}

/** True for a click the browser should handle (new tab, new window). */
export const isModifiedClick = (event: MouseEvent) =>
  event.button !== 0 ||
  event.metaKey ||
  event.ctrlKey ||
  event.shiftKey ||
  event.altKey

/**
 * How long a pointer must stay still on a link before its sheet's data
 * loads. Long enough that moving across a list loads nothing, short enough
 * that the data is usually in before the click.
 */
const HOVER_INTENT_MS = 100

/** A pointer that hovers: a touch or a scroll gesture never warms. */
const hovers = (event: PointerEvent) =>
  event.pointerType === 'mouse' || event.pointerType === 'pen'

/**
 * A link to a record's sheet that opens it over the current page instead of
 * leaving for the record's list (or goes back to it when it's already open
 * in the stack). The href is the URL that click lands on, so a new-tab click
 * opens the same view. Returns the anchor's `href`, `onClick` and the
 * handlers that load the sheet's data while the pointer rests on it, so the
 * sheet opens on the click instead of a round-trip after it; `onOpen` runs
 * after a plain click opened it.
 */
export function useSheetLink({ entity, id }: SheetTarget, onOpen?: () => void) {
  const { hrefFor, open, stack } = useSheetParams()
  const pathname = usePathname()
  const { role } = useViewerAccess()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const onClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (isModifiedClick(event)) {
        return
      }
      event.preventDefault()
      // Already open lower in the stack: `open` goes back to it.
      open(entity, id)
      onOpen?.()
    },
    [entity, id, onOpen, open]
  )

  const cancelWarm = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
  }, [])

  const warm = useCallback(() => {
    cancelWarm()
    // A sheet already open needs nothing: a click goes back to it.
    if (openTarget(stack, entity, id).kind === 'back') {
      return
    }
    // A sheet this person can't open would only answer 403.
    if (!role || !canLoadSheetInit(role, entity, id)) {
      return
    }
    // Nor does one this page draws from its own data.
    const position = stack.length
    if (isStackItemClaimed({ entity, value: id, position }, pathname)) {
      return
    }
    // The sheet's code, then its data. The company sheet loads its own
    // record.
    preloadSheetWrapper(entity)
    if (entity !== 'company') {
      prefetchSheetInit(entity, id)
    }
  }, [cancelWarm, entity, id, pathname, role, stack])

  const warmSoon = useCallback(() => {
    cancelWarm()
    timer.current = setTimeout(warm, HOVER_INTENT_MS)
  }, [cancelWarm, warm])

  useEffect(() => cancelWarm, [cancelWarm])

  const onPointerMove = useCallback(
    (event: PointerEvent) => {
      if (hovers(event)) warmSoon()
    },
    [warmSoon]
  )

  // A press comes about 100ms before its click: start then at the latest.
  // Other buttons open a new tab, which can't use this page's data.
  const onPointerDown = useCallback(
    (event: PointerEvent) => {
      if (hovers(event) && event.button === 0) warm()
    },
    [warm]
  )

  return {
    href: hrefFor(entity, id),
    onClick,
    onPointerMove,
    onPointerLeave: cancelWarm,
    onPointerDown,
    // Keyboard focus only: a click focuses the link too, and a closing
    // sheet hands focus back to the link that opened it.
    onFocus: (event: FocusEvent<HTMLAnchorElement>) => {
      if (event.currentTarget.matches(':focus-visible')) warmSoon()
    },
    onBlur: cancelWarm,
  }
}
