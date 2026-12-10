'use client'

import { Tabs, TabsList, TabsTrigger } from '@placetostand/ui/tabs'

import { cn } from '@/lib/utils'

/**
 * A two-or-more-way switch built on the shared Tabs. `compact` (default):
 * small, with a muted label beside it. `list`: the Tabs' full height with
 * roomier tabs and no visible label (it stays the accessible name), for
 * switching a sheet's main list (a run's Findings).
 */
export function SheetSwitch({
  label,
  options,
  value,
  onChange,
  size = 'compact',
}: {
  label: string
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  size?: 'compact' | 'list'
}) {
  const list = size === 'list'
  return (
    <div className='flex items-center gap-2'>
      {list ? null : (
        <span aria-hidden='true' className='text-muted-foreground text-xs'>
          {label}
        </span>
      )}
      <Tabs value={value} onValueChange={next => onChange(String(next))}>
        <TabsList aria-label={label} className={list ? 'h-9' : 'h-7 p-0.5'}>
          {options.map(option => (
            <TabsTrigger
              key={option.value}
              value={option.value}
              className={cn(list ? 'px-3' : 'px-2 text-xs')}
            >
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  )
}
