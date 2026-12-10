'use client'

import { useState } from 'react'
import { RefreshCw } from 'lucide-react'

import { Badge } from '@placetostand/ui/badge'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import { EmptyState } from '@placetostand/ui/empty-state'
import { Separator } from '@placetostand/ui/separator'

import { BoardSelectionProvider } from '@/components/board/board-selection'
import { SheetSection } from '@/components/sheets/sheet-section'
import { ENTITY_ICONS } from '@/lib/entity-accents'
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
  type SeverityOrder,
  useDecidedFindings,
  useTaskedReview,
  useReviewSelection,
} from './run-review-group'
import { MS_AREA_ICONS } from './ms-parts'
import { FindingsToolbar } from './run-findings-toolbar'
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
  // Tasks made since it loaded show on their rows at once.
  const { review, changed: tasked } = useTaskedReview(run)
  // One source for the area counts and the lists, so they always agree.
  const fromThisReport = review.filter(f => f.inRun)
  const fromEarlier = review.filter(f => !f.inRun)
  const reviewByArea = msReviewByArea(run.review)
  const [order, setOrder] = useState<SeverityOrder>('high-first')
  const selection = useReviewSelection(
    run,
    [fromThisReport, fromEarlier],
    order
  )
  const [refreshing, setRefreshing] = useState(false)
  // Decisions saved since the report loaded: its lists, counts and ratings
  // are behind until Refresh (the reports list's To review already moved).
  const decisions = run.review.filter(
    f => decided[f.id] && decided[f.id] !== f.status
  ).length
  const pending = decisions + tasked
  const [findingsTab, setFindingsTab] = useState('this')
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
      <SheetSection title='Summary' size='lg'>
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
        {run.state === 'NEW' ? (
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='text-muted-foreground text-xs'>
              New: nobody has started reviewing this report.
            </p>
            <StartReview runId={run.id} />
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
          <SheetSection
            title='Findings'
            icon={ENTITY_ICONS.finding}
            size='lg'
            // Same 16px under the heading as Summary, though it has an action.
            className='gap-4'
            action={
              <>
                {pending ? (
                  <span className='text-muted-foreground text-right text-xs'>
                    Refresh to apply {pending}{' '}
                    {tasked
                      ? pending === 1
                        ? 'change'
                        : 'changes'
                      : pending === 1
                        ? 'decision'
                        : 'decisions'}
                  </span>
                ) : null}
                <RowActionButton
                  label='Refresh'
                  variant={pending ? 'default' : 'outline'}
                  onClick={refresh}
                  disabled={refreshing}
                  icon={
                    <RefreshCw
                      className={refreshing ? 'animate-spin' : undefined}
                      aria-hidden
                    />
                  }
                />
              </>
            }
          >
            <FindingsToolbar
              tab={findingsTab}
              onTab={setFindingsTab}
              thisCount={fromThisReport.length}
              earlierCount={fromEarlier.length}
              order={order}
              onOrder={setOrder}
            />
            {findingsTab === 'earlier' && fromEarlier.length ? (
              <ReviewGroup
                items={fromEarlier}
                order={order}
                decided={decided}
              />
            ) : (
              <ReviewGroup
                items={fromThisReport}
                order={order}
                decided={decided}
                empty='Nothing open from this report.'
              />
            )}
          </SheetSection>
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
