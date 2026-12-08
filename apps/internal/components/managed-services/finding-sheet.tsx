'use client'

import { useCallback, useId } from 'react'

import { Separator } from '@placetostand/ui/separator'

import { SaveConflictDialog } from '@/components/sheets/save-conflict-dialog'
import { SheetFormFooter } from '@/components/sheets/sheet-form-footer'
import { SheetFormHeader } from '@/components/sheets/sheet-form-header'
import { SheetNoticeSlot } from '@/components/sheets/sheet-notice-slot'
import { SheetPresence } from '@/components/sheets/sheet-presence'
import { MemoryRecordRow } from '@/components/managed-services/ms-record-rows'
import { EntityList } from '@/components/sheets/entity-list'
import { Form } from '@/components/ui/form'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useSheetFormControls } from '@/lib/hooks/use-sheet-form-controls'
import type { FindingDecisionValues } from '@/lib/managed-services/finding-decision-form'
import type { MsFindingDetail } from '@/lib/managed-services/types'
import type { SheetSaveMode } from '@/lib/sheets/save-mode'

import { FindingDecisionFields } from './finding-decision-fields'
import { FindingTaskSection } from './finding-task-section'
import {
  FindingEvidence,
  FindingHistory,
  FindingSummary,
} from './finding-details'
import { MsFindingStatusBadge } from './ms-badges'
import { MsFindingTitle } from './ms-parts'
import { useFindingSheet } from './use-finding-sheet'

/**
 * A finding: what the runner reported and every run that reported it, plus
 * a person's decision (status, PR, reason), which Save writes.
 */
export function FindingSheet({
  finding,
  open,
  onOpenChange,
  onComplete,
}: {
  finding: MsFindingDetail
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete: () => void
}) {
  const formId = useId()
  const {
    form,
    isSaving,
    handleSheetOpenChange,
    handleSubmit,
    handleLoadTheirs,
    unsavedChangesDialog,
    saveConflict,
  } = useFindingSheet({ open, onOpenChange, onComplete, finding })

  const handleSave = useCallback(
    (mode: SheetSaveMode) => {
      void form.handleSubmit((values: FindingDecisionValues) =>
        handleSubmit(values, mode)
      )()
    },
    [form, handleSubmit]
  )
  const { undo, redo, canUndo, canRedo } = useSheetFormControls({
    form,
    isActive: open,
    canSave: !isSaving,
    onSave: handleSave,
    historyKey: finding.id,
  })

  return (
    <>
      <Sheet open={open} onOpenChange={handleSheetOpenChange}>
        <SheetContent
          hideCloseButton
          columns={1}
          className='flex w-full flex-col gap-0 overflow-hidden p-0'
        >
          <SheetFormHeader
            entity='finding'
            title={<MsFindingTitle finding={finding} />}
            badges={<MsFindingStatusBadge status={finding.status} />}
            presence={
              <SheetPresence
                entity='finding'
                noun='finding'
                recordId={finding.id}
                open={open}
                isDirty={form.formState.isDirty}
                guard={saveConflict}
                onLoadTheirs={handleLoadTheirs}
              />
            }
          />
          <Form {...form}>
            <div className='flex-1 overflow-y-auto'>
              <form
                id={formId}
                onSubmit={event =>
                  void form.handleSubmit((values: FindingDecisionValues) =>
                    handleSubmit(values)
                  )(event)
                }
                className='flex flex-col gap-6 px-6 pt-6 pb-8'
              >
                <SheetNoticeSlot />
                <FindingSummary finding={finding} />
                <Separator />
                <FindingEvidence finding={finding} />
                <Separator />
                <FindingTaskSection finding={finding} disabled={isSaving} />
                <Separator />
                <FindingDecisionFields
                  form={form}
                  finding={finding}
                  disabled={isSaving}
                />
                {finding.memories.length ? (
                  <EntityList title='Memories' isEmpty={false} emptyMessage=''>
                    {finding.memories.map(m => (
                      <MemoryRecordRow key={m.id} memory={m} />
                    ))}
                  </EntityList>
                ) : null}
                <Separator />
                <FindingHistory finding={finding} />
              </form>
            </div>
            <SheetFormFooter
              formId={formId}
              saveLabel={isSaving ? 'Saving...' : 'Save'}
              onSave={handleSave}
              submitDisabled={isSaving}
              submitDisabledReason={null}
              undo={undo}
              redo={redo}
              canUndo={canUndo}
              canRedo={canRedo}
              isEditing
            />
          </Form>
        </SheetContent>
      </Sheet>
      {unsavedChangesDialog}
      <SaveConflictDialog
        guard={saveConflict}
        yours={() => form.getValues()}
        noun='finding'
        onOverwrite={handleSave}
        onLoadTheirs={handleLoadTheirs}
      />
    </>
  )
}
