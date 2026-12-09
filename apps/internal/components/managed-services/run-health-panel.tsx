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

const secs = (ms: number) => {
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}

/** One health item: label and value on a line, muted detail underneath. */
function HealthRow({
  label,
  value,
  children,
}: {
  label: string
  value: ReactNode
  children?: ReactNode
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <div className='flex items-baseline justify-between gap-3 text-sm'>
        <span>{label}</span>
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
  const { coverage, serviceImpact } = health
  const troubled = services.filter(msServiceTroubled)
  const { done, total } = coverage.files
  return (
    <div className='flex flex-col gap-4'>
      <HealthRow label='Files reviewed' value={`${done} of ${total}`}>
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
      </HealthRow>

      {services.length ? (
        <HealthRow
          label='Services'
          value={troubled.length ? msServicesSummary(services) : 'All normal'}
        >
          <ul className='text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs'>
            {services.map(s => (
              <li
                key={s.service}
                className='flex items-center gap-1.5'
                title={s.description || undefined}
              >
                <span
                  aria-hidden
                  className={cn(
                    'size-2 rounded-full',
                    MS_SERVICE_STATE_DOTS[s.state]
                  )}
                />
                {s.service}
                <span className='sr-only'>{s.state}</span>
              </li>
            ))}
          </ul>
          {troubled.length ? (
            <IssueList
              title='Affected this run'
              items={troubled.map(t => ({
                key: t.service,
                name: t.service,
                detail: lower(
                  serviceImpact[t.service] ?? 'nothing this run missed'
                ),
              }))}
            />
          ) : null}
        </HealthRow>
      ) : null}
    </div>
  )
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
  const gaps = health.coverage.gaps.length
  const troubled = services.filter(msServiceTroubled).length
  const parts = [
    gaps ? `${gaps} not reviewed` : null,
    troubled
      ? `${troubled} service ${troubled === 1 ? 'issue' : 'issues'}`
      : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'All good'
}
