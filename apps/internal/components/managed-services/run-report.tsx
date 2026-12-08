'use client'

import { useState } from 'react'
import { RefreshCw } from 'lucide-react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@placetostand/ui/accordion'
import { Badge } from '@placetostand/ui/badge'
import { Button } from '@placetostand/ui/button'
import { EmptyState } from '@placetostand/ui/empty-state'
import { Separator } from '@placetostand/ui/separator'

import { BoardSelectionProvider } from '@/components/board/board-selection'
import { SheetSection } from '@/components/sheets/sheet-section'
import { CONCEPT_ICONS } from '@/lib/concept-icons'
import {
  MS_AREA_LABELS,
  msReviewByArea,
  type MsAreaReview,
  type MsAreaSummary,
} from '@/lib/managed-services/areas'
import {
  MS_FOLLOWUP_RESULT_LABELS,
  MS_FOLLOWUP_RESULT_TINTS,
  msFollowupOutcome,
  msFindingRef,
  msFollowupRequest,
} from '@/lib/managed-services/constants'
import type { MsRunDetail } from '@/lib/managed-services/types'
import { reloadSheetRecord } from '@/lib/sheets/record-saved'

import { MsRatingBadge } from './ms-badges'
import { RunGaps } from './run-gaps'
import { RunProgressPanel } from './run-progress'
import { FindingsBulkBar } from './findings-bulk-bar'
import {
  ReviewGroup,
  useDecidedFindings,
  useReviewSelection,
} from './run-review-group'
import { MS_AREA_ICONS, MsReportMarkdown } from './ms-parts'
import { StartReview } from './start-review'

const MUTED_ICON = 'text-muted-foreground size-4 shrink-0'

/**
 * One area's count. The latest report: its open findings (undecided, or fixed
 * and waiting for the next report), from the same queue as the lists below,
 * so the areas add up to them. Otherwise: what that run found.
 */
const areaCount = (
  { findings, flagged, inRun }: MsAreaSummary,
  { thisReport, earlier }: MsAreaReview
) => {
  if (inRun) return `${thisReport + earlier} open`
  const total = findings + flagged
  return `${total} ${total === 1 ? 'finding' : 'findings'}`
}

/**
 * A run's report, built from what the runner returned rather than its
 * Markdown: the verdict, what needs attention, each area, the coordinator's
 * follow-ups and connections. The full Markdown report stays one click away.
 */
