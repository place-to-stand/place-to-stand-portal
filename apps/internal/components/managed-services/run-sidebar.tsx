'use client'

import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@placetostand/ui/accordion'
import { formatCurrency } from '@placetostand/ui/numbers'

import { MS_AREA_LABELS } from '@/lib/managed-services/areas'
import { MS_CODE_SCAN_LABELS } from '@/lib/managed-services/run-areas'
import { msUnscannedRepos } from '@/lib/managed-services/run-health'
import type { MsRunDetail } from '@/lib/managed-services/types'

import { MsRow, msHumanize } from './ms-parts'
import {
  RunHealthPanel,
  RunTimeline,
  msRunHealthSummary,
} from './run-health-panel'
import {
  RunCodeScanned,
  RunServices,
  RunTraceCounts,
  msServiceTroubled,
  msServicesSummary,
  StartedBy,
} from './run-trace'
import { HelpTip } from '@/components/ui/help-tip'

import { CODE_SCANNED_HELP } from './run-sidebar-help'
import { cn } from '@/lib/utils'

/** Each model setting's role, in the order the run uses them. */
const MODEL_ROLES: Record<string, string> = {
  model: 'Reviewer',
  verifyModel: 'Verifier',
  synthModel: 'Write-ups',
  coordinatorModel: 'Coordinator',
}

/** Each gateway spend role as people say it; areas by their name. */
const COST_ROLES: Record<string, string> = {
  scan_review: 'Code review',
  scan_deep_dive: 'Flag checks',
  scan_summary: 'Scan write-up',
  coordinator: 'Coordinator',
  ...MS_AREA_LABELS,
}

