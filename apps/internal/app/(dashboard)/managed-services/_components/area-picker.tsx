'use client'

import { useId } from 'react'
import { Check } from 'lucide-react'

import { Checkbox } from '@placetostand/ui/checkbox'
import { SegmentedControl } from '@placetostand/ui/segmented-control'

import {
  MS_AREA_LABELS,
  MS_AREA_VALUES,
  type MsArea,
} from '@/lib/managed-services/areas'
import {
  MS_CODE_SCAN_LABELS,
  MS_CODE_SCAN_VALUES,
  msIsFullReport,
  msSortAreas,
  type MsCodeScan,
  type MsSelection,
} from '@/lib/managed-services/run-areas'
import { cn } from '@/lib/utils'

/** What each area answers, under its chip's group. */
const AREA_HINTS: Record<MsArea, string> = {
  code: 'code scan, GitHub activity, deploy and access changes',
  intrusion: 'is anyone trying to get in',
  health: 'are the apps up and working',
}

/**
 * Which areas a run or schedule covers: a Full report checkbox over one chip
 * per area, so it shows exactly what runs. Checking Full report picks every
 * area; picking every area by hand checks it; some picked shows it
 * half-checked. With Code picked, how deep its scan goes.
 */
export function AreaPicker({
  value,
  onChange,
  disabled,
}: {
  value: MsSelection
  onChange: (value: MsSelection) => void
  disabled?: boolean
}) {
  const id = useId()
  const { areas, codeScan } = value
  const full = msIsFullReport(areas)

  const toggle = (area: MsArea) =>
    onChange({
      ...value,
      areas: areas.includes(area)
        ? areas.filter(a => a !== area)
        : msSortAreas([...areas, area]),
    })

  return (
    <div className='space-y-3'>
      <div className='flex items-center gap-2'>
        <Checkbox
          id={`${id}-full`}
          checked={full}
          indeterminate={!full && areas.length > 0}
          onCheckedChange={checked =>
            onChange({ ...value, areas: checked ? [...MS_AREA_VALUES] : [] })
          }
          disabled={disabled}
        />
        <label htmlFor={`${id}-full`} className='text-sm'>
          Full report
          <span className='text-muted-foreground'>
            {' '}
            (every area, plus one combined report)
          </span>
        </label>
      </div>
      <div role='group' aria-label='Areas' className='flex flex-wrap gap-2'>
        {MS_AREA_VALUES.map(area => {
          const on = areas.includes(area)
          return (
            <button
              key={area}
              type='button'
              aria-pressed={on}
              disabled={disabled}
              onClick={() => toggle(area)}
              className={cn(
                'focus-visible:ring-ring/50 inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:outline-none disabled:opacity-50',
                on
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              )}
            >
              {on ? <Check className='size-3.5' aria-hidden /> : null}
              {MS_AREA_LABELS[area]}
            </button>
          )
        })}
      </div>
      {areas.length ? (
        <p className='text-muted-foreground text-xs'>
          {areas.map(a => `${MS_AREA_LABELS[a]}: ${AREA_HINTS[a]}`).join('. ')}.
        </p>
      ) : null}
      {areas.includes('code') ? (
        <div className='space-y-1.5'>
          <p id={`${id}-scan`} className='text-sm font-medium'>
            Code scan
          </p>
          <SegmentedControl<MsCodeScan>
            aria-labelledby={`${id}-scan`}
            value={codeScan}
            onValueChange={next => onChange({ ...value, codeScan: next })}
            options={MS_CODE_SCAN_VALUES.map(v => ({
              value: v,
              label: MS_CODE_SCAN_LABELS[v],
            }))}
            disabled={disabled}
          />
          <p className='text-muted-foreground text-xs'>
            {codeScan === 'changes'
              ? 'Reviews only files changed since the last scan. Checks and advisories still cover everything.'
              : 'Reviews the whole codebase. Costs the most of any area.'}
          </p>
        </div>
      ) : null}
    </div>
  )
}
