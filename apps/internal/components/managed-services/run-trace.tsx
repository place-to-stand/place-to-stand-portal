import { BADGE_TINTS } from '@placetostand/ui/badge-tints'
import { Badge } from '@placetostand/ui/badge'
import { formatCalendarDate } from '@placetostand/ui/dates'

import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import {
  MS_SERVICE_STATE_LABELS,
  type MsServiceState,
  type MsServiceStatus,
} from '@/lib/managed-services/run-health'
import type { MsRunDetail } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'

import { MsRow } from './ms-parts'
import { UserAvatar } from '@/components/ui/user-avatar'

/** A repo's commit, short, linked to it on GitHub. */
function Commit({ repo, sha }: { repo: string; sha: string }) {
  return (
    <a
      href={`https://github.com/${repo}/commit/${sha}`}
      target='_blank'
      rel='noopener noreferrer'
      className='underline-offset-4 hover:underline'
    >
      <code className='text-xs'>{sha.slice(0, 7)}</code>
    </a>
  )
}

/**
 * What a repo's changed-files scan compared against. The runner falls back
 * to the last 7 days when no commit was sent, or the one sent isn't in the
 * repo any more (e.g. after a force-push).
 */
function SinceValue({
  repo,
  sha,
  basis,
}: {
  repo: string
  sha: string | null
  basis: string | null
}) {
  const fellBack = basis !== null && !basis.startsWith('since')
  if (sha && !fellBack) return <Commit repo={repo} sha={sha} />
  if (sha) {
    return (
      <span>
        {basis}: <Commit repo={repo} sha={sha} /> wasn’t in the repo
      </span>
    )
  }
  return <span>No earlier scan: changes from the last 7 days</span>
}

/** A label, marked when the value was worked out rather than saved. */
const labelOf = (label: string, estimated: boolean) =>
  estimated ? `${label} (estimated)` : label

/** Who started the run, with their avatar; a schedule as text. */
export function StartedBy({ run }: { run: MsRunDetail }) {
  const who = run.trace.requester
  const label = msStartedBy(run)
  if (run.trigger === 'SCHEDULED' || !who) return label
  return (
    <span className='inline-flex items-center gap-1.5'>
      <UserAvatar
        size='xs'
        userId={who.userId}
        name={label}
        hasPhoto={who.hasPhoto}
        alt=''
        fallback='icon'
      />
      {label}
    </span>
  )
}

/** Who or what started the run. */
export function msStartedBy(run: MsRunDetail) {
  const { trace } = run
  if (run.trigger !== 'SCHEDULED') return trace.requestedBy ?? 'Unknown'
  return trace.scheduledFor
    ? `Schedule (due ${formatCalendarDate(trace.scheduledFor, MS_TIMESTAMP_STYLE)})`
    : 'Schedule'
}

/**
 * The deep-dive verdicts it reused and the open findings it re-checked, as
 * rows of the Run section's `<dl>`.
 */
export function RunTraceCounts({ run }: { run: MsRunDetail }) {
  const { trace } = run
  return (
    <>
      {trace.verdicts ? (
        <MsRow
          label={labelOf('Verdicts reused', trace.estimated.verdicts)}
          help={
            <p>
              Checks on flagged findings that the last scan already made. The
              code hadn’t changed, so they weren’t run again.
            </p>
          }
          value={`${trace.verdicts.reused} of ${trace.verdicts.total}`}
        />
      ) : null}
      {trace.rechecked !== null ? (
        <MsRow
          label='Open findings re-checked'
          help={
            <p>
              Open findings from earlier reports that this scan looked at again,
              so fixed ones can resolve.
            </p>
          }
          value={String(trace.rechecked)}
        />
      ) : null}
    </>
  )
}

/** The owner every repo shares ("acme" for acme/web, acme/api), else null. */
function sharedOwner(repos: string[]) {
  const owners = new Set(
    repos.map(r => (r.includes('/') ? r.split('/')[0] : ''))
  )
  const [owner] = owners
  return owners.size === 1 && owner ? owner : null
}

/**
 * The repos a run scanned, as rows of the Run details `<dl>`: each repo's
 * commit and, for a changed-files scan, what it was compared against.
 */
export function RunCodeScanned({ run }: { run: MsRunDetail }) {
  const { commits, since, estimated } = run.trace
  const owner = sharedOwner([
    ...commits.map(c => c.repo),
    ...(since ?? []).map(s => s.repo),
  ])
  const name = (repo: string) => (owner ? repo.slice(owner.length + 1) : repo)
  const repos = [
    ...new Set([
      ...commits.map(c => c.repo),
      ...(since ?? []).map(s => s.repo),
    ]),
  ]

  return (
    <>
      {repos.map(repo => {
        const commit = commits.find(c => c.repo === repo)
        const base = since?.find(s => s.repo === repo)
        return (
          <MsRow
            key={repo}
            label={name(repo)}
            value={
              <span className='inline-flex flex-col items-end gap-0.5'>
                {commit ? <Commit repo={repo} sha={commit.sha} /> : null}
                {base ? (
                  <span className='text-muted-foreground text-xs'>
                    {labelOf('compared against', estimated.since)}{' '}
                    <SinceValue {...base} />
                  </span>
                ) : null}
              </span>
            }
          />
        )
      })}
    </>
  )
}

export const MS_SERVICE_STATE_DOTS: Record<MsServiceState, string> = {
  operational: 'bg-success/70',
  degraded: 'bg-warning',
  outage: 'bg-destructive',
  unknown: 'bg-muted-foreground/40',
}

const STATE_TINTS: Record<MsServiceState, string> = {
  operational: BADGE_TINTS.neutral,
  degraded: BADGE_TINTS.amber,
  outage: BADGE_TINTS.rose,
  unknown: BADGE_TINTS.neutral,
}

const STATE_ORDER: MsServiceState[] = [
  'outage',
  'degraded',
  'unknown',
  'operational',
]

/** A service whose own status page reported a problem. */
export const msServiceTroubled = (s: MsServiceStatus) =>
  s.state === 'degraded' || s.state === 'outage'

/** "All normal", else what isn't: "1 outage · 2 degraded". */
export function msServicesSummary(services: MsServiceStatus[]) {
  const parts = STATE_ORDER.filter(state => state !== 'operational').flatMap(
    state => {
      const n = services.filter(s => s.state === state).length
      return n ? [`${n} ${MS_SERVICE_STATE_LABELS[state].toLowerCase()}`] : []
    }
  )
  return parts.length ? parts.join(' · ') : 'All normal'
}

/** Each service's status when the run finished, any problem first. */
export function RunServices({ services }: { services: MsServiceStatus[] }) {
  const sorted = [...services].sort(
    (a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state)
  )
  return (
    <ul className='flex flex-col gap-1.5'>
      {sorted.map(s => {
        const normal = s.state === 'operational'
        return (
          <li
            key={s.service}
            className='flex min-w-0 items-center justify-between gap-3'
          >
            <span className='flex min-w-0 items-center gap-2'>
              <span
                aria-hidden
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  MS_SERVICE_STATE_DOTS[s.state]
                )}
              />
              <span
                className={cn('truncate', !normal && 'font-medium')}
                title={s.description || undefined}
              >
                {s.service}
              </span>
            </span>
            {normal ? (
              <span className='text-muted-foreground text-xs'>
                {MS_SERVICE_STATE_LABELS[s.state]}
              </span>
            ) : (
              <Badge variant='outline' className={STATE_TINTS[s.state]}>
                {MS_SERVICE_STATE_LABELS[s.state]}
              </Badge>
            )}
          </li>
        )
      })}
    </ul>
  )
}
