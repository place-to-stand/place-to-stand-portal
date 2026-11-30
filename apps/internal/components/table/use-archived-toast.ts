'use client'

import { useCallback } from 'react'
import { useRouter } from 'next/navigation'

import { bulkSetArchived } from '@/app/(dashboard)/_actions/bulk-archive'
import {
  toast,
  toastLink,
  type ToastLink,
  type ToastVariant,
} from '@/components/ui/toast'
import {
  BULK_ARCHIVE_ENTITIES,
  type BulkArchiveEntity,
} from '@/lib/bulk/archive-entities'
import type { SheetEntityKey } from '@/lib/sheets/entities'

import { runInChunks } from '@/lib/bulk/run-in-chunks'

import { describeBulkResult } from './bulk-select/bulk-result-toast'

/** Long enough to read the toast and reach Undo; other toasts stay 4s. */
export const UNDO_TOAST_DURATION = 8000

export type ArchivedToastOptions = {
  /** The list the records were archived from (its restore runs on Undo). */
  entity: BulkArchiveEntity
  /** The records archived: one from a row, card or sheet; many from the bulk bar. */
  ids: string[]
  /** "Task archived", "12 tasks archived". */
  title: string
  /** The record's name, for one record; refused rows, for many. */
  description?: string
  /** `warning` when some rows were refused (the rest still undo). */
  variant?: ToastVariant
  /** The record's link after the archive (`toastLink(..., { archived: true })`). */
  link?: ToastLink
  /** The record's name, for the "restored" toast after Undo. */
  name?: string
  /** The sheet to link once restored; leave out when the record has none. */
  restoredLink?: SheetEntityKey
  /** Runs after Undo restored them, before the page refreshes. */
  onRestored?: () => void
}

/**
 * The toast after an archive, with Undo. Undo runs the list's own restore
 * (the Archive tab's, through `bulkSetArchived`), so every rule and activity
 * entry matches a restore by hand; then the page refreshes and a second
 * toast says what came back.
 */
export function useArchivedToast() {
  const router = useRouter()

  return useCallback(
    ({
      entity,
      ids,
      title,
      description,
      variant,
      link,
      name,
      restoredLink,
      onRestored,
    }: ArchivedToastOptions) => {
      const words = BULK_ARCHIVE_ENTITIES[entity]
      const undo = async () => {
        // Chunked like the bulk bar, so a long selection never times out.
        const result = await runInChunks(ids, selection =>
          bulkSetArchived({ entity, archive: false, selection })
        )
        if (ids.length === 1) {
          const failure = result.error ?? result.failed[0]?.error
          const restoredId = ids[0]
          toast(
            failure
              ? {
                  variant: 'destructive',
                  title: `Unable to restore ${words.singular}`,
                  description: failure,
                }
              : {
                  title: `${capitalise(words.singular)} restored`,
                  description: name,
                  link: restoredLink
                    ? toastLink(restoredLink, restoredId)
                    : undefined,
                }
          )
          // e.g. a time log restored into a closed month.
          for (const warning of result.warnings) {
            toast({
              title: 'Closed month',
              description: warning,
              variant: 'warning',
            })
          }
        } else {
          describeBulkResult({
            result,
            entity,
            verb: { verb: 'restore', past: 'restored' },
          }).forEach(message => toast(message))
        }
        if (result.done > 0) onRestored?.()
        router.refresh()
      }

      toast({
        title,
        description,
        variant,
        link,
        // A consequence in the description keeps the name on the link.
        linkName: name && name !== description ? name : undefined,
        ...(ids.length > 0
          ? {
              duration: UNDO_TOAST_DURATION,
              action: { label: 'Undo', onClick: () => void undo() },
            }
          : {}),
      })
    },
    [router]
  )
}

function capitalise(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1)
}
