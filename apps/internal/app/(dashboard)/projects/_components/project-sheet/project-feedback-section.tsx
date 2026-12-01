'use client'

import { useEffect, useId } from 'react'
import { Check, Copy } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useWatch, type UseFormReturn } from 'react-hook-form'

import { Input } from '@placetostand/ui/input'
import { Label } from '@placetostand/ui/label'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import { Skeleton } from '@placetostand/ui/skeleton'
import { Switch } from '@placetostand/ui/switch'
import { Textarea } from '@placetostand/ui/textarea'
import { SheetSection } from '@/components/sheets/sheet-section'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { useCopyTick } from '@/lib/clipboard/use-copy-tick'
import { getJson } from '@/lib/http/get-json'
import type { ProjectSheetFormValues } from '@/lib/projects/sheet/use-project-sheet-state'

type FeedbackSettingsResponse = {
  enabled: boolean
  origins: string[]
  forPortal: boolean
  productionDomains: string[]
}

const NEW_PROJECT_FEEDBACK = { enabled: false, forPortal: false, origins: '' }

/**
 * The project sheet's Feedback section: whether the project's websites (and,
 * for one project, the portal's own Send feedback) can send reports, and from
 * which websites. Saved with the sheet. Until the saved settings load, the
 * field stays undefined and a save leaves them untouched.
 */
export function ProjectFeedbackSection({
  form,
  projectId,
  disabled = false,
}: {
  form: UseFormReturn<ProjectSheetFormValues>
  projectId?: string
  disabled?: boolean
}) {
  // Ids per sheet: two sheets of a kind can be open in the stack.
  const switchId = useId()
  // Fetched only on demand: each time the section is unset (first open, and
  // every reopen, since the sheet stays mounted) it reloads the saved
  // settings, so it never starts from a stale copy.
  const { data, isError, refetch } = useQuery({
    queryKey: ['projectFeedbackSettings', projectId ?? null],
    queryFn: () =>
      getJson<FeedbackSettingsResponse>(
        `/api/projects/${projectId}/feedback-settings`
      ),
    enabled: false,
  })

  // Which project takes the portal's own feedback: the switch shows only
  // on an internal project, and only while none takes it or this one does.
  const { data: portal } = useQuery({
    queryKey: ['portalFeedbackProject'],
    queryFn: () =>
      getJson<{ projectId: string | null }>('/api/projects/portal-feedback'),
  })
  const projectType = useWatch({ control: form.control, name: 'projectType' })
  const keyId = useId()
  const { copied, copy } = useCopyTick(projectId ?? null)

  // Registered so resetField reaches it before any input has mounted.
  useEffect(() => {
    form.register('feedback')
  }, [form])
  const feedback = useWatch({ control: form.control, name: 'feedback' })
  const unset = feedback === undefined

  // Seed as the default, so loading doesn't mark the sheet changed.
  useEffect(() => {
    if (!unset) return
    if (!projectId) {
      form.resetField('feedback', { defaultValue: NEW_PROJECT_FEEDBACK })
      return
    }
    let cancelled = false
    void refetch().then(result => {
      if (cancelled || !result.data) return
      if (form.getValues('feedback') !== undefined) return
      form.resetField('feedback', {
        defaultValue: {
          enabled: result.data.enabled,
          forPortal: result.data.forPortal,
          origins: result.data.origins.join('\n'),
        },
      })
    })
    return () => {
      cancelled = true
    }
  }, [form, projectId, refetch, unset])

  const loading = unset
  const enabled = Boolean(feedback?.enabled)
  const forPortal = Boolean(feedback?.forPortal)
  // A project that has it can always switch it off.
  const offerPortal =
    forPortal ||
    (projectType === 'INTERNAL' &&
      portal !== undefined &&
      (portal.projectId === null || portal.projectId === projectId))

  // Only an internal project takes the portal's feedback: changing the type
  // away drops it.
  useEffect(() => {
    if (projectType !== 'INTERNAL' && forPortal) {
      form.setValue('feedback.forPortal', false, { shouldDirty: true })
    }
  }, [form, forPortal, projectType])

  return (
    <SheetSection
      title='Feedback'
      // Fields, not a list: 16px under the heading.
      className='gap-4'
      action={
        loading ? null : (
          <FormField
            control={form.control}
            name='feedback.enabled'
            render={({ field }) => (
              <span className='flex items-center gap-2'>
                <Switch
                  id={switchId}
                  checked={Boolean(field.value)}
                  disabled={disabled}
                  onCheckedChange={on => {
                    // The portal's feedback needs the project to take any.
                    if (!on) form.setValue('feedback.forPortal', false)
                    field.onChange(on)
                  }}
                />
                <Label htmlFor={switchId}>Take feedback</Label>
              </span>
            )}
          />
        )
      }
    >
      {loading ? (
        isError ? (
          <p className='text-muted-foreground text-sm'>
            Couldn&rsquo;t load the feedback settings. Close and reopen the
            sheet to change them.
          </p>
        ) : (
          <Skeleton className='h-9 w-full' />
        )
      ) : enabled ? (
        <>
          {offerPortal ? (
            <FormField
              control={form.control}
              name='feedback.forPortal'
              render={({ field }) => (
                <FormItem>
                  <div className='flex items-center gap-2'>
                    <FormControl>
                      <Switch
                        checked={Boolean(field.value)}
                        onCheckedChange={field.onChange}
                        disabled={disabled}
                      />
                    </FormControl>
                    <FormLabel>Take the portal’s own feedback</FormLabel>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}
          {projectId ? (
            <div className='flex flex-col gap-2'>
              <Label htmlFor={keyId}>Widget key</Label>
              <div className='flex items-center gap-1'>
                <Input
                  id={keyId}
                  value={projectId}
                  readOnly
                  className='font-mono text-xs'
                  onFocus={event => event.currentTarget.select()}
                />
                <RowActionButton
                  type='button'
                  label='Copy widget key'
                  icon={copied ? <Check className='text-success' /> : <Copy />}
                  onClick={copy}
                />
              </div>
            </div>
          ) : null}
          <FormField
            control={form.control}
            name='feedback.origins'
            render={({ field }) => (
              <FormItem>
                <FormLabel optional>Website allowlist</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    value={field.value ?? ''}
                    rows={3}
                    placeholder='https://shop.example.com'
                    disabled={disabled}
                  />
                </FormControl>
                <FormDescription>
                  One per line.
                  {data && data.productionDomains.length > 0
                    ? ` Always allowed: ${data.productionDomains.join(', ')}.`
                    : null}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      ) : null}
    </SheetSection>
  )
}
