'use client'

import { useId } from 'react'
import { useRouter } from 'next/navigation'

import { EmptyState } from '@placetostand/ui/empty-state'
import { RecordRowButton } from '@/components/ui/record-row-button'
import { useRecentRecords } from '@/lib/command-palette/recent-items'
import { ENTITY_ACCENTS, ENTITY_ICONS } from '@/lib/entity-accents'
import { cn } from '@/lib/utils'

import { WidgetCard } from './widget-card'

/** How many recent items Home lists. */
const WIDGET_RECENT_COUNT = 8

/**
 * The records you opened lately, newest first. Same list as ⌘K's Recent
 * group, kept in this browser.
 */
export function RecentItemsWidget({ className }: { className?: string }) {
  const id = useId()
  const router = useRouter()
  const { records, isLoading } = useRecentRecords()
  const items = (records ?? []).slice(0, WIDGET_RECENT_COUNT)

  return (
    <WidgetCard id={id} title='Recent items' className={className}>
      {items.length > 0 ? (
        <ul className='divide-y'>
          {items.map(record => {
            const Icon = ENTITY_ICONS[record.entity]
            return (
              <li key={`${record.entity}-${record.id}`}>
                <RecordRowButton
                  onClick={() => router.push(record.href)}
                  leading={
                    <Icon
                      data-accent=''
                      aria-hidden
                      className={cn(
                        'size-4 shrink-0',
                        ENTITY_ACCENTS[record.entity].icon
                      )}
                    />
                  }
                  title={record.title}
                  subtitle={record.detail}
                />
              </li>
            )
          })}
        </ul>
      ) : (
        <div className='p-4'>
          <EmptyState
            message={
              isLoading
                ? 'Loading…'
                : 'Records you open show up here, newest first.'
            }
          />
        </div>
      )}
    </WidgetCard>
  )
}
