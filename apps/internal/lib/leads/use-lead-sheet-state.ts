'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { useCallback, useEffect, useMemo, useTransition } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'

import { toastLink, useToast } from '@/components/ui/use-toast'
import { useViewerAccess } from '@/components/providers/viewer-access-provider'
import { roleCan } from '@/lib/auth/capabilities'
import { useSheetFormControls } from '@/lib/hooks/use-sheet-form-controls'
import type { SheetSaveMode } from '@/lib/sheets/save-mode'
import { useDraftsBeforeClose } from '@/lib/sheets/use-drafts-before-close'
import { useSaveAndStay } from '@/lib/sheets/use-save-and-stay'
import { useUnsavedChangesWarning } from '@/lib/hooks/use-unsaved-changes-warning'
import { archiveLead, saveLead } from '@/app/(dashboard)/leads/actions'
import { getSubmitLabel } from '@/lib/forms/form-controls'
import {
  LEAD_WON_NEEDS_COMPANY_MESSAGE,
  breaksWonNeedsCompany,
} from '@/lib/leads/won-rule'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'
import { setSheetSectionTarget } from '@/lib/sheets/sheet-section-target'
import { useLeadFormSeed } from '@/lib/leads/use-lead-form-seed'
import { useReloadSheetRecord } from '@/lib/sheets/use-reload-sheet-record'
import {
  leadFormSchema,
  type LeadFormValues,
  type LeadSheetProps,
} from '@/app/(dashboard)/leads/_components/lead-sheet/types'

