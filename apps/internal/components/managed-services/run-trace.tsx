import type { ReactNode } from 'react'

import { formatCalendarDate } from '@placetostand/ui/dates'

import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import { MS_SERVICE_STATE_LABELS } from '@/lib/managed-services/run-health'
import type { MsRunDetail } from '@/lib/managed-services/types'

import { MsKv } from './ms-parts'

/** A repo's commit, short, linked to it on GitHub. */
function Commit({ repo, sha }: { repo: string; sha: string }) {
  return (
    <a
      href={`https://github.com/${repo}/commit/${sha}`}
      target='_blank'
      rel='noopener noreferrer'
      className='text-muted-foreground hover:text-foreground underline-offset-4 hover:underline'
    >
      <code className='text-xs'>{sha.slice(0, 7)}</code>
    </a>
  )
}

/** One line per repo: its name, then what follows. */
function RepoLines({ rows }: { rows: { repo: string; value: ReactNode }[] }) {
  return (
    <ul className='flex flex-col gap-0.5'>
      {rows.map(({ repo, value }) => (
        <li key={repo} className='flex flex-wrap items-baseline gap-x-2'>
          <span>{repo}</span>
          <span className='text-muted-foreground text-xs'>{value}</span>
        </li>
      ))}
    </ul>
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

/**
 * Run details for tracing a run back: who started it, the commits it
 * scanned, what a changed-files scan compared against, and the deep-dive
 * verdicts it reused. Rendered inside the Run details grid.
 */
export function RunTraceDetails({ run }: { run: MsRunDetail }) {
  const { trace } = run
  const startedBy =
    run.trigger === 'SCHEDULED'
      ? trace.scheduledFor
        ? `Schedule (due ${formatCalendarDate(trace.scheduledFor, MS_TIMESTAMP_STYLE)})`
        : 'Schedule'
      : (trace.requestedBy ?? 'Unknown')

  return (
    <>
      <MsKv label='Started by' value={startedBy} />
      {trace.verdicts ? (
        <MsKv
          label={labelOf('Verdicts reused', trace.estimated.verdicts)}
          value={`${trace.verdicts.reused} of ${trace.verdicts.total}`}
        />
      ) : null}
      {trace.rechecked !== null ? (
        <MsKv
          label='Open findings re-checked'
          value={String(trace.rechecked)}
        />
      ) : null}
      {run.services.length ? (
        <MsKv
          wide
          label='Service status'
          value={
            run.services.every(s => s.state === 'operational') ? (
              `All normal (${run.services.map(s => s.service).join(', ')})`
            ) : (
              <ul className='flex flex-col gap-0.5'>
                {run.services.map(s => (
                  <li
                    key={s.service}
                    className='flex flex-wrap items-baseline gap-x-2'
                  >
                    <span>{s.service}</span>
                    <span className='text-muted-foreground text-xs'>
                      {MS_SERVICE_STATE_LABELS[s.state]}
                    </span>
                  </li>
                ))}
              </ul>
            )
          }
        />
      ) : null}
      {trace.commits.length ? (
        <MsKv
          wide
          label='Commits scanned'
          value={
            <RepoLines
              rows={trace.commits.map(c => ({
                repo: c.repo,
                value: <Commit repo={c.repo} sha={c.sha} />,
              }))}
            />
          }
        />
      ) : null}
      {trace.since?.length ? (
        <MsKv
          wide
          label={labelOf('Compared against', trace.estimated.since)}
          value={
            <RepoLines
              rows={trace.since.map(s => ({
                repo: s.repo,
                value: <SinceValue {...s} />,
              }))}
            />
          }
        />
      ) : null}
    </>
  )
}
