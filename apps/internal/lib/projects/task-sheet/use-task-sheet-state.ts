'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { useCallback, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import type { UseFormReturn } from 'react-hook-form'

import type {
  DbUser,
  ProjectWithRelations,
  TaskLeadOption,
  TaskWithRelations,
} from '@/lib/types'
import type { BoardColumnId } from '@/lib/projects/board/board-constants'
import { useUnsavedChangesWarning } from '@/lib/hooks/use-unsaved-changes-warning'
import type { SheetSaveMode } from '@/lib/sheets/save-mode'
import { useDraftsBeforeClose } from '@/lib/sheets/use-drafts-before-close'
import { useReloadSheetRecord } from '@/lib/sheets/use-reload-sheet-record'
import type { SaveConflictGuard } from '@/lib/sheets/save-conflict/use-save-conflict'
import { useSaveAndStay } from '@/lib/sheets/use-save-and-stay'
import { useSheetLifecycle } from '@/lib/sheets/use-sheet-lifecycle'
import { toastLink, useToast } from '@/components/ui/use-toast'

import { removeTask, saveTask } from '@/app/(dashboard)/projects/actions'
import {
  ACCEPTED_TASK_ATTACHMENT_MIME_TYPES,
  MAX_TASK_ATTACHMENT_FILE_SIZE,
} from '@/lib/storage/task-attachment-constants'

import {
  TASK_STATUSES,
  UNASSIGNED_ASSIGNEE_VALUE,
} from './task-sheet-constants'
import {
  buildAssigneeItems,
  buildProjectItems,
  getDisabledReason,
  normalizeRichTextContent,
} from './task-sheet-utils'
import type { ProjectSelectionItems } from './task-sheet-utils'
import { buildTaskHomeOptions } from './task-home-options'
import type { TaskSheetFormValues } from './task-sheet-schema'
import { useTaskSheetForm } from './hooks/use-task-sheet-form'
import {
  useTaskAttachments,
  type AttachmentItem,
  type UseTaskAttachmentsReturn,
} from './hooks/use-task-attachments'

export type { AttachmentItem } from './hooks/use-task-attachments'

type UseTaskSheetStateArgs = {
  open: boolean
  onOpenChange: (open: boolean) => void
  task?: TaskWithRelations
  /** Create a new task filled in from this one (Duplicate). */
  duplicateOf?: TaskWithRelations
  canManage: boolean
  admins: DbUser[]
  defaultStatus: BoardColumnId
  defaultDueOn: string | null
  projects: ProjectWithRelations[]
  projectSelectionProjects?: ProjectWithRelations[]
  defaultProjectId: string | null
  defaultAssigneeId: string | null
  defaultLeadId: string | null
  currentUserId: string
  /** Leads the "Project or lead" field offers; null without lead tasks. */
  leads: TaskLeadOption[] | null
  /** List leads above projects in that field (`LEADS_FIRST_ROLES`). */
  leadsFirst: boolean
}

type UseTaskSheetStateReturn = {
  form: UseFormReturn<TaskSheetFormValues>
  /** Field edits or staged attachments not yet saved. */
  hasUnsavedChanges: boolean
  isPending: boolean
  assigneeItems: ReturnType<typeof buildAssigneeItems>
  homeItems: ProjectSelectionItems['items']
  homeGroups: ProjectSelectionItems['groups']
  sheetTitle: string
  projectName: string | null
  deleteDisabled: boolean
  deleteDisabledReason: string | null
  submitDisabled: boolean
  submitDisabledReason: string | null
  unsavedChangesDialog: ReturnType<typeof useUnsavedChangesWarning>['dialog']
  confirmDiscard: (next: () => void) => void
  saveConflict: SaveConflictGuard
  handleLoadTheirs: () => void
  handleSheetOpenChange: (next: boolean) => void
  handleFormSubmit: (values: TaskSheetFormValues, mode?: SheetSaveMode) => void
  handleRequestDelete: () => void
  resolveDisabledReason: (disabled: boolean) => string | null
  editorKey: string
  taskStatuses: typeof TASK_STATUSES
  attachments: AttachmentItem[]
  handleAttachmentUpload: (files: FileList | File[]) => void
  handleAttachmentRemove: (key: string) => void
  handleAttachmentUndoRemove: (key: string) => void
  isUploadingAttachments: boolean
  acceptedAttachmentTypes: readonly string[]
  maxAttachmentSize: number
  attachmentsDisabledReason: string | null
  attachmentsHistory: UseTaskAttachmentsReturn['attachmentsHistory']
}

