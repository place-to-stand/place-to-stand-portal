'use client'

import { HelpCircle } from 'lucide-react'
import { useTransition } from 'react'
import { useWatch, type UseFormReturn } from 'react-hook-form'

import { Button } from '@placetostand/ui/button'
import { Checkbox } from '@placetostand/ui/checkbox'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { Input } from '@placetostand/ui/input'
import { SegmentedControl } from '@placetostand/ui/segmented-control'
import { Textarea } from '@placetostand/ui/textarea'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@placetostand/ui/tooltip'

import { verifyFindingNow } from '@/app/(dashboard)/managed-services/actions/verify-finding'
import { SheetSection } from '@/components/sheets/sheet-section'
import { toastLink, useToast } from '@/components/ui/use-toast'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  MS_DECISION_STATUS_VALUES,
  MS_RUN_SET_STATUSES,
  MS_FINDING_STATUS_LABELS,
  msRiskReviewBy,
} from '@/lib/managed-services/constants'
import { RiskExpiryField } from './risk-expiry-field'
import { MS_FLAG_EXPIRES_AFTER } from '@/lib/managed-services/finding-reopen'
import type { MsFindingStatus } from '@/lib/managed-services/types'
import type { FindingDecisionValues } from '@/lib/managed-services/finding-decision-form'
import type { MsFindingDetail } from '@/lib/managed-services/types'

/** What each status means, for the ? tooltip. */
const consequences = (
  riskDays: number
): { status: MsFindingStatus; text: string }[] => [
  { status: 'OPEN', text: 'Needs review.' },
  {
    status: 'FIXED_IN_PRODUCTION',
    text: 'The next scan checks it and marks Resolved if fixed.',
  },
  {
    status: 'ACCEPTED_RISK',
    text: `Ignored by future scans until its review date (${riskDays} days by default, or a date you pick).`,
  },
  {
    status: 'FALSE_POSITIVE',
    text: 'Ignored by all future scans. Never expires.',
  },
  { status: 'RESOLVED', text: 'Fixed. Set by a scan, not chosen.' },
  {
    status: 'NOT_REPRODUCED',
    text: `Flagged once, then not in ${MS_FLAG_EXPIRES_AFTER} scans. Set by scans, not chosen.`,
  },
]

/** Runs only the job that found it, to check the fix now. */
function VerifyNowButton({
  findingId,
  disabled,
}: {
  findingId: string
  disabled: boolean
}) {
  const { toast } = useToast()
  const [pending, startTransition] = useTransition()
  const verify = () =>
    startTransition(async () => {
      const result = await verifyFindingNow({ id: findingId })
      if (result.runId === undefined) {
        toast({
          title: 'Unable to start the check',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: 'Check started', link: toastLink('run', result.runId) })
    })
  return (
    <Button
      type='button'
      size='sm'
      variant='outline'
      disabled={disabled || pending}
      onClick={verify}
    >
      {pending ? 'Starting…' : 'Verify now'}
    </Button>
  )
}

function StatusHelp({ riskDays }: { riskDays: number }) {
  return (
    <Tooltip delayDuration={100}>
      <TooltipTrigger asChild>
        <button
          type='button'
          aria-label='What each status does'
          className='text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-2'
        >
          <HelpCircle className='size-3.5' />
        </button>
      </TooltipTrigger>
      <TooltipContent side='right' className='max-w-80'>
        <dl className='flex flex-col gap-1.5 text-left'>
          {consequences(riskDays).map(c => (
            <div key={c.status}>
              <dt className='font-medium'>
                {MS_FINDING_STATUS_LABELS[c.status]}
              </dt>
              <dd className='opacity-80'>{c.text}</dd>
            </div>
          ))}
        </dl>
        <p className='mt-2 opacity-80'>
          An ignored finding needs review again if a scan finds it worse.
        </p>
      </TooltipContent>
    </Tooltip>
  )
}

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
  const status = useWatch({ control: form.control, name: 'status' })
  const needsPr = status === 'FIXED_IN_PRODUCTION'
  const needsReason = status === 'ACCEPTED_RISK' || status === 'FALSE_POSITIVE'
  const prUrl = useWatch({ control: form.control, name: 'prUrl' })
  // Saved as a fix in progress (not just picked): runs are verifying it.
  const verifying =
    finding.status === 'FIXED_IN_PRODUCTION' && status === 'FIXED_IN_PRODUCTION'
  // Runs set Resolved and Not reproduced; each is only an option while a
  // finding has it.
  const statuses = MS_RUN_SET_STATUSES.includes(finding.status)
    ? [...MS_DECISION_STATUS_VALUES, finding.status]
    : MS_DECISION_STATUS_VALUES
  const riskExpiresOn = useWatch({
    control: form.control,
    name: 'riskExpiresOn',
  })
  // The contract's default review date: from when it was accepted, or today.
  const defaultReviewDate = msRiskReviewBy(
    finding.status === 'ACCEPTED_RISK' && finding.decidedAt
      ? finding.decidedAt
      : new Date().toISOString(),
    finding.acceptedRiskDays
  )
    .toISOString()
    .slice(0, 10)
  const defaultReviewOn = formatCalendarDate(defaultReviewDate)
  const reviewOn = riskExpiresOn
    ? formatCalendarDate(riskExpiresOn)
    : defaultReviewOn
  // Shown above each status on hover: what choosing it does.
  const description: Record<MsFindingStatus, string> = {
    OPEN: 'Needs review.',
    FIXED_IN_PRODUCTION: 'The next scan checks it and marks Resolved if fixed.',
    ACCEPTED_RISK: `Ignored by future scans until the expiry date is reached (${reviewOn}).`,
    FALSE_POSITIVE: 'Ignored by all future scans. Never expires.',
    RESOLVED: 'Fixed. Needs review again if a scan finds it.',
    NOT_REPRODUCED: 'Not flagged again. Needs review if a scan flags it.',
  }

  return (
    <SheetSection title='Decision'>
      <FormField
        control={form.control}
        name='status'
        render={({ field }) => (
          <FormItem>
            <div className='flex items-center gap-1.5'>
              <FormLabel>Status</FormLabel>
              <StatusHelp riskDays={finding.acceptedRiskDays} />
            </div>
            <FormControl>
              <SegmentedControl
                value={field.value}
                onValueChange={field.onChange}
                options={statuses.map(value => ({
                  value,
                  label: MS_FINDING_STATUS_LABELS[value],
                  tooltip: description[value],
                }))}
                disabled={disabled}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {status === 'ACCEPTED_RISK' ? (
        <RiskExpiryField
          form={form}
          defaultReviewDate={defaultReviewDate}
          defaultDays={finding.acceptedRiskDays}
          disabled={disabled}
        />
      ) : null}
      {verifying ? (
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <p className='text-muted-foreground text-sm'>
            Waiting for the next scan to confirm the fix.
          </p>
          <VerifyNowButton findingId={finding.id} disabled={disabled} />
        </div>
      ) : null}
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
      {finding.decidedAt ? (
        <p className='text-muted-foreground text-xs'>
          {finding.decidedBy
            ? `Last decided by ${finding.decidedBy}`
            : 'Last changed by a run'}
          , {formatCalendarDate(finding.decidedAt)}.
        </p>
      ) : null}
    </SheetSection>
  )
}
