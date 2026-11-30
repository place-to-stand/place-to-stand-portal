'use client'

import type { ReactNode } from 'react'

type LeadSheetDialogsProps = {
  // Unsaved changes dialog
  unsavedChangesDialog: ReactNode
}

export function LeadSheetDialogs({
  unsavedChangesDialog,
}: LeadSheetDialogsProps) {
  return <>{unsavedChangesDialog}</>
}
