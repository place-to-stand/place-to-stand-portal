'use client'

import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react'

import { Button } from '@placetostand/ui/button'

import { SheetSwitch } from '@/components/sheets/sheet-switch'

import type { SeverityOrder } from './run-review-group'

/**
 * The row over a run's findings: This report / Earlier reports on the left
 * (only when earlier ones are open), the severity order on the right.
 */
export function FindingsToolbar({
  tab,
  onTab,
  thisCount,
  earlierCount,
  order,
  onOrder,
}: {
  tab: string
  onTab: (tab: string) => void
  thisCount: number
  earlierCount: number
  order: SeverityOrder
  onOrder: (order: SeverityOrder) => void
}) {
  const highFirst = order === 'high-first'
  return (
    <div className='flex flex-wrap items-center justify-between gap-3'>
      {earlierCount ? (
        <SheetSwitch
          label='Open from'
          size='list'
          value={tab}
          onChange={onTab}
          options={[
            { value: 'this', label: `This report (${thisCount})` },
            { value: 'earlier', label: `Earlier reports (${earlierCount})` },
          ]}
        />
      ) : (
        <span />
      )}
      <Button
        type='button'
        size='sm'
        variant='ghost'
        onClick={() => onOrder(highFirst ? 'low-first' : 'high-first')}
      >
        {highFirst ? (
          <ArrowDownWideNarrow aria-hidden />
        ) : (
          <ArrowUpNarrowWide aria-hidden />
        )}
        {highFirst ? 'Severity: high to low' : 'Severity: low to high'}
      </Button>
    </div>
  )
}
