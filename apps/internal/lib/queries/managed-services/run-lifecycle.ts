import 'server-only'

import {
  and,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  sql,
} from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  managedServiceConfigs,
  managedServiceRuns,
  managedServiceSchedules,
} from '@/lib/db/schema'
import {
  getRunnerRun,
  RunnerError,
  runnerConfigured,
  startRunnerRun,
} from '@/lib/managed-services/runner'
import { msNextRunAfter } from '@/lib/managed-services/schedule'
import {
  msRunAreas,
  msRunKindOf,
  msSelectionLabel,
  type MsSelection,
} from '@/lib/managed-services/run-areas'
import { msDayOf, msPlanRuns } from '@/lib/managed-services/schedule-plan'

import { ingestRunnerRun } from './run-ingest'
import { lastScannedShas, runnerClientOf } from './runner-request'
import { SCHEDULE_FIELDS, toSchedule } from './schedule'

/** A run the runner never accepted, or never finished, after this long. */
const NEVER_STARTED_MS = 10 * 60 * 1000
const TIMED_OUT_MS = 3 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const message = (error: unknown) =>
  error instanceof RunnerError
    ? error.message
    : 'The runner couldn’t be reached.'

export type StartRunResult =
  | { ok: true; runId: string }
  | { ok: false; error: string; duplicate?: boolean }

/**
 * Starts a run over some areas: records it as running first, so a second
 * start of the same areas (or a second claim of the same schedule slot) hits
 * the unique indexes and is skipped, then asks the runner to start it.
 */
export async function startRun(input: {
  contractId: string
  selection: MsSelection
  trigger: 'MANUAL' | 'SCHEDULED'
  scheduledFor?: string
  requestedBy?: string
}): Promise<StartRunResult> {
  if (!runnerConfigured()) {
    return {
      ok: false,
      error:
        'The runner isn’t configured (MANAGED_SERVICES_RUNNER_URL, MANAGED_SERVICES_RUN_SECRET).',
    }
  }

  const { areas, codeScan } = input.selection
  const code = areas.includes('code')
  const [run] = await db
    .insert(managedServiceRuns)
    .values({
      configId: input.contractId,
      kind: msRunKindOf(areas),
      areas,
      codeScan: code ? codeScan : null,
      trigger: input.trigger,
      scheduledFor: input.scheduledFor ?? null,
      requestedBy: input.requestedBy ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: managedServiceRuns.id })
  if (!run) {
    return {
      ok: false,
      duplicate: true,
      error: `A ${msSelectionLabel(input.selection).toLowerCase()} report is already running.`,
    }
  }

  try {
    const [client, since] = await Promise.all([
      runnerClientOf(input.contractId),
      code && codeScan === 'changes' ? lastScannedShas(input.contractId) : null,
    ])
    if (!client) throw new RunnerError('This contract doesn’t exist.')
    const workflowRunId = await startRunnerRun(client, input.selection, since)
    await db
      .update(managedServiceRuns)
      .set({
        workflowRunId,
        // What a changed-files scan was compared against ({}: nothing sent,
        // so the runner reads the last 7 days); the runner adds the rest.
        ...(code && codeScan === 'changes'
          ? { scanTrace: { since: since ?? {} } }
          : {}),
      })
      .where(eq(managedServiceRuns.id, run.id))
    return { ok: true, runId: run.id }
  } catch (error) {
    const now = new Date().toISOString()
    await db
      .update(managedServiceRuns)
      .set({
        status: 'FAILED',
        completedAt: now,
        error: message(error),
        updatedAt: now,
      })
      .where(eq(managedServiceRuns.id, run.id))
    return { ok: false, error: message(error) }
  }
}

/**
 * Claims every schedule slot that is due and moves each schedule to its next
 * slot, in one transaction. Rows are locked and skipped if locked, so two
 * overlapping cron calls never claim the same slot; the slot's unique index
 * catches anything else, and runs the same report at the same time from two
 * schedules once.
 *
 * A slot passes without a run when it was cancelled, or when its schedule
 * skips overlaps and other runs that day (started or still to come) cover
 * its reports.
 */