export function RunReport({ run }: { run: MsRunDetail }) {
  const titleOf = (key: string) => {
    const item = run.items.find(i => i.key === key)
    return item && `${msFindingRef(item.number)} ${item.title}`
  }
  const areas = run.areas.filter(a => a.ran)
  const unreachable = areas.filter(a => a.unreachable.length)
  const decided = useDecidedFindings(run)
  // One source for the area counts and the lists, so they always agree.
  const fromThisReport = run.review.filter(f => f.inRun)
  const fromEarlier = run.review.filter(f => !f.inRun)
  const reviewByArea = msReviewByArea(run.review)
  const selection = useReviewSelection(run, [fromThisReport, fromEarlier])
  const [refreshing, setRefreshing] = useState(false)
  // Reloads the report from the server (its sheet listens), regrading it
  // from findings' current statuses.
  const refresh = () => {
    setRefreshing(true)
    void reloadSheetRecord('run', run.id).finally(() => setRefreshing(false))
  }

  if (run.status === 'RUNNING') {
    return (
      <SheetSection>
        <RunProgressPanel
          runId={run.id}
          contractId={run.contractId}
          startedAt={run.startedAt}
          expectedMs={run.expectedMs}
          progress={run.progress}
        />
      </SheetSection>
    )
  }
  if (run.status === 'FAILED' && !run.jobs.length) {
    return (
      <SheetSection>
        <EmptyState
          message={`This run didn’t complete: ${run.error ?? 'no reason given'}`}
        />
      </SheetSection>
    )
  }

  return (
    <>
      <SheetSection>
        {run.reason ? <p className='text-sm'>{run.reason}</p> : null}
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
          {areas.map(summary => {
            const { area, rating } = summary
            const Icon = MS_AREA_ICONS[area]
            return (
              <div
                key={area}
                className='bg-muted/40 flex flex-col gap-2 rounded-lg border px-4 py-3'
              >
                <div className='flex items-center gap-2 text-sm font-medium'>
                  <Icon className={MUTED_ICON} aria-hidden />
                  {MS_AREA_LABELS[area]}
                </div>
                {rating ? (
                  <MsRatingBadge rating={rating} />
                ) : (
                  <Badge variant='outline'>Did not complete</Badge>
                )}
                <p className='text-muted-foreground text-xs tabular-nums'>
                  {areaCount(summary, reviewByArea[area])}
                </p>
              </div>
            )
          })}
        </div>
        <RunGaps run={run} />
        {unreachable.map(a => (
          <p key={a.area} className='text-muted-foreground text-xs'>
            {MS_AREA_LABELS[a.area]} is Yellow: {a.unreachable.join(' and ')}{' '}
            couldn’t be reached.
          </p>
        ))}
        {run.state === 'NEW' ? <StartReview runId={run.id} /> : null}
        {run.live ? (
          <div className='flex items-center justify-between gap-3'>
            <p className='text-muted-foreground text-xs'>
              Refresh to update ratings, counts and lists with your decisions.
              Fixed findings resolve in the next scan.
            </p>
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={refresh}
              disabled={refreshing}
            >
              <RefreshCw
                className={refreshing ? 'animate-spin' : undefined}
                aria-hidden
              />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
        ) : run.state === 'STALE' ? (
          <p className='text-muted-foreground text-xs'>
            Stale report. A newer one replaced it, so its rating stays as it
            ran.
          </p>
        ) : null}
      </SheetSection>

      {run.live ? (
        <BoardSelectionProvider selection={selection}>
          <Separator />
          <ReviewGroup
            title='Open from this report'
            items={fromThisReport}
            decided={decided}
            empty='Nothing open from this report.'
          />
          {fromEarlier.length ? (
            <>
              <Separator />
              <ReviewGroup
                title='Open from earlier reports'
                description='Still open, but this report didn’t find them again.'
                items={fromEarlier}
                decided={decided}
              />
            </>
          ) : null}
        </BoardSelectionProvider>
      ) : null}

      {run.followups.length ? (
        <>
          <Separator />
          <SheetSection title='Follow-ups' icon={CONCEPT_ICONS.followUp} list>
            <ul className='flex flex-col gap-4'>
              {run.followups.map((f, i) => {
                const { result, detail } = msFollowupOutcome(f)
                return (
                  <li key={i} className='flex flex-col gap-1 text-sm'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <Badge
                        variant='outline'
                        className={MS_FOLLOWUP_RESULT_TINTS[result]}
                      >
                        {MS_FOLLOWUP_RESULT_LABELS[result]}
                      </Badge>
                      <span className='font-medium'>
                        {msFollowupRequest(f.request, titleOf)}
                      </span>
                    </div>
                    {detail ? (
                      <p className='text-muted-foreground'>{detail}</p>
                    ) : null}
                    {f.why ? (
                      <p className='text-muted-foreground text-xs'>
                        Asked because: {f.why}
                      </p>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </SheetSection>
        </>
      ) : null}

      {run.connections.length ? (
        <>
          <Separator />
          <SheetSection
            title='Connected findings'
            icon={CONCEPT_ICONS.connection}
            list
          >
            <ul className='flex flex-col gap-3'>
              {run.connections.map((c, i) => (
                <li key={i} className='flex flex-col gap-1 text-sm'>
                  <span className='font-medium'>
                    {c.keys.map(k => titleOf(k) ?? k).join(' + ')}
                  </span>
                  <span className='text-muted-foreground'>{c.why}</span>
                </li>
              ))}
            </ul>
          </SheetSection>
        </>
      ) : null}

      {run.reportMarkdown ? (
        <>
          <Separator />
          <Accordion>
            <AccordionItem value='report' className='border-b-0'>
              <AccordionTrigger className='-my-1 py-1 text-sm font-semibold tracking-tight'>
                <span className='flex items-center gap-2'>
                  <CONCEPT_ICONS.report className={MUTED_ICON} aria-hidden />
                  Full report
                </span>
              </AccordionTrigger>
              <AccordionContent className='pt-4 pb-0'>
                <MsReportMarkdown markdown={run.reportMarkdown} />
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </>
      ) : null}
      {/* Last, so it sticks to the bottom of the report as it scrolls. */}
      {run.live ? (
        <FindingsBulkBar
          selection={selection}
          contractId={run.contractId}
          acceptedRiskDays={run.acceptedRiskDays}
          nameOf={id => {
            const f = run.review.find(item => item.id === id)
            return f && `${msFindingRef(f.number)} ${f.title}`
          }}
          inline
          // Rows mark their decision in place; the report reloads on Refresh.
          onDone={() => {}}
        />
      ) : null}
    </>
  )
}
