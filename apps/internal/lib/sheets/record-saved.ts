'use client'

import type { SheetEntityKey } from './entities'

type RecordSaved = { entity: SheetEntityKey; id: string }

/** May return its reload, so `reloadSheetRecord` can wait for it. */
type Listener = (saved: RecordSaved) => void | Promise<unknown>

const listeners = new Set<Listener>()

const notify = (saved: RecordSaved) =>
  [...listeners].map(listener => Promise.resolve(listener(saved)))

/**
 * Announces that a sheet saved a record and stays open on it. Sheets the
 * SheetHost serves hold their record from `/api/sheets/init`, which a
 * `router.refresh()` doesn't reload, so their wrapper listens here and
 * fetches the record again.
 */
export const emitSheetRecordSaved = (entity: SheetEntityKey, id: string) => {
  void Promise.allSettled(notify({ entity, id }))
}

/**
 * Has the open sheets showing this record fetch it again; resolves once
 * their reloads have landed (a failed one keeps what the sheet had).
 */
export const reloadSheetRecord = async (entity: SheetEntityKey, id: string) => {
  await Promise.allSettled(notify({ entity, id }))
}

export const subscribeSheetRecordSaved = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
