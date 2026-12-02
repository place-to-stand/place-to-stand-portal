'use client'

import { useRouter } from 'next/navigation'

import { FindingSheet } from '@/components/managed-services/finding-sheet'

import { useSheetInit } from './use-sheet-init'
import type { SheetWrapperProps } from './types'

export function FindingSheetWrapper({
  value,
  open,
  onRequestClose,
}: SheetWrapperProps) {
  const router = useRouter()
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
      onComplete={() => router.refresh()}
    />
  )
}
