'use client'

import type { ReactNode } from 'react'
import { HelpCircle } from 'lucide-react'

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@placetostand/ui/tooltip'

/**
 * A small ? after a label that explains it on hover or focus. Keep it to a
 * line or two, or a short list.
 */
export function HelpTip({
  label,
  children,
}: {
  /** What it explains, for its accessible name ("About Cost"). */
  label: string
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type='button'
          aria-label={`About ${label}`}
          className='text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex shrink-0 rounded-full align-middle outline-none focus-visible:ring-2'
        >
          <HelpCircle className='size-3.5' aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent className='flex max-w-64 flex-col gap-1 text-left [&_li]:ms-3.5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-0.5'>
        {children}
      </TooltipContent>
    </Tooltip>
  )
}
