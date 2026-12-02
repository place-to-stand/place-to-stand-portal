'use client'

import { SaveConflictDialog } from '@/components/sheets/save-conflict-dialog'
import type { SaveConflictGuard } from '@/lib/sheets/save-conflict/use-save-conflict'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type React from 'react'
import { useWatch, type UseFormReturn } from 'react-hook-form'

import { DisabledFieldTooltip } from '@/components/ui/disabled-field-tooltip'
import { DatePicker } from '@/components/ui/date-picker'
import { SheetFormFooter } from '@/components/sheets/sheet-form-footer'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@placetostand/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@placetostand/ui/select'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { Badge } from '@placetostand/ui/badge'
import {
  PROJECT_STATUS_OPTIONS,
  getProjectStatusLabel,
  getProjectStatusToken,
} from '@/lib/constants'
import { cn } from '@/lib/utils'
import { PROJECT_TYPE_OPTIONS } from '@/lib/projects/sheet/project-sheet-form'
import type { ProjectSheetFormValues } from '@/lib/projects/sheet/use-project-sheet-state'
import type {
  ClientOption,
  OwnerOption,
  SubmitButtonState,
} from '@/lib/projects/sheet/project-sheet-ui-state'
import { useSheetFormControls } from '@/lib/hooks/use-sheet-form-controls'
import type { SheetSaveMode } from '@/lib/sheets/save-mode'
import type { ProjectSheetFieldState } from './project-sheet-field-state'
import { useViewerAccess } from '@/components/providers/viewer-access-provider'
import { creatableProjectTypes } from '@/lib/auth/capabilities'

import { SHEET_SIDE_COLUMN_CLASSES } from '@/components/ui/sheet'
import { GitHubReposSection, type PendingRepo } from './github-repos-section'
import { roleCan } from '@/lib/auth/capabilities'
import { ProjectFeedbackSection } from './project-feedback-section'
import { ProjectMembersField } from './project-members-field'
import {
  IntegrationLinksSection,
  type PendingIntegrationLink,
} from './integration-links-section'
import type { ProjectSheetLinkChanges } from '@/lib/projects/sheet/use-project-sheet-state'
import { SheetNoticeSlot } from '@/components/sheets/sheet-notice-slot'

type ProjectSheetFormProps = {
  form: UseFormReturn<ProjectSheetFormValues>
  fieldState: ProjectSheetFieldState
  isEditing: boolean
  isPending: boolean
  clientOptions: ClientOption[]
  ownerOptions: OwnerOption[]
  submitButton: SubmitButtonState
  onSubmit: (
    values: ProjectSheetFormValues,
    changes: ProjectSheetLinkChanges,
    mode?: SheetSaveMode,
    onLinksSaved?: () => void
  ) => void
  onReposDirtyChange: (isDirty: boolean) => void
  isSheetOpen: boolean
  historyKey: string
  projectId?: string
  /** The save check (see `useSheetLifecycle`). */
  saveConflict: SaveConflictGuard
  /** Drops the edits and reloads the project (link edits are dropped here). */
  onLoadTheirs: () => void
}

