'use client'

import { useEffect, useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useWatch, type UseFormReturn } from 'react-hook-form'

import { Label } from '@placetostand/ui/label'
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
  const { data, isError } = useQuery({
    queryKey: ['projectFeedbackSettings', projectId ?? null],
    queryFn: () =>
      getJson<FeedbackSettingsResponse>(
        `/api/projects/${projectId}/feedback-settings`
      ),
    enabled: Boolean(projectId),
    staleTime: 0,
  })

  // Registered so resetField reaches it before any input has mounted.
  useEffect(() => {
    form.register('feedback')
  }, [form])
  const feedback = useWatch({ control: form.control, name: 'feedback' })

  // Seed as the default (so loading doesn't mark the sheet dirty) whenever
  // it is unset: on first load and after the sheet resets on reopen.
  useEffect(() => {
    if (feedback !== undefined) return
    if (!projectId) {
      form.resetField('feedback', { defaultValue: NEW_PROJECT_FEEDBACK })
      return
    }
    if (!data) return
    form.resetField('feedback', {
      defaultValue: {
        enabled: data.enabled,
        forPortal: data.forPortal,
        origins: data.origins.join('\n'),
      },
    })
  }, [data, feedback, form, projectId])

  const loading = feedback === undefined
  const enabled = Boolean(feedback?.enabled)

  return (
    <SheetSection
      title='Feedback'
      // Fields, not a list: 16px under the heading.
      className='gap-4'
      action={
        loading ? null : (
          <span className='flex items-center gap-2'>
            <Switch
              id={switchId}
              checked={enabled}
              disabled={disabled}
              onCheckedChange={on =>
                form.setValue(
                  'feedback',
                  {
                    enabled: on,
                    // The portal's feedback needs the project to take any.
                    forPortal: on ? Boolean(feedback?.forPortal) : false,
                    origins: feedback?.origins ?? '',
                  },
                  { shouldDirty: true, shouldValidate: true }
                )
              }
            />
            <Label htmlFor={switchId}>Take feedback</Label>
          </span>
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
          <FormField
            control={form.control}
            name='feedback.origins'
            render={({ field }) => (
              <FormItem>
                <FormLabel optional>Websites</FormLabel>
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
          {projectId ? (
            <FormItem>
              <FormLabel>Widget key</FormLabel>
              <code className='bg-muted w-fit rounded-md px-2 py-1 text-sm select-all'>
                {projectId}
              </code>
            </FormItem>
          ) : null}
        </>
      ) : null}
    </SheetSection>
  )
}
