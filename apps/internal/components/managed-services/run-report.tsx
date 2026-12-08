'use client'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@placetostand/ui/accordion'
import { Badge } from '@placetostand/ui/badge'
import { EmptyState } from '@placetostand/ui/empty-state'
import { Separator } from '@placetostand/ui/separator'

import { FindingRecordRow } from '@/components/managed-services/ms-record-rows'
import { SheetRecordList } from '@/components/sheets/sheet-record-row'
import { SheetSection } from '@/components/sheets/sheet-section'
import { CONCEPT_ICONS } from '@/lib/concept-icons'
import { MS_AREA_LABELS } from '@/lib/managed-services/areas'
import {
  MS_FOLLOWUP_RESULT_LABELS,
  MS_FOLLOWUP_RESULT_TINTS,
  msFollowupOutcome,
  msFollowupRequest,
  msSeverityRank,
} from '@/lib/managed-services/constants'
import { msSourceLabel } from '@/lib/managed-services/run-areas'
import type { MsRunDetail } from '@/lib/managed-services/types'

import { MsOccurrenceBadge, MsRatingBadge } from './ms-badges'
import { RunGaps } from './run-gaps'
import { RunProgressPanel } from './run-progress'
import { MS_AREA_ICONS, MsReportMarkdown } from './ms-parts'
import { StartReview } from './start-review'

/** Undecided findings, most severe first. Collapsible; starts closed. */
function ReviewGroup({
  title,
  description,
  items,
  empty,
}: {
  title: string
  description?: string
  items: MsRunDetail['review']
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
                .map(f => (
                  <FindingRecordRow
                    key={f.id}
                    finding={f}
                    note={msSourceLabel(f.key)}
                    badge={
                      f.latestKind === 'FINDING' ? undefined : (
                        <MsOccurrenceBadge kind={f.latestKind} />
                      )
                    }
                  />
                ))}
            </SheetRecordList>
          ) : (
            <EmptyState message={empty ?? 'Nothing to review.'} />
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

const MUTED_ICON = 'text-muted-foreground size-4 shrink-0'

const counts = ({ findings, flagged }: { findings: number; flagged: number }) =>
  `${findings} ${findings === 1 ? 'finding' : 'findings'}${flagged ? ` · ${flagged} flagged` : ''}`

/**
 * A run's report, built from what the runner returned rather than its
 * Markdown: the verdict, what needs attention, each area, the coordinator's
 * follow-ups and connections. The full Markdown report stays one click away.
 */
export function RunReport({ run }: { run: MsRunDetail }) {
  const titleOf = (key: string) => run.items.find(i => i.key === key)?.title
  const areas = run.areas.filter(a => a.ran)
  const unreachable = areas.filter(a => a.unreachable.length)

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
          {areas.map(({ area, rating, findings, flagged, inRun }) => {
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
                  {inRun ? 'This report: ' : ''}
                  {counts(inRun ?? { findings, flagged })}
                </p>
                {inRun ? (
                  <p className='text-muted-foreground text-xs tabular-nums'>
                    Open now: {counts({ findings, flagged })}
                  </p>
                ) : null}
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
          <p className='text-muted-foreground text-xs'>
            Ratings update as findings are decided. Fixed findings resolve in
            the next scan.
          </p>
        ) : run.state === 'STALE' ? (
          <p className='text-muted-foreground text-xs'>
            Stale report. A newer one replaced it, so its rating stays as it
            ran.
          </p>
        ) : null}
      </SheetSection>

      {run.live ? (
        <>
          <Separator />
          <ReviewGroup
            title='Findings from this report'
            items={run.review.filter(f => f.inRun)}
            empty='Everything in this report has a decision.'
          />
          {run.review.some(f => !f.inRun) ? (
            <>
              <Separator />
              <ReviewGroup
                title='Findings from earlier reports'
                description='Still open, but this report didn’t find them again.'
                items={run.review.filter(f => !f.inRun)}
              />
            </>
          ) : null}
        </>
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
    </>
  )
}
