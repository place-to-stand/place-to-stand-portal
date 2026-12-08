'use client'

import { useEffect, useState } from 'react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@placetostand/ui/accordion'
import { EmptyState } from '@placetostand/ui/empty-state'

import { FindingRecordRow } from '@/components/managed-services/ms-record-rows'
import { SheetRecordList } from '@/components/sheets/sheet-record-row'
import {
  MS_OCCURRENCE_LABELS,
  msSeverityRank,
} from '@/lib/managed-services/constants'
import { subscribeFindingDecided } from '@/lib/managed-services/finding-decided'
import { msSourceLabel } from '@/lib/managed-services/run-areas'
import type { MsFindingStatus, MsRunDetail } from '@/lib/managed-services/types'

import { MsFindingStatusBadge } from './ms-badges'

/** Statuses saved since the report loaded, by finding id. */
export type DecidedFindings = Record<string, MsFindingStatus>

/**
 * Decisions saved while the report is open, so their rows can show them in
 * place. The report's lists and ratings stay as loaded until its Refresh,
 * so a row doesn't move or vanish mid-review.
 */
export function useDecidedFindings(run: MsRunDetail) {
  const [decided, setDecided] = useState<DecidedFindings>({})
  // A reloaded report already has them in its lists and ratings.
  const [loaded, setLoaded] = useState(run)
  if (loaded !== run) {
    setLoaded(run)
    setDecided({})
  }
  useEffect(
    () =>
      subscribeFindingDecided(({ id, status }) =>
        setDecided(previous => ({ ...previous, [id]: status }))
      ),
    []
  )
  return decided
}

/**
 * Undecided findings, most severe first. Collapsible; starts closed. Every
 * row's badge is its severity; an unconfirmed one says so on its detail line
 * ("Code scan · Flagged").
 */
export function ReviewGroup({
  title,
  description,
  items,
  decided,
  empty,
}: {
  title: string
  description?: string
  items: MsRunDetail['review']
  decided: DecidedFindings
  empty?: string
}) {
  return (
    <Accordion>
      <AccordionItem value='review' className='border-b-0'>
        <AccordionTrigger className='-my-1 py-1 text-sm font-semibold tracking-tight'>
          {`${title} (${items.length})`}
        </AccordionTrigger>
        <AccordionContent className='flex flex-col gap-3 pt-3 pb-0'>
          {description ? (
            <p className='text-muted-foreground text-sm'>{description}</p>
          ) : null}
          {items.length ? (
            <SheetRecordList>
              {[...items]
                .sort(
                  (a, b) =>
                    msSeverityRank(a.severity) - msSeverityRank(b.severity)
                )
                .map(f => {
                  const status = decided[f.id]
                  return (
                    <FindingRecordRow
                      key={f.id}
                      finding={f}
                      note={
                        f.latestKind === 'FINDING'
                          ? msSourceLabel(f.key)
                          : `${msSourceLabel(f.key)} · ${MS_OCCURRENCE_LABELS[f.latestKind]}`
                      }
                      badge={
                        status && status !== 'OPEN' ? (
                          <MsFindingStatusBadge status={status} />
                        ) : undefined
                      }
                    />
                  )
                })}
            </SheetRecordList>
          ) : (
            <EmptyState message={empty ?? 'Nothing to review.'} />
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
