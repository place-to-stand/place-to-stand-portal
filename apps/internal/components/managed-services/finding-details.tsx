'use client'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@placetostand/ui/accordion'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { Separator } from '@placetostand/ui/separator'

import { RunRecordRow } from '@/components/managed-services/ms-record-rows'
import { SheetRecordList } from '@/components/sheets/sheet-record-row'
import { SheetSection } from '@/components/sheets/sheet-section'
import { CONCEPT_ICONS } from '@/lib/concept-icons'
import {
  MS_RUN_KIND_LABELS,
  MS_TIMESTAMP_STYLE,
  msFollowupOutcome,
} from '@/lib/managed-services/constants'
import type { MsFindingDetail } from '@/lib/managed-services/types'

import { MsOccurrenceBadge, MsSeverityBadge } from './ms-badges'
import { MS_KV_GRID, MsKv } from './ms-parts'

/** What the finding is: where it came from, how bad, what the latest run said. */
export function FindingSummary({ finding }: { finding: MsFindingDetail }) {
  return (
    <SheetSection>
      <dl className={MS_KV_GRID}>
        <MsKv label='Contract' value={finding.contractName} />
        <MsKv label='Job' value={MS_RUN_KIND_LABELS[finding.job]} />
        <MsKv
          label='Severity'
          value={<MsSeverityBadge severity={finding.severity} />}
        />
        <MsKv
          label='Latest result'
          value={<MsOccurrenceBadge kind={finding.latestKind} />}
        />
        <MsKv
          label='First seen'
          value={formatCalendarDate(finding.firstSeenAt, MS_TIMESTAMP_STYLE)}
        />
        <MsKv
          label='Last seen'
          value={formatCalendarDate(finding.lastSeenAt, MS_TIMESTAMP_STYLE)}
        />
        <MsKv
          wide
          label='Key'
          value={<code className='text-xs'>{finding.key}</code>}
        />
      </dl>
    </SheetSection>
  )
}

export function FindingEvidence({ finding }: { finding: MsFindingDetail }) {
  return (
    <>
      <SheetSection title='Evidence'>
        <p className='text-sm whitespace-pre-wrap'>{finding.evidence}</p>
      </SheetSection>
      {finding.suggestedFix ? (
        <>
          <Separator />
          <SheetSection title='Suggested fix'>
            <p className='text-sm whitespace-pre-wrap'>
              {finding.suggestedFix}
            </p>
          </SheetSection>
        </>
      ) : null}
    </>
  )
}

/**
 * Every report (run) that found this finding, newest first, with what each
 * said. Collapsed, like a sheet's Activity: it's history, not the decision.
 */
export function FindingHistory({ finding }: { finding: MsFindingDetail }) {
  return (
    <Accordion>
      <AccordionItem value='reports' className='border-b-0'>
        <AccordionTrigger className='-my-1 py-1 text-sm font-semibold tracking-tight'>
          <span className='flex items-center gap-2'>
            <CONCEPT_ICONS.report
              className='text-muted-foreground size-4 shrink-0'
              aria-hidden
            />
            Found in reports ({finding.history.length})
          </span>
        </AccordionTrigger>
        <AccordionContent className='pt-4 pb-0'>
          <SheetRecordList>
            {finding.history.map(h => (
              <RunRecordRow
                key={h.runId}
                run={{ id: h.runId, kind: h.runKind, startedAt: h.startedAt }}
                // A dismissal's evidence is the runner's outcome text; show
                // the verifier's reason instead.
                note={
                  h.kind === 'DISMISSED'
                    ? msFollowupOutcome({ outcome: h.evidence }).detail ||
                      h.evidence
                    : h.evidence
                }
                badge={<MsOccurrenceBadge kind={h.kind} />}
              />
            ))}
          </SheetRecordList>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
