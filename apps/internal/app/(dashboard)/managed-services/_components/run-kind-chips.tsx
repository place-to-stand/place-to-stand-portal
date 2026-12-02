'use client'

import { useId } from 'react'
import { Check } from 'lucide-react'

import { Checkbox } from '@placetostand/ui/checkbox'

import {
  MS_JOB_VALUES,
  MS_RUN_KIND_LABELS,
} from '@/lib/managed-services/constants'
import type { MsJob, MsRunKind } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'

/** The jobs a selection runs: a full report runs all of them. */
const jobsOf = (value: MsRunKind[]): MsJob[] =>
  value.includes('full_report')
    ? [...MS_JOB_VALUES]
    : MS_JOB_VALUES.filter(job => value.includes(job))

/** Every job picked is a full report (it adds the combined report). */
const toValue = (jobs: MsJob[]): MsRunKind[] =>
  jobs.length === MS_JOB_VALUES.length ? ['full_report'] : jobs

/**
 * Which reports a schedule runs: a Full report checkbox over one chip per
 * job, so it shows exactly what runs. Checking Full report picks every job;
 * picking every job by hand checks it. Some jobs picked shows it half-checked.
 */
export function RunKindChips({
  value,
  onChange,
  disabled,
}: {
  value: MsRunKind[]
  onChange: (value: MsRunKind[]) => void
  disabled?: boolean
}) {
  const id = useId()
  const jobs = jobsOf(value)
  const full = jobs.length === MS_JOB_VALUES.length

  const toggle = (job: MsJob) =>
    onChange(
      toValue(
        jobs.includes(job)
          ? jobs.filter(j => j !== job)
          : MS_JOB_VALUES.filter(j => j === job || jobs.includes(j))
      )
    )

  return (
    <div className='space-y-3'>
      <div className='flex items-center gap-2'>
        <Checkbox
          id={`${id}-full`}
          checked={full}
          indeterminate={!full && jobs.length > 0}
          onCheckedChange={checked => onChange(checked ? ['full_report'] : [])}
          disabled={disabled}
        />
        <label htmlFor={`${id}-full`} className='text-sm'>
          Full report
          <span className='text-muted-foreground'>
            {' '}
            (every job, plus one combined report)
          </span>
        </label>
      </div>
      <div role='group' aria-label='Jobs' className='flex flex-wrap gap-2'>
        {MS_JOB_VALUES.map(job => {
          const on = jobs.includes(job)
          return (
            <button
              key={job}
              type='button'
              aria-pressed={on}
              disabled={disabled}
              onClick={() => toggle(job)}
              className={cn(
                'focus-visible:ring-ring/50 inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:outline-none disabled:opacity-50',
                on
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              )}
            >
              {on ? <Check className='size-3.5' aria-hidden /> : null}
              {MS_RUN_KIND_LABELS[job]}
            </button>
          )
        })}
      </div>
    </div>
  )
}
