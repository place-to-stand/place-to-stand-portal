'use client'

import { useRouter } from 'next/navigation'

import { MemorySheet } from '@/components/managed-services/memory-sheet'

import { useCreatePrefill } from './use-create-prefill'
import { useSheetInit } from './use-sheet-init'
import type { SheetWrapperProps } from './types'

export function MemorySheetWrapper({
  value,
  open,
  aux,
  onRequestClose,
}: SheetWrapperProps) {
  const router = useRouter()
  const data = useSheetInit('memory', value)
  // A client's Memory tab passes its id along.
  const initialCompanyId = useCreatePrefill(value, aux, [
    'memoryCompanyId',
  ] as const).memoryCompanyId

  if (!data) {
    return null
  }

  return (
    <MemorySheet
      memory={data.memory}
      clients={data.clients}
      initialCompanyId={initialCompanyId}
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