const modelRole = (key: string) =>
  MODEL_ROLES[key] ?? msHumanize(key.replace(/Model$/, ''))

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`

/** A model id that wraps only after its provider: "anthropic/ claude-…". */
function ModelId({ id }: { id: string }) {
  const slash = id.lastIndexOf('/')
  return (
    <code className='text-xs'>
      {slash > 0 ? (
        <>
          <span className='text-muted-foreground'>
            {id.slice(0, slash + 1)}
          </span>
          <wbr />
        </>
      ) : null}
      <span className='whitespace-nowrap'>{id.slice(slash + 1)}</span>
    </code>
  )
}

/** One collapsible group: its label, and a short summary while closed. */
function SideSection({
  value,
  title,
  summary,
  alert = false,
  help,
  children,
}: {
  value: string
  title: string
  summary?: string
  alert?: boolean
  /** A line or two (or a short list) explaining the section, behind a ?. */
  help?: ReactNode
  children: ReactNode
}) {
  return (
    <AccordionItem value={value} className='relative'>
      <AccordionTrigger className='py-3 text-sm font-semibold tracking-tight'>
        <span className='flex min-w-0 flex-1 items-baseline justify-between gap-3'>
          {/* Room after the title for the ? laid over the header below. */}
          <span className={cn('shrink-0', help && 'pe-5')}>{title}</span>
          {summary ? (
            <span className='text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs font-normal tabular-nums'>
              {alert ? (
                <span
                  aria-hidden
                  className='bg-warning size-2 shrink-0 rounded-full'
                />
              ) : null}
              <span className='truncate'>{summary}</span>
            </span>
          ) : null}
        </span>
      </AccordionTrigger>
      {help ? (
        // The ? sits over the header, not in it: a button can't hold one.
        // The invisible title lines it up just after the real one.
        <div className='pointer-events-none absolute inset-x-0 top-0 flex items-center py-3 text-sm font-semibold tracking-tight'>
          <span aria-hidden className='invisible'>
            {title}
          </span>
          <span className='pointer-events-auto ms-1.5 flex'>
            <HelpTip label={title}>{help}</HelpTip>
          </span>
        </div>
      ) : null}
      <AccordionContent className='pt-1 pb-4'>{children}</AccordionContent>
    </AccordionItem>
  )
}

/** The run's id, shortened, linked to its Workflows page once that's known. */
function WorkflowRun({ id, url }: { id: string; url: string | null }) {
  const code = (
    <code className='block max-w-[9rem] truncate text-xs' title={id}>
      {id}
    </code>
  )
  if (!url) return <span className='text-muted-foreground'>{code}</span>
  return (
    <a
      href={url}
      target='_blank'
      rel='noopener noreferrer'
      className='inline-flex max-w-full items-center gap-1 underline-offset-4 hover:underline'
    >
      {code}
      <ExternalLink className='size-3.5 shrink-0' aria-hidden />
    </a>
  )
}

/**
 * The run sheet's side column under Took / Cost / Started: the run's details
 * as compact rows, then services, code, models and cost, each closed behind
 * a trigger that says what's inside.
 */
export function RunSidebar({
  run,
  workflowUrl,
}: {
  run: MsRunDetail
  workflowUrl: string | null
}) {
  const coversCode = run.covers.includes('code')
  const { commits, since } = run.trace
  const repoCount = new Set([
    ...commits.map(c => c.repo),
    ...(since ?? []).map(s => s.repo),
  ]).size
  const unscanned = msUnscannedRepos(run.runHealth ?? null).length

  // One row per model, naming every role that used it.
  const byModel = new Map<string, string[]>()
  for (const [key, model] of Object.entries(run.models)) {
    if (model)
      byModel.set(model, [...(byModel.get(model) ?? []), modelRole(key)])
  }

  const roles = Object.entries(run.costByRole).sort(
    (a, b) => b[1].usd - a[1].usd
  )
  const roleUsd = roles.reduce((sum, [, c]) => sum + c.usd, 0)
  const calls = roles.reduce((sum, [, c]) => sum + c.requests, 0)
  const health = run.runHealth ?? null
  const services = run.services
  const ran = health ? Math.max(...health.phases.map(p => p.endMs), 0) : 0

  return (
    <div className='flex flex-col gap-4'>
      <dl className='flex flex-col gap-2'>
        <MsRow
          label='Reports run'
          value={
            run.covers.length
              ? run.covers.map(a => MS_AREA_LABELS[a]).join(', ')
              : null
          }
        />
        <MsRow label='Started by' value={<StartedBy run={run} />} />
        {coversCode || repoCount || unscanned ? (
          <MsRow
            label='Code scanned'
            help={CODE_SCANNED_HELP}
            value={[
              run.codeScan ? MS_CODE_SCAN_LABELS[run.codeScan] : 'Not recorded',
              unscanned
                ? `${repoCount} of ${plural(repoCount + unscanned, 'repo')}`
                : repoCount
                  ? plural(repoCount, 'repo')
                  : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        ) : null}
        {repoCount ? <RunCodeScanned run={run} /> : null}
        <RunTraceCounts run={run} />
        {run.workflowRunId ? (
          <MsRow
            label='Workflow run'
            value={<WorkflowRun id={run.workflowRunId} url={workflowUrl} />}
          />
        ) : null}
      </dl>

      <Accordion multiple className='border-t'>
        {health ? (
          <SideSection
            value='health'
            title='Run health'
            summary={msRunHealthSummary(health, services)}
            alert={msRunHealthSummary(health, services) !== 'All good'}
          >
            <RunHealthPanel health={health} services={services} />
          </SideSection>
        ) : null}

        {health ? (
          <SideSection
            value='timeline'
            title='Timeline'
            summary={`${Math.round(ran / 60_000)} min · ${plural(health.phases.length, 'phase')}`}
          >
            <RunTimeline health={health} />
          </SideSection>
        ) : null}

        {run.services.length && !health ? (
          <SideSection
            value='services'
            title='Services'
            summary={msServicesSummary(run.services)}
            alert={run.services.some(msServiceTroubled)}
          >
            <RunServices services={run.services} />
          </SideSection>
        ) : null}

        {byModel.size ? (
          <SideSection
            value='models'
            title='Models'
            summary={plural(byModel.size, 'model')}
          >
            <ul className='flex flex-col gap-2'>
              {[...byModel].map(([model, used]) => (
                <li key={model} className='flex min-w-0 flex-col'>
                  <span>{used.join(', ')}</span>
                  <ModelId id={model} />
                </li>
              ))}
            </ul>
          </SideSection>
        ) : null}

        {roles.length ? (
          <SideSection
            value='cost'
            title='Cost'
            summary={`${formatCurrency(roleUsd)} · ${plural(calls, 'call')}`}
          >
            <ul className='flex flex-col gap-1'>
              {roles.map(([role, c]) => (
                <li key={role} className='flex min-w-0 items-baseline gap-2'>
                  <span className='min-w-0 flex-1 truncate'>
                    {COST_ROLES[role] ?? msHumanize(role)}
                  </span>
                  <span className='text-muted-foreground text-xs tabular-nums'>
                    {plural(c.requests, 'call')}
                  </span>
                  <span className='w-14 text-right tabular-nums'>
                    {formatCurrency(c.usd)}
                  </span>
                </li>
              ))}
              <li className='mt-1 flex items-baseline gap-2 border-t pt-2 font-medium'>
                <span className='flex-1'>Total</span>
                <span className='w-14 text-right tabular-nums'>
                  {formatCurrency(roleUsd)}
                </span>
              </li>
            </ul>
          </SideSection>
        ) : null}
      </Accordion>
    </div>
  )
}
