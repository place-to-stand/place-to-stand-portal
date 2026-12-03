'use client'

import { HelpCircle } from 'lucide-react'

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@placetostand/ui/tooltip'

import {
  MS_REPORT_STATE_HELP,
  MS_REPORT_STATE_LABELS,
  MS_REPORT_STATE_VALUES,
} from '@/lib/managed-services/report-state'

/** What each report state means and how a report moves between them. */
export function ReportStateHelp() {
  return (
    <Tooltip delayDuration={100}>
      <TooltipTrigger asChild>
        <button
          type='button'
          aria-label='What each state means'
          className='text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-2'
        >
          <HelpCircle className='size-3.5' />
        </button>
      </TooltipTrigger>
      <TooltipContent side='bottom' className='max-w-80'>
        <dl className='flex flex-col gap-1.5 text-left font-normal'>
          {MS_REPORT_STATE_VALUES.map(s => (
            <div key={s}>
              <dt className='font-medium'>{MS_REPORT_STATE_LABELS[s]}</dt>
              <dd className='opacity-80'>{MS_REPORT_STATE_HELP[s]}</dd>
            </div>
          ))}
        </dl>
      </TooltipContent>
    </Tooltip>
  )
}
