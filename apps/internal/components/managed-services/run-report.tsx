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

import { SheetSection } from '@/components/sheets/sheet-section'
import { CONCEPT_ICONS } from '@/lib/concept-icons'
import { MS_AREA_LABELS, msAreaSummaries } from '@/lib/managed-services/areas'
import {
  MS_FOLLOWUP_RESULT_LABELS,
  MS_FOLLOWUP_RESULT_TINTS,
  msFollowupOutcome,
  msFollowupRequest,
} from '@/lib/managed-services/constants'
import type { MsRunDetail } from '@/lib/managed-services/types'

import { MsRatingBadge } from './ms-badges'
import { RunProgressPanel } from './run-progress'
import {
  MS_AREA_ICONS,
  MS_JOB_ICONS,
  MsInlineMarkdown,
  MsReportMarkdown,
} from './ms-parts'

const MUTED_ICON = 'text-muted-foreground size-4 shrink-0'

/**
 * A run's report, built from what the runner returned rather than its
 * Markdown: the verdict, what needs attention, each area, the coordinator's
 * follow-ups and connections. The full Markdown report stays one click away.
 */
export function RunReport({ run }: { run: MsRunDetail }) {
  const titleOf = (key: string) => run.items.find(i => i.key === key)?.title
  const areas = msAreaSummaries(run.jobs, run.items).filter(a => a.ran)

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
          {areas.map(({ area, rating, findings, flagged }) => {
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
                  {findings} {findings === 1 ? 'finding' : 'findings'}
                  {flagged ? ` · ${flagged} flagged` : ''}
                </p>
              </div>
            )
          })}
        </div>
      </SheetSection>

      {run.kind === 'full_report' ? (
        <>
          <Separator />
          <SheetSection title='Needs attention' list>
            {run.attention.length ? (
              <ul className='flex flex-col gap-3'>
                {run.attention.map((a, i) => {
                  const Icon = a.job
                    ? MS_JOB_ICONS[a.job]
                    : CONCEPT_ICONS.report
                  return (
                    <li key={i} className='flex gap-3 text-sm'>
                      <Icon className={`${MUTED_ICON} mt-0.5`} aria-hidden />
                      <MsInlineMarkdown text={a.text} />
                    </li>
                  )
                })}
              </ul>
            ) : (
              <EmptyState message='Nothing needs attention.' />
            )}
          </SheetSection>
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
