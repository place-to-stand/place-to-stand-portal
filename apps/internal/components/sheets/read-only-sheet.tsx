'use client'

import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { SHEET_SIDE_COLUMN_CLASSES } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

/**
 * The shared body of a read-only record sheet that came in from a website
 * (a form submission, a feedback report): what the visitor sent on the left
 * with the footer's actions under it, and the linked record, state and
 * technical trail on the right. Below lg they stack into one scroll with
 * the footer pinned to the bottom.
 */
export function ReadOnlySheetBody({
  main,
  footer,
  side,
}: {
  main: ReactNode
  /** Null when the record has no action left (its footer would be empty). */
  footer: ReactNode
  side: ReactNode
}) {
  return (
    <div className='flex min-h-0 flex-1 max-lg:flex-col max-lg:overflow-y-auto'>
      <div className='flex flex-1 flex-col overflow-hidden max-lg:contents lg:border-r'>
        <div className='flex flex-1 flex-col gap-6 px-6 pt-6 pb-8 lg:overflow-y-auto [&>*]:shrink-0'>
          {main}
        </div>
        {footer ? (
          <div className='max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:order-last'>
            {footer}
          </div>
        ) : null}
      </div>
      <div
        className={cn(
          'bg-muted/20 flex-shrink-0 max-lg:border-t lg:overflow-y-auto',
          SHEET_SIDE_COLUMN_CLASSES.even
        )}
      >
        <div className='flex flex-col gap-6 px-6 pt-6 pb-8'>{side}</div>
      </div>
    </div>
  )
}

/** A two-column grid of label-over-value facts. */
export function SheetFacts({ children }: { children: ReactNode }) {
  return (
    <dl className='grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2'>
      {children}
    </dl>
  )
}

/** One label-over-value cell of `SheetFacts`; empty values show a dash. */
export function SheetFact({
  label,
  value,
  wide = false,
}: {
  label: string
  value: ReactNode
  /** Span both columns, for long unbroken values (user agent, keys). */
  wide?: boolean
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', wide && 'sm:col-span-2')}>
      <dt className='text-muted-foreground text-xs'>{label}</dt>
      {/* min-w-0 + break-words let long unbroken tokens (GCLIDs, URLs)
          wrap instead of forcing horizontal overflow. */}
      <dd className='min-w-0 text-sm break-words'>
        {value === null || value === undefined || value === '' ? '—' : value}
      </dd>
    </div>
  )
}

/**
 * Small icon-led facts under a sheet's badges (when it started, who handled
 * it). Each item never breaks inside, so a narrow sheet wraps between them.
 */
export function SheetMetaList({ children }: { children: ReactNode }) {
  return (
    <ul className='text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs'>
      {children}
    </ul>
  )
}

export function SheetMetaItem({
  icon: Icon,
  children,
}: {
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <li className='flex items-center gap-1.5 whitespace-nowrap'>
      <Icon className='size-3.5 shrink-0' aria-hidden='true' />
      <span>{children}</span>
    </li>
  )
}