export function ProjectSheetForm(props: ProjectSheetFormProps) {
  // One id per sheet: two sheets of a kind can be open in the stack, and
  // a shared id would let one sheet's Save button submit the other's form.
  const projectFormId = useId()
  // Non-admins get a personal-board sheet: no client, owner, members or
  // integrations (`saveProject` enforces the same rule).
  const { isAdmin, role } = useViewerAccess()
  const creatableTypes = creatableProjectTypes(
    role,
    PROJECT_TYPE_OPTIONS.map(option => option.value)
  )
  const {
    form,
    fieldState,
    isEditing,
    clientOptions,
    ownerOptions,
    submitButton,
    onSubmit,
    onReposDirtyChange,
    isSheetOpen,
    historyKey,
    projectId,
    saveConflict,
    onLoadTheirs,
  } = props

  // Repo edits live in state so undo/redo can snapshot them.
  const [pendingRepos, setPendingRepos] = useState<PendingRepo[]>([])
  const [removedRepoIds, setRemovedRepoIds] = useState<Set<string>>(new Set())

  // Hosting links (Vercel, Supabase) follow the same deferred-apply pattern.
  const [pendingLinks, setPendingLinks] = useState<PendingIntegrationLink[]>([])
  const [removedLinkIds, setRemovedLinkIds] = useState<Set<string>>(new Set())
  const [reposDirty, setReposDirty] = useState(false)

  // Refs for accessing current state in submit handler
  const pendingReposRef = useRef<PendingRepo[]>([])
  const removedRepoIdsRef = useRef<Set<string>>(new Set())
  const pendingLinksRef = useRef<PendingIntegrationLink[]>([])
  const removedLinkIdsRef = useRef<Set<string>>(new Set())

  // Keep refs in sync with state
  useEffect(() => {
    pendingReposRef.current = pendingRepos
  }, [pendingRepos])

  useEffect(() => {
    removedRepoIdsRef.current = removedRepoIds
  }, [removedRepoIds])

  useEffect(() => {
    pendingLinksRef.current = pendingLinks
  }, [pendingLinks])

  useEffect(() => {
    removedLinkIdsRef.current = removedLinkIds
  }, [removedLinkIds])

  // The parent tracks one "links dirty" flag covering repos and hosting.
  const linksDirty = pendingLinks.length > 0 || removedLinkIds.size > 0
  useEffect(() => {
    onReposDirtyChange(reposDirty || linksDirty)
  }, [reposDirty, linksDirty, onReposDirtyChange])

  const handlePendingReposChange = useCallback((repos: PendingRepo[]) => {
    setPendingRepos(repos)
  }, [])

  const handleRemovedRepoIdsChange = useCallback((ids: Set<string>) => {
    setRemovedRepoIds(ids)
  }, [])

  // A keep-open save applied the link edits: they are saved, not pending.
  const [repoReloadKey, setRepoReloadKey] = useState(0)
  // Set while a save clears them: not an edit, so not an undo step.
  const linksSavedRef = useRef(false)
  const clearSavedLinks = useCallback(() => {
    linksSavedRef.current = true
    // The repo list loads itself: read it back with the saved changes.
    setRepoReloadKey(key => key + 1)
    setPendingRepos([])
    setRemovedRepoIds(new Set())
    setPendingLinks([])
    setRemovedLinkIds(new Set())
  }, [])

  const save = useCallback(
    (mode: SheetSaveMode, e?: React.BaseSyntheticEvent) => {
      e?.preventDefault()
      // onSubmit reports its own result; validation errors stay on fields.
      void form.handleSubmit(values =>
        onSubmit(
          values,
          {
            pendingRepos: pendingReposRef.current,
            removedRepoIds: Array.from(removedRepoIdsRef.current),
            pendingIntegrationLinks: pendingLinksRef.current,
            removedIntegrationLinkIds: Array.from(removedLinkIdsRef.current),
          },
          mode,
          clearSavedLinks
        )
      )(e)
    },
    [clearSavedLinks, form, onSubmit]
  )

  // The form's own submit (the primary button, Enter): save and close.
  const handleFormSubmit = useCallback(
    (e?: React.BaseSyntheticEvent) => save('close', e),
    [save]
  )
  const handleSave = useCallback((mode: SheetSaveMode) => save(mode), [save])

  // External state for undo/redo (repos and hosting links).
  // IMPORTANT: getExternalState must be stable (no state dependencies) because the
  // history hook's main effect depends on it. If it changes, the effect re-runs
  // and resets history. We use refs to access current state instead.
  type ReposExternalState = {
    pendingRepos: PendingRepo[]
    removedRepoIds: string[]
    pendingLinks?: PendingIntegrationLink[]
    removedLinkIds?: string[]
  }

  const getExternalState = useCallback(
    (): ReposExternalState => ({
      pendingRepos: pendingReposRef.current,
      removedRepoIds: Array.from(removedRepoIdsRef.current),
      pendingLinks: pendingLinksRef.current,
      removedLinkIds: Array.from(removedLinkIdsRef.current),
    }),
    []
  )

  const applyExternalState = useCallback((state: unknown) => {
    const reposState = state as ReposExternalState | undefined
    if (reposState) {
      setPendingRepos(reposState.pendingRepos)
      setRemovedRepoIds(new Set(reposState.removedRepoIds))
      setPendingLinks(reposState.pendingLinks ?? [])
      setRemovedLinkIds(new Set(reposState.removedLinkIds ?? []))
    }
  }, [])

  const { undo, redo, canUndo, canRedo, notifyExternalChange, rebaseline } =
    useSheetFormControls({
      form,
      isActive: isSheetOpen,
      canSave: !submitButton.disabled,
      onSave: handleSave,
      historyKey,
      getExternalState,
      applyExternalState,
    })

  // Notify undo/redo system when repos change; a save clearing them
  // starts the stack again instead.
  useEffect(() => {
    if (linksSavedRef.current) {
      linksSavedRef.current = false
      rebaseline()
      return
    }
    notifyExternalChange()
  }, [
    pendingRepos,
    removedRepoIds,
    pendingLinks,
    removedLinkIds,
    notifyExternalChange,
    rebaseline,
  ])

  const firstFieldRef = useRef<HTMLInputElement>(null)
  const projectType =
    useWatch({
      control: form.control,
      name: 'projectType',
    }) ?? 'CLIENT'

  useEffect(() => {
    if (isSheetOpen && firstFieldRef.current) {
      // Small delay to ensure sheet animation completes
      const timeoutId = setTimeout(() => {
        firstFieldRef.current?.focus()
      }, 100)
      return () => clearTimeout(timeoutId)
    }
  }, [isSheetOpen])

  useEffect(() => {
    if (projectType !== 'CLIENT') {
      const currentClientId = form.getValues('companyId')
      if (currentClientId) {
        form.setValue('companyId', '', { shouldDirty: true })
      }
      form.clearErrors('companyId')
    }
  }, [form, projectType])

  return (
    <Form {...form}>
      {/* Admins get two columns: the project, then its infrastructure
          (GitHub, Vercel, Supabase) on the right. Below lg they stack into
          one scroll with the footer pinned to the bottom. */}
      <form
        id={projectFormId}
        onSubmit={handleFormSubmit}
        className='flex min-h-0 flex-1 max-lg:flex-col max-lg:overflow-y-auto'
      >
        <div
          className={cn(
            'flex flex-1 flex-col overflow-hidden max-lg:contents',
            isAdmin && 'lg:border-r'
          )}
        >
          <div className='flex flex-1 flex-col gap-6 px-6 pt-6 pb-8 lg:overflow-y-auto [&>*]:shrink-0'>
            <SheetNoticeSlot />
            <div className='grid grid-cols-1 items-start gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='name'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <DisabledFieldTooltip
                        disabled={fieldState.name.disabled}
                        reason={fieldState.name.reason}
                      >
                        <Input
                          {...field}
                          ref={node => {
                            firstFieldRef.current = node
                            if (typeof field.ref === 'function') {
                              field.ref(node)
                            } else if (field.ref) {
                              ;(
                                field.ref as React.MutableRefObject<HTMLInputElement | null>
                              ).current = node
                            }
                          }}
                          placeholder='Website redesign'
                          disabled={fieldState.name.disabled}
                        />
                      </DisabledFieldTooltip>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='slug'
                render={({ field }) => (
                  <FormItem>
                    {/* Create and edit show the same field; a new project
                      takes its slug from the name when this is blank. */}
                    <FormLabel optional={!isEditing}>Slug</FormLabel>
                    <FormControl>
                      <DisabledFieldTooltip
                        disabled={fieldState.slug.disabled}
                        reason={fieldState.slug.reason}
                      >
                        <Input
                          {...field}
                          value={field.value ?? ''}
                          placeholder={
                            isEditing
                              ? 'website-redesign'
                              : 'Generated from the name'
                          }
                          disabled={fieldState.slug.disabled}
                        />
                      </DisabledFieldTooltip>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className='grid grid-cols-1 items-start gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='projectType'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Project type</FormLabel>
                    <Select
                      value={field.value ?? 'CLIENT'}
                      onValueChange={field.onChange}
                      disabled={fieldState.type.disabled}
                    >
                      <FormControl>
                        <DisabledFieldTooltip
                          disabled={fieldState.type.disabled}
                          reason={fieldState.type.reason}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder='Select type' />
                          </SelectTrigger>
                        </DisabledFieldTooltip>
                      </FormControl>
                      <SelectContent>
                        {PROJECT_TYPE_OPTIONS.filter(option =>
                          creatableTypes.includes(option.value)
                        ).map(option => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {/* Only client projects have a client: the cell stays empty for
                personal and internal ones, so Project type keeps its width. */}
              {isAdmin && projectType === 'CLIENT' ? (
                <FormField
                  control={form.control}
                  name='companyId'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel entity='client'>Client</FormLabel>
                      <FormControl>
                        <DisabledFieldTooltip
                          disabled={fieldState.client.disabled}
                          reason={fieldState.client.reason}
                        >
                          <SearchableCombobox
                            name={field.name}
                            value={field.value ?? ''}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            items={clientOptions}
                            searchPlaceholder='Search clients…'
                            emptyMessage='No clients found.'
                            disabled={fieldState.client.disabled}
                          />
                        </DisabledFieldTooltip>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
            </div>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='startsOn'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel optional>Start date</FormLabel>
                    <FormControl>
                      <DisabledFieldTooltip
                        disabled={fieldState.date.disabled}
                        reason={fieldState.date.reason}
                      >
                        <DatePicker
                          clearLabel='start date'
                          {...field}
                          disabled={fieldState.date.disabled}
                        />
                      </DisabledFieldTooltip>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='endsOn'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel optional>End date</FormLabel>
                    <FormControl>
                      <DisabledFieldTooltip
                        disabled={fieldState.date.disabled}
                        reason={fieldState.date.reason}
                      >
                        <DatePicker
                          clearLabel='end date'
                          {...field}
                          disabled={fieldState.date.disabled}
                        />
                      </DisabledFieldTooltip>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className='grid grid-cols-1 items-start gap-4 sm:grid-cols-2'>
              {isAdmin ? (
                <FormField
                  control={form.control}
                  name='ownerId'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel entity='user'>Project owner</FormLabel>
                      <FormControl>
                        <DisabledFieldTooltip
                          disabled={fieldState.owner.disabled}
                          reason={fieldState.owner.reason}
                        >
                          <SearchableCombobox
                            name={field.name}
                            value={field.value ?? ''}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            items={ownerOptions}
                            clearLabel='owner'
                            placeholder='Unassigned'
                            searchPlaceholder='Search people…'
                            emptyMessage='No teammates found.'
                            disabled={fieldState.owner.disabled}
                            onClear={() => field.onChange('')}
                          />
                        </DisabledFieldTooltip>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
              <FormField
                control={form.control}
                name='status'
                render={({ field }) => {
                  const selectedLabel = field.value
                    ? getProjectStatusLabel(field.value)
                    : null
                  const selectedToken = field.value
                    ? getProjectStatusToken(field.value)
                    : null

                  return (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select
                        value={field.value ?? ''}
                        onValueChange={field.onChange}
                        disabled={fieldState.status.disabled}
                      >
                        <FormControl>
                          <DisabledFieldTooltip
                            disabled={fieldState.status.disabled}
                            reason={fieldState.status.reason}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder='Select status'>
                                {selectedLabel && selectedToken ? (
                                  <Badge className={cn(selectedToken)}>
                                    {selectedLabel}
                                  </Badge>
                                ) : null}
                              </SelectValue>
                            </SelectTrigger>
                          </DisabledFieldTooltip>
                        </FormControl>
                        <SelectContent>
                          {PROJECT_STATUS_OPTIONS.map(status => {
                            const statusToken = getProjectStatusToken(
                              status.value
                            )
                            return (
                              <SelectItem
                                key={status.value}
                                value={status.value}
                              >
                                <Badge className={cn(statusToken)}>
                                  {status.label}
                                </Badge>
                              </SelectItem>
                            )
                          })}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )
                }}
              />
            </div>

            {isAdmin ? (
              <ProjectMembersField
                form={form}
                projectId={projectId}
                disabled={fieldState.owner.disabled}
              />
            ) : null}
          </div>
          <div className='max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:order-last'>
            <SheetFormFooter
              formId={projectFormId}
              saveLabel={submitButton.label}
              onSave={handleSave}
              submitDisabled={submitButton.disabled}
              submitDisabledReason={submitButton.reason}
              undo={undo}
              redo={redo}
              canUndo={canUndo}
              canRedo={canRedo}
              isEditing={isEditing}
            />
            <SaveConflictDialog
              guard={saveConflict}
              yours={() => form.getValues()}
              noun='project'
              onOverwrite={handleSave}
              onLoadTheirs={() => {
                clearSavedLinks()
                onLoadTheirs()
              }}
            />
          </div>
        </div>
        {isAdmin ? (
          <div
            className={cn(
              'bg-muted/20 flex-shrink-0 max-lg:border-t lg:overflow-y-auto',
              SHEET_SIDE_COLUMN_CLASSES.even
            )}
          >
            <div className='flex flex-col gap-6 px-6 pt-6 pb-8'>
              <GitHubReposSection
                projectId={projectId}
                pendingRepos={pendingRepos}
                removedRepoIds={removedRepoIds}
                onPendingReposChange={handlePendingReposChange}
                onRemovedRepoIdsChange={handleRemovedRepoIdsChange}
                onDirtyChange={setReposDirty}
                reloadKey={repoReloadKey}
              />

              <IntegrationLinksSection
                provider='VERCEL'
                projectId={projectId}
                pendingLinks={pendingLinks}
                removedLinkIds={removedLinkIds}
                onPendingLinksChange={setPendingLinks}
                onRemovedLinkIdsChange={setRemovedLinkIds}
              />

              <IntegrationLinksSection
                provider='SUPABASE'
                projectId={projectId}
                pendingLinks={pendingLinks}
                removedLinkIds={removedLinkIds}
                onPendingLinksChange={setPendingLinks}
                onRemovedLinkIdsChange={setRemovedLinkIds}
              />

              {role && roleCan(role, 'feedback.manage') ? (
                <ProjectFeedbackSection
                  form={form}
                  projectId={projectId}
                  disabled={fieldState.owner.disabled}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </form>
    </Form>
  )
}
