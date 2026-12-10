import 'server-only'

import { and, eq } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceRuns } from '@/lib/db/schema'
import { cancelRunnerRun, RunnerError } from '@/lib/managed-services/runner'

import { ingestRunnerRun } from './run-ingest'

/**
 * Cancels a running run: the runner stops its workflow, then the run is
 * recorded as failed with "Cancelled by <name>." A run that finished in the
 * meantime is left as it is.
 */
export async function cancelRun(
  runId: string,
  by: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [run] = await db
    .select({
      id: managedServiceRuns.id,
      contractId: managedServiceRuns.configId,
      kind: managedServiceRuns.kind,
      status: managedServiceRuns.status,
      workflowRunId: managedServiceRuns.workflowRunId,
    })
    .from(managedServiceRuns)
    .where(eq(managedServiceRuns.id, runId))
  if (!run) return { ok: false, error: 'Run not found.' }
  if (run.status !== 'RUNNING')
    return { ok: false, error: 'It already finished.' }

  if (run.workflowRunId) {
    try {
      await cancelRunnerRun(run.workflowRunId, `Cancelled by ${by}`)
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof RunnerError
            ? error.message
            : 'The runner couldn’t be reached.',
      }
    }
  }

  await db.transaction(async tx => {
    const [locked] = await tx
      .select({ id: managedServiceRuns.id })
      .from(managedServiceRuns)
      .where(
        and(
          eq(managedServiceRuns.id, run.id),
          eq(managedServiceRuns.status, 'RUNNING')
        )
      )
      .for('update')
    if (!locked) return
    await ingestRunnerRun(tx, run, {
      runId: run.workflowRunId ?? '',
      status: 'cancelled',
      error: `Cancelled by ${by}.`,
    })
  })
  return { ok: true }
}
