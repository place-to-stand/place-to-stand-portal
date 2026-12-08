'use client'

import { useId } from 'react'
import { useRouter } from 'next/navigation'

import { EmptyState } from '@placetostand/ui/empty-state'
import {
  WidgetRecordRow,
  WidgetRecordRowText,
} from '@/components/ui/widget-record-row'
import type { PaletteRecord } from '@/lib/command-palette/types'
import { useRecentRecords } from '@/lib/command-palette/recent-items'
import { CLIENT_BILLING_TYPE_SELECT_OPTIONS } from '@/lib/companies/billing/billing-types'
import { ENTITIES } from '@/lib/entity-accents'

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
          {items.map(record => (
            <WidgetRecordRow
              key={`${record.entity}-${record.id}`}
              entity={record.entity}
              title={record.title}
              subtitle={
                <WidgetRecordRowText>{describe(record)}</WidgetRecordRowText>
              }
              open={{ onClick: () => router.push(record.href) }}
              label={`Open ${ENTITIES[record.entity].label.toLowerCase()}: ${record.title}`}
            />
          ))}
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

/**
 * The second line. Every row gets one so the list lines up: a record with
 * no detail (a company) says what it is, and a client adds how it's billed.
 */
function describe(record: PaletteRecord): string {
  if (record.detail) return record.detail
  const kind = ENTITIES[record.entity].label
  const billing = CLIENT_BILLING_TYPE_SELECT_OPTIONS.find(
    option => option.value === record.billingType
  )?.label
  return billing ? `${kind} · ${billing}` : kind
}
