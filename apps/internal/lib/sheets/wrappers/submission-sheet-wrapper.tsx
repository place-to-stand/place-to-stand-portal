'use client'

import { SubmissionDetailSheet } from '@/app/(dashboard)/submissions/_components/submission-detail-sheet'

import { useSheetInit } from './use-sheet-init'
import type { SheetWrapperProps } from './types'

export function SubmissionSheetWrapper({
  value,
  open,
  onRequestClose,
}: SheetWrapperProps) {
  const data = useSheetInit('submission', value)

  if (!data) {
    return null
  }

  return (
    <SubmissionDetailSheet
      // This sheet derives `open` from the record, so clearing it is how the
      // host closes it — the wrapper stays mounted for the exit transition.
      submission={open ? data.submission : null}
      mode={data.submission.deletedAt ? 'archive' : 'active'}
      onOpenChange={next => {
        if (!next) {
          onRequestClose()
        }
      }}
      onRowRemoved={() => {
        // No router.refresh(): the sheet's actions revalidate, so their
        // response already re-renders this page. A second refresh, sent once
        // the sheet has closed, made Next fall back to a full page load,
        // which dropped the archive toast and its Undo.
        onRequestClose()
      }}
    />
  )
}
