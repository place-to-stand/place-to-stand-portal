'use client'

import { useId } from 'react'

import { EmptyState } from '@placetostand/ui/empty-state'
import {
  WidgetRecordRow,
  WidgetRecordRowText,
} from '@/components/ui/widget-record-row'
import type { PaletteRecord } from '@/lib/command-palette/types'
import { useRecentRecords } from '@/lib/command-palette/recent-items'
import { CLIENT_BILLING_TYPE_SELECT_OPTIONS } from '@/lib/companies/billing/billing-types'
import { ENTITIES } from '@/lib/entity-accents'
import { parseSheetStack } from '@/lib/sheets/stack'
import type { SheetTarget } from '@/lib/sheets/use-sheet-link'

import { WidgetCard } from './widget-card'

/** How many recent items Home lists. */
const WIDGET_RECENT_COUNT = 8

/**
 * The records you opened lately, newest first. Same list as ⌘K's Recent
 * group, kept in this browser.
 */
export function RecentItemsWidget({ className }: { className?: string }) {
  const id = useId()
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
              open={openOf(record)}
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
 * A record with a sheet opens it over Home, as My tasks and My aging leads
 * do; going to its list page would load a whole page first. A lead's task
 * opens alone, as in My tasks. A project opens its board, or its sheet when
 * it has no board.
 */
function openOf(
  record: PaletteRecord
): { sheet: SheetTarget } | { href: string } {
  const top = parseSheetStack(
    new URL(record.href, 'http://local').searchParams
  ).at(-1)
  return top && top.value === record.id
    ? { sheet: { entity: top.entity, id: top.value } }
    : { href: record.href }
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
