'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CircleCheck, CircleDashed, CircleX, LoaderCircle } from 'lucide-react'

import { Progress } from '@placetostand/ui/progress'

import { syncManagedRuns } from '@/app/(dashboard)/managed-services/actions/runs'
import { emitSheetRecordSaved } from '@/lib/sheets/record-saved'
import { msRunKindLabel } from '@/lib/managed-services/run-areas'
import type { MsJobProgress, MsRunProgress } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'

import { CancelRun } from './cancel-run'

/** How often an open running run checks the runner. */
const POLL_MS = 10_000

/** An area's name (a job's, for runs before areas), or the coordinator's. */
const jobLabel = (job: string) =>
  job === 'coordinator' ? 'Combined report' : msRunKindLabel(job)

/** e.g. "45s", "2m 10s". Runs time out within hours, so minutes suffice. */
export function formatDuration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}

/** Time since `startedAt`, ticking each second. */
function useElapsed(startedAt: string) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now - new Date(startedAt).getTime()
}

/** "2m 10s of ~4m 0s", or just the elapsed time without an estimate. */
function timing(elapsed: number, expectedMs: number | null) {
  if (!expectedMs) return formatDuration(elapsed)
  return elapsed > expectedMs
    ? `${formatDuration(elapsed)}, longer than the usual ~${formatDuration(expectedMs)}`
    : `${formatDuration(elapsed)} of ~${formatDuration(expectedMs)}`
}

const countOf = (j: MsJobProgress) =>
  j.total ? ` ${j.done ?? 0}/${j.total}` : ''

/** What a running job is doing: "Checking flags 23/56". */
const phaseOf = (j: MsJobProgress) =>
  j.phase ? `${j.phase}${countOf(j)}` : null

/**
 * One line for a table row: how long it has run (against how long such runs
 * take), and what the slowest job still running is doing.
 */
export function RunProgressLine({
  startedAt,
  expectedMs,
  progress,
}: {
  startedAt: string
  expectedMs: number | null
  progress: MsRunProgress | null
}) {
  const elapsed = useElapsed(startedAt)
  const running = progress?.jobs.filter(j => j.state === 'running') ?? []
  // The job furthest from done is what the run waits on: the last running.
  const current = running[running.length - 1]
  return (
    <span className='text-muted-foreground'>
      Running · {timing(elapsed, expectedMs)}
      {current ? ` · ${jobLabel(current.job)}: ${phaseOf(current)}` : ''}
    </span>
  )
}

function JobIcon({ state }: { state: MsJobProgress['state'] }) {
  const className = 'size-4 shrink-0'
  if (state === 'done') {
    return <CircleCheck className={cn(className, 'text-success')} aria-hidden />
  }
  if (state === 'failed') {
    return <CircleX className={cn(className, 'text-destructive')} aria-hidden />
  }
  if (state === 'running') {
    return (
      <LoaderCircle
        className={cn(className, 'text-primary animate-spin')}
        aria-hidden
      />
    )
  }
  return (
    <CircleDashed
      className={cn(className, 'text-muted-foreground')}
      aria-hidden
    />
  )
}

const STATE_LABELS: Record<MsJobProgress['state'], string> = {
  pending: 'Waiting',
  running: 'Running',
  done: 'Done',
  failed: 'Failed',
}

/**
 * A running run in its sheet: elapsed time against the usual length, and
 * each job's step. Checks the runner every 10 seconds and reloads the
 * sheet (and the page behind it) when the run moves on or finishes.
 */
export function RunProgressPanel({
  runId,
  contractId,
  startedAt,
  expectedMs,
  progress,
}: {
  runId: string
  contractId: string
  startedAt: string
  expectedMs: number | null
  progress: MsRunProgress | null
}) {
  const router = useRouter()
  const elapsed = useElapsed(startedAt)

  useEffect(() => {
    const timer = setInterval(() => {
      void syncManagedRuns(contractId)
        .then(({ finished, progressed }) => {
          if (!finished && !progressed) return
          emitSheetRecordSaved('run', runId)
          router.refresh()
        })
        .catch(() => {})
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [contractId, router, runId])

  // Time is a guide only; it never reads as finished while running.
  const percent = expectedMs
    ? Math.min(95, Math.round((elapsed / expectedMs) * 100))
    : null

  return (
    <div className='space-y-4'>
      <div className='space-y-2'>
        <div className='flex items-center justify-between gap-3'>
          <p className='text-sm'>Running · {timing(elapsed, expectedMs)}</p>
          <CancelRun runId={runId} />
        </div>
        {percent !== null ? (
          <Progress value={percent} aria-label='Time elapsed' />
        ) : null}
      </div>
      {progress?.jobs.length ? (
        <ul className='space-y-2'>
          {progress.jobs.map(j => (
            <li key={j.job} className='flex items-center gap-2 text-sm'>
              <JobIcon state={j.state} />
              <span className='shrink-0'>{jobLabel(j.job)}</span>
              <span className='text-muted-foreground min-w-0 truncate'>
                {j.state === 'running'
                  ? (phaseOf(j) ?? STATE_LABELS.running)
                  : STATE_LABELS[j.state]}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className='text-muted-foreground text-sm'>
          Waiting for the runner’s first update.
        </p>
      )}
    </div>
  )
}
