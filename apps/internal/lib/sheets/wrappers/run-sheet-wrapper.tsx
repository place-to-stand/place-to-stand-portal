'use client'

import { RunSheet } from '@/components/managed-services/run-sheet'

import { useSheetInit } from './use-sheet-init'
import type { SheetWrapperProps } from './types'

export function RunSheetWrapper({
  value,
  open,
  onRequestClose,
}: SheetWrapperProps) {
  const data = useSheetInit('run', value)

  if (!data) {
    return null
  }

  return (
    <RunSheet
      run={data.run}
      open={open}
      onOpenChange={next => {
        if (!next) {
          onRequestClose()
        }
      }}
    />
  )
}