export function useLeadSheetState({
  open,
  onOpenChange,
  lead,
  duplicateOf,
  initialStatus,
  initialCompanyError,
  onSuccess,
  onCreated,
  initialValues,
}: Omit<LeadSheetProps, 'assignees' | 'canManage'>) {
  const { open: openSheet } = useSheetParams()
  const isEditing = Boolean(lead)
  const [isSaving, startSaveTransition] = useTransition()
  const [isArchiving, startArchiveTransition] = useTransition()
  // Making a client is billing, so it's admin-only (`leads.convert`); it
  // happens on the lead's company (its billing, on the company sheet).
  const { role, userId } = useViewerAccess()
  const canConvert =
    roleCan(role, 'leads.convert') &&
    lead?.status === 'CLOSED_WON' &&
    !lead?.convertedToClientId &&
    Boolean(lead?.companyId)
  // Winning a lead opens its company's sheet on billing next, for whoever can
  // make it a client there.
  const canManageClients = roleCan(role, 'clients.manage')
  const { toast } = useToast()
  const archivedToast = useArchivedToast()

  // A duplicate starts from its source's values; it is still a new lead.
  const source = lead ?? duplicateOf ?? null
  const defaultValues = useMemo<LeadFormValues>(
    () => ({
      contact: source?.contactId
        ? {
            id: source.contactId,
            name: source.contactName,
            email: source.contactEmail ?? null,
            phone: source.contactPhone ?? null,
          }
        : null,
      company: source?.companyId
        ? { id: source.companyId, name: source.companyName ?? '' }
        : null,
      sourceType: source?.sourceType ?? null,
      // Detail goes with a source; without one it loads (and saves) blank.
      sourceDetail: source?.sourceType ? (source.sourceDetail ?? '') : '',
      // A copy is a new opportunity: it starts at the first stage.
      status: lead?.status ?? initialStatus ?? 'NEW_OPPORTUNITIES',
      // A new lead starts assigned to you, like a new task.
      assigneeId: source ? (source.assigneeId ?? null) : userId,
      notes: source?.notesHtml ?? initialValues?.notes ?? '',
    }),
    [lead, source, initialStatus, initialValues, userId]
  )

  const form = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues,
  })

  const { saveConflict, reloadFromRecord } = useLeadFormSeed({
    form,
    open,
    lead,
    duplicateOf,
    initialStatus,
    defaultValues,
  })

  // Shown after the reset above, which clears errors: e.g. the board refused
  // a Won drag because the lead has no company.
  useEffect(() => {
    if (open && initialCompanyError) {
      form.setError('company', { message: initialCompanyError })
    }
  }, [form, initialCompanyError, open])

  const selectedSourceType = useWatch({
    control: form.control,
    name: 'sourceType',
  })

  const { stay, isReopening } = useSaveAndStay('lead', lead?.id ?? null, open)
  const submitDisabled = isSaving || isArchiving || isReopening
  const historyKey = lead?.id ?? 'lead:new'

  const submitForm = useCallback(
    (values: LeadFormValues, mode: SheetSaveMode = 'close') => {
      // Won needs a company. Say so on the field before asking
      // the server, which enforces the same rule.
      const existingWonState = lead
        ? { status: lead.status, companyId: lead.companyId }
        : null
      if (
        breaksWonNeedsCompany(
          { status: values.status, companyId: values.company?.id },
          existingWonState
        )
      ) {
        form.setError('company', { message: LEAD_WON_NEEDS_COMPANY_MESSAGE })
        return
      }

      startSaveTransition(async () => {
        const { company, contact, ...fields } = values
        const result = await saveLead({
          id: lead?.id,
          ...fields,
          // The lead links to this contact and reads its details from it.
          contactId: contact?.id,
          contactName: contact?.name ?? '',
          contactEmail: contact?.email ?? null,
          contactPhone: contact?.phone ?? null,
          companyId: company?.id ?? null,
          companyName: company?.name ?? null,
          expectedUpdatedAt: lead?.id ? saveConflict.expected() : undefined,
        })

        if (saveConflict.catchConflict(result, mode)) return
        if (!result.success) {
          if (result.error === LEAD_WON_NEEDS_COMPANY_MESSAGE) {
            form.setError('company', { message: result.error })
          }
          toast({
            variant: 'destructive',
            title: 'Unable to save lead',
            description: result.error ?? 'Please try again.',
            link: toastLink('lead', lead?.id),
          })
          return
        }

        saveConflict.saved(result.updatedAt)
        const rebaseline = () => form.reset(values) // saved = clean state
        if (mode === 'stay') {
          stay({ id: result.leadId ?? lead?.id, rebaseline })
          return
        }

        toast({
          title: isEditing ? 'Lead saved' : 'Lead created',
          description: contact?.name || undefined,
          link: toastLink('lead', result.leadId ?? lead?.id),
        })
        rebaseline()
        // Success first: the board then knows this close follows a save.
        onSuccess()
        onOpenChange(false)
        if (!isEditing && result.leadId) {
          onCreated?.(result.leadId)
        }

        // Just won: billing the company is the next step, so open its
        // billing where we are, in place of the lead sheet that just
        // closed (`open` reads the URL after that close).
        const justWon =
          values.status === 'CLOSED_WON' && lead?.status !== 'CLOSED_WON'
        if (justWon && company && canManageClients) {
          setSheetSectionTarget('company', company.id, 'billing')
          openSheet('company', company.id)
        }
      })
    },
    [
      canManageClients,
      form,
      isEditing,
      lead,
      onOpenChange,
      onSuccess,
      onCreated,
      openSheet,
      stay,
      saveConflict,
      toast,
    ]
  )

  const handleFormSubmit = useDraftsBeforeClose(submitForm)

  const handleSave = useCallback(
    (mode: SheetSaveMode) => {
      // Reports its own result; validation errors stay on fields.
      void form.handleSubmit(values => handleFormSubmit(values, mode))()
    },
    [form, handleFormSubmit]
  )

  const { undo, redo, canUndo, canRedo } = useSheetFormControls<LeadFormValues>(
    {
      form,
      isActive: open,
      canSave: !submitDisabled,
      onSave: handleSave,
      historyKey,
    }
  )

  const saveLabel = useMemo(
    () =>
      getSubmitLabel({
        isSaving: isSaving || isReopening,
        isEditing,
        createLabel: 'Create lead',
      }),
    [isEditing, isReopening, isSaving]
  )

  const submitDisabledReason =
    isSaving || isReopening
      ? 'Saving lead...'
      : isArchiving
        ? 'Archiving lead...'
        : null

  const archiveDisabledReason = isSaving
    ? 'Finish saving before archiving.'
    : isArchiving
      ? 'Archiving lead...'
      : null

  // Drop the edits and re-seed from the lead as it is now.
  const reloadRecord = useReloadSheetRecord('lead', lead?.id ?? null)
  const handleLoadTheirs = useCallback(() => {
    reloadFromRecord()
    reloadRecord()
  }, [reloadFromRecord, reloadRecord])

  const handleArchive = useCallback(() => {
    if (!lead) return

    // Close first, so the URL no longer names the lead when the archive
    // request goes out. The action re-renders the page for that URL, and a
    // `?lead=` pointing at an archived lead redirects to the Archive tab and
    // opens it again there. A failure says so, with a link back to it.
    const leadId = lead.id
    onSuccess()
    onOpenChange(false)

    startArchiveTransition(async () => {
      const result = await archiveLead({ leadId })

      if (!result.success) {
        toast({
          variant: 'destructive',
          title: 'Unable to archive lead',
          description: result.error ?? 'Please try again.',
          link: toastLink('lead', leadId),
        })
        return
      }

      archivedToast({
        entity: 'lead',
        ids: [leadId],
        name: lead.contactName ?? undefined,
        restoredLink: 'lead',
        title: 'Lead archived',
        description: 'The lead has been archived and removed from the board.',
        link: toastLink('lead', leadId, { archived: true }),
      })
    })
  }, [archivedToast, lead, onOpenChange, onSuccess, toast])

  const { requestConfirmation: confirmDiscard, dialog: unsavedChangesDialog } =
    useUnsavedChangesWarning({
      isDirty: form.formState.isDirty,
      title: 'Discard lead changes?',
      description:
        'You have unsaved updates for this lead. Continue without saving?',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
    })

  const handleSheetOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        onOpenChange(true)
        return
      }
      confirmDiscard(() => {
        onOpenChange(false)
      })
    },
    [onOpenChange, confirmDiscard]
  )

  return {
    form,
    isEditing,
    isSaving,
    isArchiving,
    canConvert,
    selectedSourceType,
    submitDisabled,
    submitDisabledReason,
    archiveDisabledReason,
    saveLabel,
    undo,
    redo,
    canUndo,
    canRedo,
    unsavedChangesDialog,
    confirmDiscard,
    saveConflict,
    handleLoadTheirs,
    handleFormSubmit,
    handleSave,
    handleArchive,
    handleSheetOpenChange,
  }
}
