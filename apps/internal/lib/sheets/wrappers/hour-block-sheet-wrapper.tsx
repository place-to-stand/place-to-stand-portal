'use client'

import { HourBlockSheet } from '@/app/(dashboard)/hour-blocks/hour-block-sheet'

import { parseDuplicateSourceId } from '../entities'
import { useSheetInit } from './use-sheet-init'
import type { SheetWrapperProps } from './types'

export function HourBlockSheetWrapper({
  value,
  open,
  onRequestClose,
}: SheetWrapperProps) {
  // A duplicate loads its source block and opens it as a new one.
  const sourceId = parseDuplicateSourceId(value)
  const data = useSheetInit('hour-block', sourceId ?? value)

  if (!data) {
    return null
  }

  return (
    <HourBlockSheet
      open={open}
      onOpenChange={next => {
        if (!next) {
          onRequestClose()
        }
      }}
      onComplete={() => {
        // No router.refresh(): the sheet's actions revalidate, so their
        // response already re-renders this page. A second refresh, sent once
        // the sheet has closed, made Next fall back to a full page load,
        // which dropped the archive toast and its Undo.
        onRequestClose()
      }}
      hourBlock={sourceId ? null : data.hourBlock}
      duplicateOf={sourceId ? data.hourBlock : null}
      clients={data.clients}
    />
  )
}
