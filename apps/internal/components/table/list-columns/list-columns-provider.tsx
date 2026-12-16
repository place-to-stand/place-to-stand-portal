'use client'

import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { useToast } from '@/components/ui/use-toast'
import type { ListViewKey, ListViewSettings } from '@/lib/list-columns/columns'

/** Wait after the last change before saving, so a run of clicks saves once. */
const SAVE_DELAY_MS = 600

/**
 * Sends one list's layout. `keepalive` lets a save started as the tab
 * closes still reach the server.
 */
async function saveListView(
  view: ListViewKey,
  settings: ListViewSettings | null
): Promise<string | null> {
  try {
    const response = await fetch('/api/list-views', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ view, settings }),
      keepalive: true,
    })
    if (response.ok) return null
    const body = (await response.json().catch(() => null)) as {
      error?: string
    } | null
    return body?.error ?? 'Unable to save your columns.'
  } catch {
    return 'Check your connection and try again.'
  }
}

type ListColumnsContextValue = {
  settingsFor: (view: ListViewKey) => ListViewSettings | undefined
  /** Shows at once; saves after a pause. `null` puts the defaults back. */
  change: (view: ListViewKey, next: ListViewSettings | null) => void
}

const ListColumnsContext = createContext<ListColumnsContextValue | null>(null)

/** One list's save state: the change waiting to go, and whether one is out. */
type SaveSlot = {
  timer?: ReturnType<typeof setTimeout>
  /** Present while a change waits; `null` is a Reset. */
  next?: ListViewSettings | null
  sending: boolean
}

/**
 * Holds the signed-in person's list layouts for the whole dashboard. The
 * layout reads them on the server, so a list draws with the person's columns
 * on first paint. Changes show at once and save in the background, one save
 * per list at a time, so an older layout can't land after a newer one.
 * `initial` is null when they couldn't be read: lists show their defaults,
 * changes still show, and nothing is saved over the layout we couldn't see.
 */
export function ListColumnsProvider({
  initial,
  children,
}: {
  initial: Record<string, ListViewSettings> | null
  children: ReactNode
}) {
  const [settings, setSettings] = useState<
    Record<string, ListViewSettings | undefined>
  >(initial ?? {})
  const canSave = initial !== null
  const warnedUnsaved = useRef(false)
  const { toast } = useToast()
  const slots = useRef(new Map<ListViewKey, SaveSlot>())

  const slotFor = (view: ListViewKey) => {
    let slot = slots.current.get(view)
    if (!slot) {
      slot = { sending: false }
      slots.current.set(view, slot)
    }
    return slot
  }

  /**
   * Sends the change waiting for `view`, unless a save for it is still out:
   * then it goes when that one returns. `force` (the page closing) sends it
   * now, since a save queued behind another would never leave.
   */
  const flush = (view: ListViewKey, force = false) => {
    const slot = slots.current.get(view)
    if (!slot || slot.next === undefined) return
    clearTimeout(slot.timer)
    slot.timer = undefined
    if (slot.sending && !force) return
    const next = slot.next
    slot.next = undefined
    slot.sending = true
    void saveListView(view, next).then(error => {
      slot.sending = false
      if (error) {
        toast({
          variant: 'destructive',
          title: 'Unable to save your columns',
          description: error,
        })
      }
      // A change made while this one was out goes now.
      if (slot.next !== undefined && slot.timer === undefined) flush(view)
    })
  }

  // Leaving the page (or the tab) saves what's waiting instead of dropping it.
  useEffect(() => {
    const map = slots.current
    const flushAll = () => {
      for (const view of [...map.keys()]) flush(view, true)
    }
    window.addEventListener('pagehide', flushAll)
    return () => {
      window.removeEventListener('pagehide', flushAll)
      flushAll()
    }
    // flush only reads refs and the stable toast.
    // oxlint-disable-next-line react-js/exhaustive-deps -- runs once
  }, [])

  const change = (view: ListViewKey, next: ListViewSettings | null) => {
    setSettings(current => ({ ...current, [view]: next ?? undefined }))
    if (!canSave) {
      if (!warnedUnsaved.current) {
        warnedUnsaved.current = true
        toast({
          variant: 'destructive',
          title: "Your columns won't be saved",
          description:
            "Your saved columns couldn't be loaded. Reload the page to try again.",
        })
      }
      return
    }
    const slot = slotFor(view)
    clearTimeout(slot.timer)
    slot.next = next
    slot.timer = setTimeout(() => {
      slot.timer = undefined
      flush(view)
    }, SAVE_DELAY_MS)
  }

  const value: ListColumnsContextValue = {
    settingsFor: view => settings[view],
    change,
  }

  return <ListColumnsContext value={value}>{children}</ListColumnsContext>
}

export function useListColumnsContext() {
  const context = use(ListColumnsContext)
  if (!context) {
    throw new Error('useListColumns needs a ListColumnsProvider')
  }
  return context
}
