'use client'

import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'

import type { SheetEntityKey } from './entities'
import { emitSheetRecordSaved } from './record-saved'
import { announceKeptOpenSave } from './save-mode'
import { useOwnCreateSheetId, useSheetParams } from './use-sheet-params'

/** Holds Save off when a create came back without an id. */
const MISSING_ID = '__missing__'

type StayArgs = {
  /** The saved record's id (a create returns the new one). */
  id: string | null | undefined
  /**
   * Make what was just saved the form's clean state, so the sheet no longer
   * reads as dirty (and anything it holds as pending, such as uploads or
   * links, counts as saved). Runs on create too, before the sheet reloads
   * as the new record's sheet.
   */
  rebaseline: () => void
}

/**
 * The "keep open" half of a sheet save (see `SheetSaveMode`). Call `stay`
 * where the sheet would otherwise close after a successful save.
 *
 * - Edit sheet: re-baselines the form, reloads the record (see
 *   `record-saved.ts`) and refreshes the page behind it.
 * - Create sheet: swaps the URL's `new` for the created id, so the sheet
 *   reloads as that record's edit sheet. Until the record arrives,
 *   `isReopening` is true: OR it into the sheet's save-disabled flag, or a
 *   second press would create the record twice.
 */
export function useSaveAndStay(
  entity: SheetEntityKey,
  /** The record the sheet is showing; null on a create sheet. */
  recordId: string | null,
  /** Whether the sheet is open: closing it stops any wait. */
  open: boolean,
  {
    /**
     * Refresh the page behind after an edit. Pass false when the save action
     * revalidates: its response already re-renders the page, and a second
     * refresh racing it makes Next fall back to a full page load.
     */
    refreshPage = true,
  }: { refreshPage?: boolean } = {}
) {
  const router = useRouter()
  const { open: openSheet, swap } = useSheetParams()
  // The create sheet's own param (`new`, `copy-<id>`), which the swap replaces.
  const ownId = useOwnCreateSheetId(entity)
  const [pendingId, setPendingId] = useState<string | null>(null)

  // The created record has arrived, or the sheet closed: done waiting.
  if (pendingId !== null && (recordId === pendingId || !open)) {
    setPendingId(null)
  }

  const stay = useCallback(
    ({ id, rebaseline }: StayArgs) => {
      rebaseline()
      // The sheet stays, so its Save button says "Saved" (no toast).
      announceKeptOpenSave()
      if (recordId) {
        emitSheetRecordSaved(entity, recordId)
        if (refreshPage) router.refresh()
        return
      }
      if (!id) {
        // A create that reported no id can't become its edit sheet. Keep
        // Save off (until the sheet closes) so a second press can't create
        // the record again.
        console.error(`Keep-open save of a new ${entity} returned no id.`)
        setPendingId(MISSING_ID)
        return
      }
      setPendingId(id)
      if (ownId) {
        swap(ownId, id)
      } else {
        // A create sheet with no param of its own (page state): open the
        // record's sheet, as the swap would have.
        openSheet(entity, id)
      }
      router.refresh()
    },
    [entity, openSheet, ownId, recordId, refreshPage, router, swap]
  )

  return {
    stay,
    isReopening: pendingId !== null && pendingId !== recordId,
  }
}
