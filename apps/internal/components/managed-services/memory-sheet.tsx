'use client'

import { useCallback, useId, useMemo, useTransition } from 'react'

import { formatCalendarDate } from '@placetostand/ui/dates'

import { Input } from '@placetostand/ui/input'
import { SegmentedControl } from '@placetostand/ui/segmented-control'
import { Separator } from '@placetostand/ui/separator'
import { Textarea } from '@placetostand/ui/textarea'

import { SheetFormFooter } from '@/components/sheets/sheet-form-footer'
import { archiveMemory } from '@/app/(dashboard)/managed-services/actions/update-memory'
import { SheetFormHeader } from '@/components/sheets/sheet-form-header'
import { SheetRecordMenu } from '@/components/sheets/sheet-record-menu'
import { SheetSection } from '@/components/sheets/sheet-section'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { MetaLink } from '@/components/ui/meta-link'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/use-toast'
import { useSheetFormControls } from '@/lib/hooks/use-sheet-form-controls'
import { memoryFindingName } from '@/lib/managed-services/memory-applies-to'
import {
  MS_MEMORY_KIND_LABELS,
  MS_MEMORY_KIND_VALUES,
  type MemoryFormValues,
} from '@/lib/managed-services/memory-form'
import type {
  MsMemoryClient,
  MsMemoryDetail,
} from '@/lib/managed-services/types'
import type { SheetSaveMode } from '@/lib/sheets/save-mode'

import { MemoryAppliesToFields } from './memory-applies-to-fields'
import { useMemorySheet } from './use-memory-sheet'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete: () => void
  /** `null` creates one. */
  memory: MsMemoryDetail | null
  clients: MsMemoryClient[]
  /** The client a Memory tab's Create button passes along. */
  initialContractId?: string
}

/**
 * A memory: what the runner should know about a client. A form (client,
 * kind, the memory, what it applies to) to create one or edit a saved one;
 * a saved one's contract stays, and Archive is in the header's menu.
 */
export function MemorySheet(props: Props) {
  const title = props.memory ? props.memory.title : 'Create memory'
  return <MemoryFormSheet {...props} title={title} />
}

function MemoryFormSheet({
  open,
  onOpenChange,
  onComplete,
  memory,
  clients,
  initialContractId,
  title,
}: Props & { title: string }) {
  const { toast } = useToast()
  const [archiving, startArchive] = useTransition()
  const archive = () =>
    startArchive(async () => {
      if (!memory) return
      const result = await archiveMemory({ id: memory.id })
      if (result.error) {
        toast({
          title: 'Unable to archive memory',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: 'Memory archived', description: memory.title })
      onOpenChange(false)
      onComplete()
    })
  const formId = useId()
  const {
    form,
    isSaving,
    handleSheetOpenChange,
    handleSubmit,
    unsavedChangesDialog,
  } = useMemorySheet({
    open,
    onOpenChange,
    onComplete,
    memory,
    initialContractId,
  })

  const handleSave = useCallback(
    (mode: SheetSaveMode) => {
      void form.handleSubmit((values: MemoryFormValues) =>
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
    historyKey: memory?.id ?? 'memory:new',
  })

  const contractId = form.watch('contractId')
  const client = clients.find(c => c.id === contractId)
  const clientItems = useMemo(
    () => clients.map(c => ({ value: c.id, label: c.name })),
    [clients]
  )

  return (
    <>
      <Sheet open={open} onOpenChange={handleSheetOpenChange}>
        <SheetContent
          hideCloseButton
          columns={1}
          className='flex w-full flex-col gap-0 overflow-hidden p-0'
        >
          <SheetFormHeader
            entity='memory'
            title={title}
            menu={
              memory ? (
                <SheetRecordMenu
                  noun='Memory'
                  onRequestArchive={archive}
                  archiveDisabled={archiving || isSaving}
                />
              ) : null
            }
          />
          <Form {...form}>
            <div className='flex-1 overflow-y-auto'>
              <form
                id={formId}
                onSubmit={event =>
                  void form.handleSubmit((values: MemoryFormValues) =>
                    handleSubmit(values)
                  )(event)
                }
                className='flex flex-col gap-6 px-6 pt-6 pb-8'
              >
                <SheetSection>
                  <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                    <FormField
                      control={form.control}
                      name='contractId'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Contract</FormLabel>
                          <FormControl>
                            <SearchableCombobox
                              name={field.name}
                              value={field.value}
                              onChange={value => {
                                field.onChange(value)
                                // Repos and findings belong to the client.
                                form.setValue('repo', '', { shouldDirty: true })
                                form.setValue('findingId', '', {
                                  shouldDirty: true,
                                })
                              }}
                              onBlur={field.onBlur}
                              items={clientItems}
                              searchPlaceholder='Search contracts…'
                              emptyMessage='No monitored clients.'
                              // A saved memory stays with its contract.
                              disabled={isSaving || Boolean(memory)}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name='kind'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Kind</FormLabel>
                          <FormControl>
                            <SegmentedControl
                              value={field.value}
                              onValueChange={field.onChange}
                              options={MS_MEMORY_KIND_VALUES.map(value => ({
                                value,
                                label: MS_MEMORY_KIND_LABELS[value],
                              }))}
                              disabled={isSaving}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name='title'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Title</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder='e.g. Build skips type checks on purpose'
                            disabled={isSaving}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name='body'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Memory</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            rows={5}
                            placeholder='e.g. projects.manage is admin-only, so routes guarded by it need no per-project check'
                            disabled={isSaving}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </SheetSection>

                {memory ? (
                  <p className='text-muted-foreground text-xs'>
                    Added by {memory.createdBy},{' '}
                    {formatCalendarDate(memory.createdAt)}
                    {memory.finding ? (
                      <>
                        , about{' '}
                        <MetaLink
                          sheet={{ entity: 'finding', id: memory.finding.id }}
                        >
                          {memoryFindingName(memory.finding.number)}
                        </MetaLink>
                      </>
                    ) : null}
                    .
                  </p>
                ) : null}

                <Separator />
                <MemoryAppliesToFields
                  form={form}
                  client={client}
                  disabled={isSaving}
                />
              </form>
            </div>
            <SheetFormFooter
              formId={formId}
              saveLabel={isSaving ? 'Saving...' : memory ? 'Save' : 'Create'}
              onSave={handleSave}
              submitDisabled={isSaving}
              submitDisabledReason={null}
              undo={undo}
              redo={redo}
              canUndo={canUndo}
              canRedo={canRedo}
              isEditing={Boolean(memory)}
            />
          </Form>
        </SheetContent>
      </Sheet>
      {unsavedChangesDialog}
    </>
  )
}
