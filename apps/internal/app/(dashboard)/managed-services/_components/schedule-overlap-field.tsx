'use client'

import { useId } from 'react'
import { TriangleAlert } from 'lucide-react'

import { SegmentedControl } from '@placetostand/ui/segmented-control'

import { MS_AREA_LABELS } from '@/lib/managed-services/areas'
import { msSelectionLabel } from '@/lib/managed-services/run-areas'
import {
  msScheduleLabel,
  type MsOverlapChoice,
  type MsScheduleOverlap,
} from '@/lib/managed-services/schedule-plan'

/**
 * Which other schedules a schedule shares jobs with, and the decision on
 * days both run: run both, or skip this one (only when another runs
 * everything it does).
 */
export function ScheduleOverlapField({
  overlaps,
  value,
  onChange,
  error,
  disabled,
}: {
  overlaps: MsScheduleOverlap[]
  value: MsOverlapChoice | null
  onChange: (value: MsOverlapChoice | null) => void
  error: string | null
  disabled?: boolean
}) {
  const id = useId()
  const canSkip = overlaps.some(o => o.covers)
  const skippable = overlaps.filter(o => o.coveredByThis)
  // Name the schedule it would skip: the covered one, else the one overlap.
  const named = skippable.length ? skippable : overlaps
  const others =
    named.length === 1
      ? msSelectionLabel(named[0].schedule.selection)
      : 'the others'
  return (
    <div className='border-warning/40 bg-warning/5 space-y-3 rounded-md border p-3'>
      <div className='flex gap-2 text-sm'>
        <TriangleAlert
          className='text-warning mt-0.5 size-4 shrink-0'
          aria-hidden
        />
        <div className='space-y-1'>
          <p className='font-medium'>Overlaps another schedule</p>
          <ul className='text-muted-foreground space-y-1'>
            {overlaps.map(o => (
              <li key={o.schedule.id}>
                {o.areas.map(a => MS_AREA_LABELS[a]).join(', ')} also{' '}
                {o.areas.length > 1 ? 'run' : 'runs'} in{' '}
                <span className='text-foreground'>
                  {msScheduleLabel(o.schedule)}
                </span>
                {o.sameDays
                  ? `, on the same day ${o.sameDays} ${o.sameDays > 1 ? 'times' : 'time'} in the next 8 weeks.`
                  : '.'}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className='space-y-2'>
        <p id={id} className='text-sm font-medium'>
          When they run on the same day
        </p>
        <SegmentedControl<MsOverlapChoice | ''>
          aria-labelledby={id}
          value={value ?? ''}
          onValueChange={next => onChange(next || null)}
          options={[
            { value: 'RUN_BOTH', label: 'Run both' },
            { value: 'SKIP', label: 'Skip this one', disabled: !canSkip },
            {
              value: 'SKIP_OTHER',
              label: `Skip ${others}`,
              disabled: !skippable.length,
            },
          ]}
          disabled={disabled}
        />
        <p
          className={
            error ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'
          }
        >
          {error ??
            (value === 'RUN_BOTH'
              ? 'Both run, so shared jobs run twice that day.'
              : value === 'SKIP'
                ? 'This schedule doesn’t run on days another already runs everything it does.'
                : value === 'SKIP_OTHER'
                  ? `${others[0].toUpperCase()}${others.slice(1)} doesn’t run on days this schedule runs; this one already covers it.`
                  : 'Pick one to save. A schedule can only be skipped for one that runs everything it does.')}
        </p>
      </div>
    </div>
  )
}
