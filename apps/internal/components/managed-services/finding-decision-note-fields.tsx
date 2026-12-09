'use client'

import { useWatch, type UseFormReturn } from 'react-hook-form'

import { Checkbox } from '@placetostand/ui/checkbox'
import { Input } from '@placetostand/ui/input'
import { Textarea } from '@placetostand/ui/textarea'

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import type { FindingDecisionValues } from '@/lib/managed-services/finding-decision-form'

/**
 * A decision's PR, note and "save as memory": what each status asks for
 * (Fixed in production a PR or how it was fixed, an ignored one a reason).
 * The finding sheet and the bulk decision both use it.
 */
export function DecisionNoteFields({
  form,
  disabled,
}: {
  form: UseFormReturn<FindingDecisionValues>
  disabled: boolean
}) {
  const status = useWatch({ control: form.control, name: 'status' })
  const needsPr = status === 'FIXED_IN_PRODUCTION'
  const needsReason = status === 'ACCEPTED_RISK' || status === 'FALSE_POSITIVE'
  const prUrl = useWatch({ control: form.control, name: 'prUrl' })
  return (
    <>
      {needsPr || prUrl ? (
        <FormField
          control={form.control}
          name='prUrl'
          render={({ field }) => (
            <FormItem>
              <FormLabel optional={!needsPr}>Pull request</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type='url'
                  placeholder='https://github.com/owner/repo/pull/123'
                  disabled={disabled}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
      <FormField
        control={form.control}
        name='note'
        render={({ field }) => (
          <FormItem>
            <FormLabel optional={!needsReason && !needsPr}>
              {needsPr ? (
                <>
                  How it was fixed{' '}
                  <span className='text-muted-foreground font-normal'>
                    (required if no PR)
                  </span>
                </>
              ) : (
                'Reason'
              )}
            </FormLabel>
            <FormControl>
              <Textarea
                {...field}
                rows={3}
                placeholder={
                  needsReason
                    ? 'e.g. intended: CI runs a separate type-check job'
                    : needsPr
                      ? 'Without a PR, e.g. turned on deployment protection in Vercel'
                      : 'e.g. waiting on the client to rotate the key'
                }
                disabled={disabled}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {needsReason ? (
        <FormField
          control={form.control}
          name='saveAsMemory'
          render={({ field }) => (
            <FormItem className='flex flex-row items-start gap-2'>
              <FormControl>
                <Checkbox
                  className='mt-0.5'
                  checked={field.value}
                  onCheckedChange={checked => field.onChange(checked === true)}
                  disabled={disabled}
                />
              </FormControl>
              <div className='flex flex-col gap-0.5'>
                <FormLabel className='font-normal'>
                  Also save the reason as a memory
                </FormLabel>
                <p className='text-muted-foreground text-xs'>
                  Scans get it as context for similar findings in this repo.
                </p>
              </div>
            </FormItem>
          )}
        />
      ) : null}
    </>
  )
}
