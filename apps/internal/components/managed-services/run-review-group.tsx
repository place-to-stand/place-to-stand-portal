'use client'

import { useEffect, useMemo, useState } from 'react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@placetostand/ui/accordion'
import { EmptyState } from '@placetostand/ui/empty-state'

import { useBoardSelection } from '@/components/board/board-selection'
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

/** A Fixed in production finding's note: it still grades until confirmed. */
const FIXED_WAITING = 'Fixed in production, waiting for the next report'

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

type ReviewItems = MsRunDetail['review']

/** Most severe first: the order the lists show. */
const bySeverity = (items: ReviewItems) =>
  [...items].sort(
    (a, b) => msSeverityRank(a.severity) - msSeverityRank(b.severity)
  )

/**
 * The open findings picked for a bulk decision. Each list is a board
 * column: Shift-click picks a range down one list, ⌘-click (Ctrl) one
 * finding, a plain click opens it. Only the latest report's lists select.
 */
export function useReviewSelection(run: MsRunDetail, lists: ReviewItems[]) {
  const columns = useMemo(
    () => lists.map(items => bySeverity(items).map(f => f.id)),
    [lists]
  )
  return useBoardSelection(columns, run.live)
}

/**
 * Findings still in the grade, most severe first. Collapsible; starts
 * closed. Every row's badge is its severity (or a decision saved since the
 * report loaded); its detail line says when it's unconfirmed ("Code scan ·
 * Flagged") or marked fixed and waiting for the next report.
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
  items: ReviewItems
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
              {bySeverity(items).map(f => {
                const status = decided[f.id]
                return (
                  <FindingRecordRow
                    key={f.id}
                    finding={f}
                    note={[
                      msSourceLabel(f.key),
                      f.latestKind === 'FINDING'
                        ? null
                        : MS_OCCURRENCE_LABELS[f.latestKind],
                      f.status === 'FIXED_IN_PRODUCTION' ? FIXED_WAITING : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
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
