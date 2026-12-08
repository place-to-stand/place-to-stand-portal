'use client'

import { FindingSheet } from '@/components/managed-services/finding-sheet'

import { useSheetInit } from './use-sheet-init'
import type { SheetWrapperProps } from './types'

export function FindingSheetWrapper({
  value,
  open,
  onRequestClose,
}: SheetWrapperProps) {
  const data = useSheetInit('finding', value)

  if (!data) {
    return null
  }

  return (
    <FindingSheet
      finding={data.finding}
      open={open}
      onOpenChange={next => {
        if (!next) {
          onRequestClose()
        }
      }}
      onComplete={() => {
        // No router.refresh(): the save action revalidates, so its response
        // already re-renders the page. A second refresh racing it made Next
        // fall back to a full page load, closing a run report underneath.
        // That report keeps its lists until its Refresh.
      }}
    />
  )
}
