import type { RunnerRun } from '@/lib/managed-services/runner'

/**
 * A run's `jobs` as stored: each area the runner reports (whether it
 * completed, its rating, the sources it read, the scan depth and what didn't
 * finish), or for a single-job run from before areas, that job.
 */
export function runJobsOf(
  o: NonNullable<RunnerRun['output']>,
  kind: string,
  full: boolean
) {
  if (full) {
    return (o.jobs ?? []).map(
      ({
        job,
        ok,
        error,
        rating,
        unreachable,
        sources,
        scanMode,
        incomplete,
      }) => ({
        job,
        ok,
        error,
        rating,
        ...(unreachable?.length ? { unreachable } : {}),
        ...(sources ? { sources } : {}),
        ...(scanMode ? { scanMode } : {}),
        ...(incomplete?.length ? { incomplete } : {}),
      })
    )
  }
  const res = o.result!
  return [
    {
      job: kind,
      ok: true,
      rating: res.rating,
      ...(res.unreachable?.length ? { unreachable: res.unreachable } : {}),
    },
  ]
}
