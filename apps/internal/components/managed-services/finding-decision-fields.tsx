'use client'

import { useWatch, type UseFormReturn } from 'react-hook-form'

import { formatCalendarDate } from '@placetostand/ui/dates'
import { Input } from '@placetostand/ui/input'
import { SegmentedControl } from '@placetostand/ui/segmented-control'
import { Textarea } from '@placetostand/ui/textarea'

import { SheetSection } from '@/components/sheets/sheet-section'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  MS_FINDING_STATUS_LABELS,
  MS_FINDING_STATUS_VALUES,
} from '@/lib/managed-services/constants'
import type { FindingDecisionValues } from '@/lib/managed-services/finding-decision-form'
import type { MsFindingDetail } from '@/lib/managed-services/types'

/** Findings not seen in this many runs of their job are probably fixed. */
const LIKELY_FIXED_AFTER = 2

/**
 * A person's decision on a finding. Closing it needs the PR that addressed
 * it or a reason, so every closed finding says how it was handled.
 */
export function FindingDecisionFields({
  form,
  finding,
  disabled,
}: {
  form: UseFormReturn<FindingDecisionValues>
  finding: MsFindingDetail
  disabled: boolean
}) {
  const likelyFixed =
    finding.status === 'OPEN' && finding.missedRuns >= LIKELY_FIXED_AFTER
  const closing = useWatch({ control: form.control, name: 'status' }) !== 'OPEN'

  return (
    <SheetSection
      title='Decision'
      description={
        likelyFixed
          ? `Not seen in the last ${finding.missedRuns} runs, likely fixed. Close it with the PR that fixed it.`
          : undefined
      }
    >
      <FormField
        control={form.control}
        name='status'
        render={({ field }) => (
          <FormItem>
            <FormLabel>Status</FormLabel>
            <FormControl>
              <SegmentedControl
                value={field.value}
                onValueChange={field.onChange}
                options={MS_FINDING_STATUS_VALUES.map(value => ({
                  value,
                  label: MS_FINDING_STATUS_LABELS[value],
                }))}
                disabled={disabled}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name='prUrl'
        render={({ field }) => (
          <FormItem>
            <FormLabel optional={!closing}>Pull request</FormLabel>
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
      <FormField
        control={form.control}
        name='note'
        render={({ field }) => (
          <FormItem>
            <FormLabel optional={!closing}>Reason</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                rows={3}
                placeholder={
                  closing
                    ? 'Required without a PR, e.g. intended: CI runs a separate type-check job'
                    : 'e.g. waiting on the client to rotate the key'
                }
                disabled={disabled}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {finding.decidedBy && finding.decidedAt ? (
        <p className='text-muted-foreground text-xs'>
          Last decided by {finding.decidedBy},{' '}
          {formatCalendarDate(finding.decidedAt)}.
        </p>
      ) : null}
    </SheetSection>
  )
}
