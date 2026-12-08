'use client'

import { ExternalLink } from 'lucide-react'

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
  MS_TIMESTAMP_STYLE,
  msFollowupOutcome,
} from '@/lib/managed-services/constants'
import { toTitleCase } from '@/lib/managed-services/title-case'
import { msSourceLabel } from '@/lib/managed-services/run-areas'
import type { MsFindingDetail, MsFoundIn } from '@/lib/managed-services/types'

import { MsOccurrenceBadge, MsSeverityBadge } from './ms-badges'
import { MS_KV_GRID, MsKv } from './ms-parts'

/** The repo or service project, opening it on GitHub, Vercel or Supabase when we can. */
function FoundIn({ foundIn }: { foundIn: MsFoundIn }) {
  if (!foundIn.href) return foundIn.label
  return (
    <a
      href={foundIn.href}
      target='_blank'
      rel='noopener noreferrer'
      className='inline-flex items-center gap-1 hover:underline'
    >
      {foundIn.label}
      <ExternalLink className='size-3.5 shrink-0' aria-hidden />
    </a>
  )
}

/** What the finding is: where it came from, how bad, what the latest run said. */
export function FindingSummary({ finding }: { finding: MsFindingDetail }) {
  return (
    <SheetSection>
      {finding.foundIn ? (
        <dl>
          <MsKv
            label='Found in'
            value={<FoundIn foundIn={finding.foundIn} />}
          />
        </dl>
      ) : null}
      <dl className='grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4'>
        <MsKv
          label='Severity'
          value={<MsSeverityBadge severity={finding.severity} />}
        />
        <MsKv
          label='Latest result'
          value={<MsOccurrenceBadge kind={finding.latestKind} />}
        />
        <MsKv label='Source' value={msSourceLabel(finding.key)} />
        <MsKv
          label='Last seen'
          value={formatCalendarDate(finding.lastSeenAt, MS_TIMESTAMP_STYLE)}
        />
      </dl>
    </SheetSection>
  )
}

/** The runner's own words, set apart from the section title as data. */
const RUNNER_TEXT =
  'text-muted-foreground border-border border-l-2 pl-3 text-sm leading-relaxed break-words whitespace-pre-wrap'

export function FindingEvidence({ finding }: { finding: MsFindingDetail }) {
  return (
    <>
      {/* The title again: the one in the sheet header is easy to miss. */}
      <SheetSection title='Finding'>
        <p className={RUNNER_TEXT}>{toTitleCase(finding.title)}</p>
      </SheetSection>
      <Separator />
      <SheetSection title='Evidence'>
        <p className={RUNNER_TEXT}>{finding.evidence}</p>
      </SheetSection>
      {finding.suggestedFix ? (
        <>
          <Separator />
          <SheetSection title='Suggested fix'>
            <p className={RUNNER_TEXT}>{finding.suggestedFix}</p>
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
        <AccordionContent className='flex flex-col gap-4 pt-4 pb-0'>
          <dl className={MS_KV_GRID}>
            <MsKv
              wide
              label='Key'
              value={<code className='text-xs'>{finding.key}</code>}
            />
            <MsKv
              label='First seen'
              value={formatCalendarDate(
                finding.firstSeenAt,
                MS_TIMESTAMP_STYLE
              )}
            />
          </dl>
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
