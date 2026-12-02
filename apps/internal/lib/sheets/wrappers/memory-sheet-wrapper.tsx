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
  // A contract's Memory tab passes its id along.
  const initialContractId = useCreatePrefill(value, aux, [
    'memoryContractId',
  ] as const).memoryContractId

  if (!data) {
    return null
  }

  return (
    <MemorySheet
      memory={data.memory}
      clients={data.clients}
      initialContractId={initialContractId}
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
