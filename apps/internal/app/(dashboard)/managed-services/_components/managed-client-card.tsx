'use client'

import Link from 'next/link'

import { formatCalendarDate, formatRelativeTime } from '@placetostand/ui/dates'

import { CompanyIcon } from '@/components/companies/company-icon'
import { MsRatingBadge } from '@/components/managed-services/ms-badges'
import { MS_AREA_ICONS } from '@/components/managed-services/ms-parts'
import { ENTITY_ACCENTS, ENTITY_ICONS } from '@/lib/entity-accents'
import { MS_AREA_LABELS } from '@/lib/managed-services/areas'
import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import type { MsClientRow } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'

const CARD_CLASS =
  'bg-card flex flex-col gap-3 rounded-lg border p-4 text-left shadow-sm transition-[color,background-color,border-color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none'

const ProjectIcon = ENTITY_ICONS.project

/**
 * One contract (a client's, or one for our internal projects), at a glance: its latest report as one tile per area
 * (no overall rating: it's only the worst of the three), its open findings,
 * and when it last ran and runs next. A New pill marks a report nobody has
 * started reviewing. The card opens its reports.
 */
export function ManagedClientCard({ client }: { client: MsClientRow }) {
  const report = client.latestReport
  const toReview = client.openFindings + client.openFlagged

  return (
    <Link
      href={`/managed-services/${client.slug}${client.activatedAt ? '' : '/setup'}`}
      className={cn(
        CARD_CLASS,
        ENTITY_ACCENTS[client.internal ? 'project' : 'company'].card
      )}
    >
      <div className='flex items-start justify-between gap-3'>
        <div className='flex min-w-0 items-start gap-2'>
          {client.internal ? (
            <ProjectIcon
              className={cn('mt-0.5 size-4', ENTITY_ACCENTS.project.icon)}
              aria-label='Internal'
            />
          ) : (
            <CompanyIcon isClient={client.isClient} className='mt-0.5 size-4' />
          )}
          <div className='min-w-0'>
            <div className='flex min-w-0 items-center gap-1.5'>
              <h3 className='truncate text-sm font-semibold'>{client.name}</h3>
              {/* Same pill as the sidebar's badge: a report nobody has
                  started reviewing. */}
              {report?.state === 'NEW' ? (
                <span className='bg-primary text-primary-foreground text-micro shrink-0 rounded-full px-1.5 py-px font-semibold'>
                  New report
                </span>
              ) : null}
            </div>
            <p className='text-muted-foreground truncate text-xs'>
              {client.lastRunAt
                ? `Last run ${formatRelativeTime(client.lastRunAt)}`
                : 'Never run'}
            </p>
          </div>
        </div>
        <span className='text-muted-foreground min-w-0 truncate text-right text-xs'>
          {client.apps.map(a => a.name).join(' · ') || 'No apps'}
          {client.enabled ? '' : ' · Paused'}
        </span>
      </div>

      {report ? (
        <div className='grid grid-cols-3 gap-1.5'>
          {report.areas.map(result => {
            const { area, findings, flagged } = result
            const Icon = MS_AREA_ICONS[area]
            return (
              <div
                key={area}
                className='bg-muted/40 flex min-w-0 flex-col gap-1 rounded-md px-2 py-1.5'
                title={
                  result.ok
                    ? `${findings} ${findings === 1 ? 'finding' : 'findings'}, ${flagged} flagged${result.unreachable.length ? `. ${result.unreachable.join(', ')} couldn’t be reached` : ''}`
                    : undefined
                }
              >
                <div className='text-muted-foreground flex min-w-0 items-center justify-between gap-1.5 text-xs'>
                  <span className='flex min-w-0 items-center gap-1'>
                    <Icon className='size-3 shrink-0' aria-hidden />
                    <span className='truncate'>{MS_AREA_LABELS[area]}</span>
                  </span>
                  {result.rating ? (
                    <span className='shrink-0 tabular-nums'>
                      {findings}
                      {flagged ? ` · ${flagged}` : ''}
                    </span>
                  ) : null}
                </div>
                {result.rating ? (
                  <MsRatingBadge rating={result.rating} />
                ) : (
                  <span className='text-muted-foreground text-xs'>
                    {result.ran ? 'Did not complete' : 'Not run'}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      ) : null}

      <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs'>
        <span
          className='tabular-nums'
          title={`${client.openFindings} confirmed, ${client.openFlagged} flagged`}
        >
          {toReview || client.fixesPending
            ? [
                toReview ? `${toReview} to review` : null,
                client.fixesPending
                  ? `${client.fixesPending} ${client.fixesPending === 1 ? 'fix' : 'fixes'} pending`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : report
              ? 'Reviewed'
              : 'No findings'}
        </span>
        <span>
          {!client.activatedAt
            ? 'Setting up'
            : client.nextRunAt
              ? `Next run ${formatCalendarDate(client.nextRunAt, MS_TIMESTAMP_STYLE)}`
              : 'Not scheduled'}
        </span>
      </div>
    </Link>
  )
}
