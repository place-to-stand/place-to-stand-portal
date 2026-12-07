'use client'

import { useCallback } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { createMemory } from '@/app/(dashboard)/managed-services/actions/create-memory'
import { updateMemory } from '@/app/(dashboard)/managed-services/actions/update-memory'
import { toastLink, useToast } from '@/components/ui/use-toast'
import {
  buildMemoryFormDefaults,
  MEMORY_FORM_FIELDS,
  memoryFormSchema,
  type MemoryFormValues,
} from '@/lib/managed-services/memory-form'
import type { MsMemoryDetail } from '@/lib/managed-services/types'
import type { SheetSaveMode } from '@/lib/sheets/save-mode'
import { useSaveAndStay } from '@/lib/sheets/use-save-and-stay'
import { useSheetLifecycle } from '@/lib/sheets/use-sheet-lifecycle'

/**
 * The memory sheet's form: creates a memory, or edits a saved one (its
 * contract stays). One Save, one write; the result is a toast.
 */
export function useMemorySheet({
  open,
  onOpenChange,
  onComplete,
  memory,
  initialContractId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete: () => void
  memory: MsMemoryDetail | null
  initialContractId?: string
}) {
  const { toast } = useToast()
  const form = useForm<MemoryFormValues>({
    resolver: zodResolver(memoryFormSchema) as Resolver<MemoryFormValues>,
    defaultValues: buildMemoryFormDefaults(initialContractId, memory),
  })

  const resetFormState = useCallback(() => {
    form.reset(buildMemoryFormDefaults(initialContractId, memory))
    form.clearErrors()
  }, [form, initialContractId, memory])

  const { isSaving, startSave, handleSheetOpenChange, unsavedChangesDialog } =
    useSheetLifecycle({
      open,
      onOpenChange,
      isDirty: form.formState.isDirty,
      onReset: resetFormState,
      resetKey: memory?.id ?? null,
      // Memories have no save-conflict guard yet.
      version: null,
    })

  const { stay, isReopening } = useSaveAndStay(
    'memory',
    memory?.id ?? null,
    open
  )

  const handleSubmit = useCallback(
    (values: MemoryFormValues, mode: SheetSaveMode = 'close') => {
      startSave(async () => {
        form.clearErrors()
        try {
          if (memory) {
            const result = await updateMemory({ ...values, id: memory.id })
            for (const field of MEMORY_FORM_FIELDS) {
              const message = result.fieldErrors?.[field]?.[0]
              if (message) form.setError(field, { type: 'server', message })
            }
            if (!result.ok) {
              if (result.error) {
                toast({
                  title: 'Unable to save memory',
                  description: result.error,
                  variant: 'destructive',
                })
              }
              return
            }
            toast({ title: 'Memory saved' })
            form.reset(values)
            if (mode === 'close') onOpenChange(false)
            onComplete()
            return
          }
          const result = await createMemory(values)
          for (const field of MEMORY_FORM_FIELDS) {
            const message = result.fieldErrors?.[field]?.[0]
            if (message) form.setError(field, { type: 'server', message })
          }
          if (!result.id) {
            if (result.error) {
              toast({
                title: 'Unable to create memory',
                description: result.error,
                variant: 'destructive',
              })
            }
            return
          }
          if (mode === 'stay') {
            stay({ id: result.id, rebaseline: () => form.reset(values) })
            return
          }
          toast({
            title: 'Memory created',
            link: toastLink('memory', result.id),
          })
          resetFormState()
          onOpenChange(false)
          onComplete()
        } catch (error) {
          toast({
            title: 'Unable to create memory',
            description:
              error instanceof Error ? error.message : 'Unknown error.',
            variant: 'destructive',
          })
        }
      })
    },
    [
      form,
      memory,
      onComplete,
      onOpenChange,
      resetFormState,
      startSave,
      stay,
      toast,
    ]
  )

  return {
    form,
    isSaving: isSaving || isReopening,
    handleSheetOpenChange,
    handleSubmit,
    unsavedChangesDialog,
  }
}