export const useTaskSheetState = ({
  open,
  onOpenChange,
  task,
  duplicateOf,
  canManage,
  admins,
  defaultStatus,
  defaultDueOn,
  projects,
  projectSelectionProjects,
  defaultProjectId,
  defaultAssigneeId,
  defaultLeadId,
  currentUserId,
  leads,
  leadsFirst,
}: UseTaskSheetStateArgs): UseTaskSheetStateReturn => {
  const router = useRouter()
  const { toast } = useToast()
  const archivedToast = useArchivedToast()
  // Synchronous in-flight lock: `isPending` is render state, so two submits
  // in the same render window both observe it as false. This ref is checked
  // and set before the transition starts.
  const submitLockRef = useRef(false)

  const selectionProjects = projectSelectionProjects ?? projects

  const projectLookup = useMemo(() => {
    return new Map(selectionProjects.map(project => [project.id, project]))
  }, [selectionProjects])

  const { form, defaultValues, sheetTitle, editorKey } = useTaskSheetForm({
    task,
    duplicateOf,
    defaultStatus,
    defaultDueOn,
    defaultProjectId,
    defaultAssigneeId,
    defaultLeadId,
  })
  const {
    attachmentItems,
    attachmentsDirty,
    isUploading,
    handleAttachmentUpload,
    handleAttachmentRemove,
    handleAttachmentUndoRemove,
    resetAttachmentsState,
    buildSubmissionPayload,
    attachmentsHistory,
  } = useTaskAttachments({
    task,
    canManage,
    toast,
  })

  const resetFormState = useCallback(
    (options?: { preservePending?: boolean }) => {
      form.reset(defaultValues)
      resetAttachmentsState(options)
    },
    [defaultValues, form, resetAttachmentsState]
  )

  // `resetKey` carries the re-baseline rule: reset on open, and when the task
  // CHANGES while open (create→edit arrival, switching tasks) — never on a
  // same-id prop identity change (e.g. the router.refresh() a time-log save
  // triggers), which would wipe unsaved task-form edits.
  // Field edits or staged attachments: either is work a reload would lose.
  const hasUnsavedChanges = form.formState.isDirty || attachmentsDirty
  const {
    isSaving: isPending,
    startSave,
    handleSheetOpenChange,
    unsavedChangesDialog,
    confirmDiscard,
    saveConflict,
  } = useSheetLifecycle({
    open,
    onOpenChange,
    isDirty: hasUnsavedChanges,
    onReset: resetFormState,
    resetKey: task?.id ?? (duplicateOf ? `copy-${duplicateOf.id}` : null),
    version: task?.updated_at ?? null,
  })
  const reloadRecord = useReloadSheetRecord('task', task?.id ?? null)
  // Drop the edits; the lifecycle re-seeds when the newer task lands.
  const handleLoadTheirs = useCallback(() => {
    resetFormState()
    reloadRecord()
  }, [reloadRecord, resetFormState])

  const { stay, isReopening } = useSaveAndStay('task', task?.id ?? null, open)

  const submitForm = useCallback(
    (values: TaskSheetFormValues, mode: SheetSaveMode = 'close') => {
      if (!canManage || submitLockRef.current) {
        return
      }

      submitLockRef.current = true

      startSave(async () => {
        try {
          const normalizedDescription = normalizeRichTextContent(
            values.description ?? null
          )
          const attachmentsPayload = buildSubmissionPayload()
          const result = await saveTask({
            id: task?.id,
            projectId: values.projectId ?? null,
            leadId: values.leadId ?? null,
            title: values.title.trim(),
            description: normalizedDescription,
            status: values.status,
            dueOn: values.dueOn ? values.dueOn : null,
            assigneeIds: values.assigneeId ? [values.assigneeId] : [],
            attachments: attachmentsPayload,
            expectedUpdatedAt: task ? saveConflict.expected() : undefined,
          })

          if (saveConflict.catchConflict(result, mode)) return
          // All or nothing: an error means nothing was written, so the sheet
          // stays open with the user's edits for another try.
          if (result.error !== undefined) {
            toast({
              title: task ? 'Unable to save task' : 'Unable to create task',
              description: result.error,
              variant: 'destructive',
              link: toastLink('task', task?.id),
            })
            return
          }

          saveConflict.saved(result.updatedAt)
          // Keep open: no toast; stay() makes its Save button say "Saved".
          if (mode === 'close') {
            toast({
              title: task ? 'Task saved' : 'Task created',
              description: values.title.trim(),
              link: toastLink('task', result.taskId),
            })
          }

          if (mode === 'stay') {
            stay({
              id: result.taskId,
              rebaseline: () => {
                form.reset(values)
                // Uploads are claimed now; reload the saved list.
                resetAttachmentsState({ preservePending: true })
              },
            })
            return
          }

          resetFormState({ preservePending: true })
          onOpenChange(false)
          router.refresh()
        } finally {
          submitLockRef.current = false
        }
      })
    },
    [
      buildSubmissionPayload,
      canManage,
      form,
      onOpenChange,
      resetAttachmentsState,
      router,
      startSave,
      resetFormState,
      saveConflict,
      stay,
      task,
      toast,
    ]
  )

  const handleRequestDelete = useCallback(() => {
    if (!task?.id || !canManage || isPending) {
      return
    }
    // Close first, so the URL no longer names the task when the archive
    // request goes out. The action re-renders the page for that URL, and a
    // link to an archived task sends the page to the Archive tab (or reloads
    // it, losing this toast and its Undo). A failure says so, with a link
    // back to it.
    // Closing drops unsaved edits even if the archive is refused, so
    // edits ask to be discarded first.
    confirmDiscard(() => {
      resetFormState()
      onOpenChange(false)
      startSave(async () => {
        const result = await removeTask({ taskId: task.id })

        if (result.error) {
          toast({
            title: 'Unable to delete task',
            description: result.error,
            variant: 'destructive',
            link: toastLink('task', task.id),
          })
          return
        }

        archivedToast({
          entity: 'task',
          ids: [task.id],
          name: task.title,
          restoredLink: 'task',
          title: 'Task archived',
          description: 'The task has been removed from the board.',
          link: toastLink('task', task.id, { archived: true }),
        })

        router.refresh()
      })
    })
  }, [
    confirmDiscard,
    archivedToast,
    canManage,
    isPending,
    onOpenChange,
    resetFormState,
    router,
    startSave,
    task,
    toast,
  ])

  const attachmentsDisabledReason = getDisabledReason(
    !canManage || isPending,
    canManage,
    isPending
  )

  const resolveDisabledReason = useCallback(
    (disabled: boolean) => getDisabledReason(disabled, canManage, isPending),
    [canManage, isPending]
  )

  const deleteDisabled = isPending || !canManage
  const deleteDisabledReason = resolveDisabledReason(deleteDisabled)
  const submitDisabled = isPending || isReopening || !canManage || isUploading
  const submitDisabledReason = isUploading
    ? 'Please wait for uploads to finish.'
    : resolveDisabledReason(submitDisabled)

  const selectedProjectId = form.watch('projectId') ?? ''
  const selectedProject = selectedProjectId
    ? projectLookup.get(selectedProjectId)
    : null
  const { items: homeItems, groups: homeGroups } = useMemo(
    () =>
      buildTaskHomeOptions({
        projectGroups: buildProjectItems({
          projects: selectionProjects,
          currentUserId,
        }).groups,
        leads,
        currentLead: task?.lead ?? null,
        leadsFirst,
      }),
    [currentUserId, leads, leadsFirst, selectionProjects, task?.lead]
  )
  const watchedAssigneeId = form.watch('assigneeId') ?? null
  const assigneeItems = useMemo(
    () =>
      // No "Unassigned" row: the picker's clear button unassigns.
      buildAssigneeItems({
        admins,
        members: selectedProject?.members ?? [],
        currentAssigneeId: watchedAssigneeId,
      }).filter(item => item.value !== UNASSIGNED_ASSIGNEE_VALUE),
    [admins, selectedProject, watchedAssigneeId]
  )
  const projectName = selectedProject?.name ?? null

  const handleFormSubmit = useDraftsBeforeClose(submitForm)

  return {
    form,
    hasUnsavedChanges,
    isPending,
    assigneeItems,
    homeItems,
    homeGroups,
    sheetTitle,
    projectName,
    deleteDisabled,
    deleteDisabledReason,
    submitDisabled,
    submitDisabledReason,
    unsavedChangesDialog,
    confirmDiscard,
    saveConflict,
    handleLoadTheirs,
    handleSheetOpenChange,
    handleFormSubmit,
    handleRequestDelete,
    resolveDisabledReason,
    editorKey,
    taskStatuses: TASK_STATUSES,
    attachments: attachmentItems,
    handleAttachmentUpload,
    handleAttachmentRemove,
    handleAttachmentUndoRemove,
    isUploadingAttachments: isUploading,
    acceptedAttachmentTypes: ACCEPTED_TASK_ATTACHMENT_MIME_TYPES,
    maxAttachmentSize: MAX_TASK_ATTACHMENT_FILE_SIZE,
    attachmentsDisabledReason,
    attachmentsHistory,
  }
}
