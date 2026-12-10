'use client'

import type { ReactNode } from 'react'

import type { MsServiceStatus } from '@/lib/managed-services/run-health'
import type { MsRunHealth } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'

import {
  MS_SERVICE_STATE_DOTS,
  msServiceTroubled,
  msServicesSummary,
} from './run-trace'
import { HelpTip } from '@/components/ui/help-tip'

const secs = (ms: number) => {
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}

/** One health item: label and value on a line, muted detail underneath. */
function HealthRow({
  label,
  value,
  help,
  children,
}: {
  label: string
  value: ReactNode
  help?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <div className='flex items-baseline justify-between gap-3 text-sm'>
        <span className='flex items-center gap-1'>
          {label}
          {help ? <HelpTip label={label}>{help}</HelpTip> : null}
        </span>
        <span className='tabular-nums'>{value}</span>
      </div>
      {children}
    </div>
  )
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** A short titled list of what went wrong, one item per line. */
function IssueList({
  title,
  items,
}: {
  title: string
  items: { key: string; name: string; detail: string }[]
}) {
  return (
    <div className='text-muted-foreground flex flex-col gap-1 text-xs'>
      <span>{title}</span>
      <ul className='flex list-disc flex-col gap-0.5 pl-4'>
        {items.map(i => (
          <li key={i.key}>
            <span className='text-foreground'>{i.name}:</span> {i.detail}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Files reviewed of files in scope, and what wasn't reviewed. */
function Coverage({
  coverage,
}: {
  coverage: NonNullable<MsRunHealth['coverage']>
}) {
  const { done, total } = coverage.files
  return (
    <HealthRow
      label='Files reviewed'
      value={`${done} of ${total}`}
      help={
        <>
          <p>
            Files with auth, API, data or config code, each reviewed in full.
          </p>
          <p>Files with nothing to review aren’t counted.</p>
        </>
      }
    >
      <div className='bg-muted flex h-1.5 overflow-hidden rounded-full'>
        <div
          className={cn(
            'h-full rounded-full',
            done < total ? 'bg-warning' : 'bg-success/70'
          )}
          style={{ flexGrow: done, flexBasis: 0 }}
        />
        <div style={{ flexGrow: Math.max(total - done, 0), flexBasis: 0 }} />
      </div>
      {coverage.gaps.length ? (
        <IssueList
          title='Not reviewed'
          items={coverage.gaps.map(g => ({
            key: g.label,
            name: g.label,
            detail: lower(g.reason),
          }))}
        />
      ) : null}
      {coverage.notes.length ? (
        <ul className='text-muted-foreground flex flex-col gap-0.5 text-xs'>
          {coverage.notes.map(n => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </HealthRow>
  )
}

/**
 * Whether to trust the run: how much it covered and the services it leaned
 * on. Colour marks only the bar and
 * the dots; the words stay plain.
 */
export function RunHealthPanel({
  health,
  services,
}: {
  health: MsRunHealth
  services: MsServiceStatus[]
}) {
  const { coverage } = health
  const issues = serviceIssues(health, services)
  const failedReads = issues.filter(i => i.failedReads).length
  const statusSummary = services.some(msServiceTroubled)
    ? msServicesSummary(services)
    : null
  return (
    <div className='flex flex-col gap-4'>
      {coverage ? <Coverage coverage={coverage} /> : null}

      {services.length ? (
        <HealthRow
          label='Services'
          help={
            <ul>
              <li>Dot: the service’s public status page.</li>
              <li>Service issues: reads of ours that failed this run.</li>
            </ul>
          }
          value={
            [
              failedReads ? `${failedReads} with failed reads` : null,
              statusSummary,
            ]
              .filter(Boolean)
              .join(' · ') || 'All normal'
          }
        >
          <ul className='text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs'>
            {services.map(s => {
              const state = dotState(s, health)
              return (
                <li
                  key={s.service}
                  className='flex items-center gap-1.5'
                  title={s.description || undefined}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'size-2 rounded-full',
                      MS_SERVICE_STATE_DOTS[state]
                    )}
                  />
                  {s.service}
                  <span className='sr-only'>
                    {state === s.state ? s.state : `${s.state}, reads failed`}
                  </span>
                </li>
              )
            })}
          </ul>
          {issues.length ? (
            <IssueList
              title='Service issues'
              items={issues.map(i => ({
                key: i.service,
                name: i.service,
                detail: i.detail,
              }))}
            />
          ) : null}
        </HealthRow>
      ) : null}
    </div>
  )
}

/**
 * A service's dot: its status page, or degraded when this run's reads of it
 * failed while the page said operational, so every service issue has a
 * coloured dot.
 */
function dotState(s: MsServiceStatus, health: MsRunHealth) {
  return health.serviceImpact[s.service] && !msServiceTroubled(s)
    ? 'degraded'
    : s.state
}

/**
 * Every service with a problem this run: reads of ours that failed (whatever
 * its status page said), or a status page that reported a problem.
 */
function serviceIssues(health: MsRunHealth, services: MsServiceStatus[]) {
  const names = [
    ...new Set([
      ...Object.keys(health.serviceImpact),
      ...services.filter(msServiceTroubled).map(s => s.service),
    ]),
  ]
  return names.map(service => {
    const impact = health.serviceImpact[service]
    const page = services.find(s => s.service === service)
    const reported =
      page && msServiceTroubled(page)
        ? `status page reported ${page.state}`
        : null
    return {
      service,
      failedReads: !!impact,
      detail: impact
        ? [lower(impact), reported].filter(Boolean).join('; ')
        : `${reported ?? 'status page reported a problem'}; nothing this run read failed`,
    }
  })
}

/** Each phase as a bar on one time axis, so overlap and the slow one show. */
export function RunTimeline({ health }: { health: MsRunHealth }) {
  const total = Math.max(...health.phases.map(p => p.endMs), 1)
  return (
    <ul className='flex flex-col gap-2'>
      {health.phases.map(p => (
        <li key={p.name} className='flex flex-col gap-1'>
          <div className='flex items-baseline justify-between gap-3 text-sm'>
            <span>
              {p.name}
              {p.note ? (
                <span className='text-warning ml-2 text-xs'>{p.note}</span>
              ) : null}
            </span>
            <span className='text-muted-foreground text-xs tabular-nums'>
              {secs(p.endMs - p.startMs)}
            </span>
          </div>
          <div className='bg-muted flex h-2 rounded-full'>
            <div style={{ flexGrow: p.startMs, flexBasis: 0 }} />
            <div
              className={cn(
                'rounded-full',
                p.note ? 'bg-warning' : 'bg-primary/60'
              )}
              style={{ flexGrow: p.endMs - p.startMs, flexBasis: 0 }}
            />
            <div style={{ flexGrow: total - p.endMs, flexBasis: 0 }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Run health's closed summary: what's wrong, else "All good". */
export function msRunHealthSummary(
  health: MsRunHealth,
  services: MsServiceStatus[]
) {
  const gaps = health.coverage?.gaps.length ?? 0
  const troubled = serviceIssues(health, services).length
  const parts = [
    gaps ? `${gaps} not reviewed` : null,
    troubled
      ? `${troubled} service ${troubled === 1 ? 'issue' : 'issues'}`
      : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'All good'
}
