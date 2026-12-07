'use client'

import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { saveListView } from '@/app/(dashboard)/_actions/save-list-view'
import { useToast } from '@/components/ui/use-toast'
import type { ListViewKey, ListViewSettings } from '@/lib/list-columns/columns'

/** Wait after the last change before saving, so a run of clicks saves once. */
const SAVE_DELAY_MS = 600

type ListColumnsContextValue = {
  settingsFor: (view: ListViewKey) => ListViewSettings | undefined
  /** Shows at once; saves after a pause. `null` puts the defaults back. */
  change: (view: ListViewKey, next: ListViewSettings | null) => void
}

const ListColumnsContext = createContext<ListColumnsContextValue | null>(null)

/**
 * Holds the signed-in person's list layouts for the whole dashboard. The
 * layout reads them on the server, so a list draws with the person's columns
 * on first paint. Changes show at once and save in the background.
 */
export function ListColumnsProvider({
  initial,
  children,
}: {
  initial: Record<string, ListViewSettings>
  children: ReactNode
}) {
  const [settings, setSettings] =
    useState<Record<string, ListViewSettings | undefined>>(initial)
  const { toast } = useToast()
  const pending = useRef(
    new Map<
      ListViewKey,
      { timer: ReturnType<typeof setTimeout>; next: ListViewSettings | null }
    >()
  )

  const flush = (view: ListViewKey) => {
    const entry = pending.current.get(view)
    if (!entry) return
    clearTimeout(entry.timer)
    pending.current.delete(view)
    void saveListView(view, entry.next).then(result => {
      if (!result.ok) {
        toast({
          variant: 'destructive',
          title: 'Unable to save your columns',
          description: result.error,
        })
      }
    })
  }

  // Leaving the page (or the tab) saves what's waiting instead of dropping it.
  useEffect(() => {
    const map = pending.current
    const flushAll = () => {
      for (const view of [...map.keys()]) flush(view)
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
    const previous = pending.current.get(view)
    if (previous) clearTimeout(previous.timer)
    pending.current.set(view, {
      next,
      timer: setTimeout(() => flush(view), SAVE_DELAY_MS),
    })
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
