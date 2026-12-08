'use client'

import { useCallback } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { saveFindingDecision } from '@/app/(dashboard)/managed-services/actions/save-finding-decision'
import { toastLink, useToast } from '@/components/ui/use-toast'
import {
  buildFindingDecisionDefaults,
  FINDING_DECISION_FIELDS,
  findingDecisionSchema,
  type FindingDecisionValues,
} from '@/lib/managed-services/finding-decision-form'
import { emitFindingDecided } from '@/lib/managed-services/finding-decided'
import type { MsFindingDetail } from '@/lib/managed-services/types'
import type { SheetSaveMode } from '@/lib/sheets/save-mode'
import { useReloadSheetRecord } from '@/lib/sheets/use-reload-sheet-record'
import { useSaveAndStay } from '@/lib/sheets/use-save-and-stay'
import { useSheetLifecycle } from '@/lib/sheets/use-sheet-lifecycle'

/**
 * The finding sheet's form: a person's decision (status, PR, note). One
 * Save, one transaction, refused if the finding changed since it loaded.
 */
export function useFindingSheet({
  open,
  onOpenChange,
  onComplete,
  finding,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete: () => void
  finding: MsFindingDetail
}) {
  const { toast } = useToast()
  const form = useForm<FindingDecisionValues>({
    resolver: zodResolver(
      findingDecisionSchema
    ) as Resolver<FindingDecisionValues>,
    defaultValues: buildFindingDecisionDefaults(finding),
  })

  const resetFormState = useCallback(() => {
    form.reset(buildFindingDecisionDefaults(finding))
    form.clearErrors()
  }, [finding, form])

  const {
    isSaving,
    startSave,
    handleSheetOpenChange,
    unsavedChangesDialog,
    saveConflict,
  } = useSheetLifecycle({
    open,
    onOpenChange,
    isDirty: form.formState.isDirty,
    onReset: resetFormState,
    resetKey: finding.id,
    version: finding.updatedAt,
  })
  const reloadRecord = useReloadSheetRecord('finding', finding.id)
  const handleLoadTheirs = useCallback(() => {
    resetFormState()
    reloadRecord()
  }, [reloadRecord, resetFormState])

  // No page refresh: the save action revalidates, and a second refresh
  // racing it makes Next fall back to a full page load.
  const { stay, isReopening } = useSaveAndStay('finding', finding.id, open, {
    refreshPage: false,
  })

  const handleSubmit = useCallback(
    (values: FindingDecisionValues, mode: SheetSaveMode = 'close') => {
      startSave(async () => {
        form.clearErrors()
        const failed = (description: string) =>
          toast({
            title: 'Unable to save finding',
            description,
            variant: 'destructive',
            link: toastLink('finding', finding.id),
          })
        try {
          const result = await saveFindingDecision({
            ...values,
            id: finding.id,
            expectedUpdatedAt: saveConflict.expected(),
          })
          for (const field of FINDING_DECISION_FIELDS) {
            const message = result.fieldErrors?.[field]?.[0]
            if (message) form.setError(field, { type: 'server', message })
          }
          if (saveConflict.catchConflict(result, mode)) return
          if (result.error) {
            failed(result.error)
            return
          }
          saveConflict.saved(result.updatedAt)
          // An open run report marks the row; it reloads on its Refresh.
          emitFindingDecided({ id: finding.id, status: values.status })
          if (mode === 'stay') {
            stay({ id: finding.id, rebaseline: () => form.reset(values) })
            return
          }
          toast({
            title: 'Finding saved',
            link: toastLink('finding', finding.id),
          })
          // Saved, so no longer dirty: the sheet stays mounted while it
          // animates out, and must not warn about leaving.
          form.reset(values)
          onOpenChange(false)
          onComplete()
        } catch (error) {
          failed(error instanceof Error ? error.message : 'Unknown error.')
        }
      })
    },
    [
      finding.id,
      form,
      onComplete,
      onOpenChange,
      saveConflict,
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
    handleLoadTheirs,
    unsavedChangesDialog,
    saveConflict,
  }
}