export async function claimDueSchedules(now = new Date()) {
  return db.transaction(async tx => {
    const due = await tx
      .select(SCHEDULE_FIELDS)
      .from(managedServiceSchedules)
      .innerJoin(
        managedServiceConfigs,
        and(
          eq(managedServiceConfigs.id, managedServiceSchedules.configId),
          isNull(managedServiceConfigs.deletedAt),
          eq(managedServiceConfigs.enabled, true),
          // Schedules start once the contract is activated.
          isNotNull(managedServiceConfigs.activatedAt)
        )
      )
      .where(
        and(
          isNull(managedServiceSchedules.deletedAt),
          lte(managedServiceSchedules.nextRunAt, now.toISOString())
        )
      )
      .for('update', { of: managedServiceSchedules, skipLocked: true })
    if (!due.length) return []

    const contractIds = [...new Set(due.map(d => d.contractId))]
    // Every schedule of these clients as it stood before this claim, and
    // the scheduled runs that already started lately, for the overlap rule.
    const [all, ran] = await Promise.all([
      tx
        .select(SCHEDULE_FIELDS)
        .from(managedServiceSchedules)
        .where(
          and(
            inArray(managedServiceSchedules.configId, contractIds),
            isNull(managedServiceSchedules.deletedAt)
          )
        ),
      tx
        .select({
          contractId: managedServiceRuns.configId,
          kind: managedServiceRuns.kind,
          areas: managedServiceRuns.areas,
          codeScan: managedServiceRuns.codeScan,
          scheduledFor: managedServiceRuns.scheduledFor,
        })
        .from(managedServiceRuns)
        .where(
          and(
            inArray(managedServiceRuns.configId, contractIds),
            eq(managedServiceRuns.trigger, 'SCHEDULED'),
            ne(managedServiceRuns.status, 'FAILED'),
            gte(
              managedServiceRuns.scheduledFor,
              new Date(now.getTime() - 2 * DAY_MS).toISOString()
            )
          )
        ),
    ])
    const schedules = all.map(toSchedule)

    const slots: {
      contractId: string
      selection: MsSelection
      scheduledFor: string
    }[] = []
    for (const d of due) {
      const s = toSchedule(d)
      const slot = new Date(s.nextRunAt)
      const next = msNextRunAfter(slot, s.cadence, now)
      await tx
        .update(managedServiceSchedules)
        .set({
          nextRunAt: next.toISOString(),
          // Marks on slots that have passed are spent.
          skips: s.skips.filter(x => new Date(x) >= next),
          forced: s.forced.filter(x => new Date(x) >= next),
        })
        .where(eq(managedServiceSchedules.id, s.id))

      const alreadyRan = new Map<string, MsSelection[]>()
      for (const r of ran) {
        if (r.contractId !== s.contractId || !r.scheduledFor) continue
        const day = msDayOf(r.scheduledFor)
        const selection: MsSelection = {
          areas: msRunAreas(r),
          // Runs before areas: a scan job read everything.
          codeScan: r.codeScan === 'changes' ? 'changes' : 'full',
        }
        alreadyRan.set(day, [...(alreadyRan.get(day) ?? []), selection])
      }
      const planned = msPlanRuns(
        schedules.filter(o => o.contractId === s.contractId),
        { until: new Date(slot.getTime() + 1.5 * DAY_MS), alreadyRan }
      ).find(r => r.scheduleId === s.id && r.at === slot.toISOString())
      if (planned?.state === 'cancelled' || planned?.state === 'skipped') {
        continue
      }
      // One run covering every area the slot asks for.
      slots.push({
        contractId: s.contractId,
        selection: s.selection,
        scheduledFor: s.nextRunAt,
      })
    }
    return slots
  })
}

/**
 * Checks the runner for this client's running runs (every client's, without
 * one): records the progress of each still running and imports each that
 * finished. The import locks the run and only proceeds while it is still
 * running, so overlapping syncs import it once. Returns how many finished
 * and how many reported new progress.
 */
export async function syncRunningRuns(contractId?: string) {
  const running = await db
    .select({
      id: managedServiceRuns.id,
      contractId: managedServiceRuns.configId,
      kind: managedServiceRuns.kind,
      areas: managedServiceRuns.areas,
      workflowRunId: managedServiceRuns.workflowRunId,
      startedAt: managedServiceRuns.startedAt,
    })
    .from(managedServiceRuns)
    .where(
      and(
        eq(managedServiceRuns.status, 'RUNNING'),
        contractId ? eq(managedServiceRuns.configId, contractId) : undefined
      )
    )

  let finished = 0
  let progressed = 0
  for (const run of running) {
    const age = Date.now() - new Date(run.startedAt).getTime()
    let result: Awaited<ReturnType<typeof getRunnerRun>> | null = null
    if (!run.workflowRunId) {
      if (age < NEVER_STARTED_MS) continue
      result = {
        runId: '',
        status: 'failed',
        error: 'The runner never started it.',
      }
    } else {
      try {
        result = await getRunnerRun(run.workflowRunId, msRunAreas(run))
      } catch {
        continue // Try again on the next sync.
      }
      if (result.status === 'running' || result.status === 'pending') {
        if (age < TIMED_OUT_MS) {
          if (result.progress) {
            const [moved] = await db
              .update(managedServiceRuns)
              .set({ progress: result.progress })
              .where(
                and(
                  eq(managedServiceRuns.id, run.id),
                  eq(managedServiceRuns.status, 'RUNNING'),
                  // Only when it moved, so callers refresh only then.
                  sql`${managedServiceRuns.progress}->'jobs' is distinct from ${JSON.stringify(result.progress.jobs)}::jsonb`
                )
              )
              .returning({ id: managedServiceRuns.id })
            if (moved) progressed += 1
          }
          continue
        }
        result = { ...result, status: 'failed', error: 'Timed out.' }
      }
    }

    const done = await db.transaction(async tx => {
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
      if (!locked) return false
      await ingestRunnerRun(tx, run, result)
      return true
    })
    if (done) finished += 1
  }
  return { finished, progressed }
}
