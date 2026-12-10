'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import {
  runRequestSchema,
  scheduleFormSchema,
  scheduleRefSchema,
  scheduleSlotSchema,
  type ScheduleFormValues,
} from '@/lib/managed-services/schedule-form'
import { getRunnerRunViewable } from '@/lib/managed-services/runner'
import type { MsSelection } from '@/lib/managed-services/run-areas'
import { msScheduleOverlaps } from '@/lib/managed-services/schedule-plan'
import {
  cancelRun,
  deleteSchedule,
  listSchedules,
  markScheduledSlot,
  saveSchedule,
  startRun,
  syncRunningRuns,
} from '@/lib/queries/managed-services'

/** Starts a one-off run of a client now, over the areas picked. */
export async function startManagedRun(input: {
  contractId: string
  selection: MsSelection
}): Promise<{ runId?: string; error?: string }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = runRequestSchema.safeParse(input)
  if (!parsed.success) return { error: 'Pick at least one area.' }

  const result = await startRun({
    ...parsed.data,
    trigger: 'MANUAL',
    requestedBy: user.id,
  })
  revalidatePath('/managed-services', 'layout')
  return result.ok ? { runId: result.runId } : { error: result.error }
}

/** Stops a run that's still going; it's recorded as cancelled by you. */
export async function cancelManagedRun(input: {
  runId: string
}): Promise<{ error?: string }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const runId = z.uuid().safeParse(input.runId)
  if (!runId.success) return { error: 'Run not found.' }
  const result = await cancelRun(runId.data, user.full_name ?? 'someone')
  revalidatePath('/managed-services', 'layout')
  return result.ok ? {} : { error: result.error }
}

/** Adds a schedule to a client, or changes one. */
export async function saveManagedSchedule(
  input: ScheduleFormValues
): Promise<{ error?: string; fieldErrors?: Record<string, string[]> }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = scheduleFormSchema.safeParse(input)
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error)
    return { error: 'Please correct the highlighted fields.', fieldErrors }
  }
  const { contractId, scheduleId, cadence, selection, overlap } = parsed.data
  const nextRunAt = new Date(parsed.data.nextRunAt).toISOString()

  // Sharing an area with another schedule needs a decision on overlap days.
  const others = (await listSchedules([contractId])).filter(
    s => s.id !== scheduleId
  )
  const overlaps = msScheduleOverlaps({ selection, cadence, nextRunAt }, others)
  if (overlaps.length && !overlap) {
    return {
      error: 'Please correct the highlighted fields.',
      fieldErrors: {
        overlap: ['Choose what happens when it overlaps another schedule.'],
      },
    }
  }
  if (overlap === 'SKIP' && !overlaps.some(o => o.covers)) {
    return {
      error: 'Please correct the highlighted fields.',
      fieldErrors: {
        overlap: ['No other schedule runs everything this one does.'],
      },
    }
  }
  const covered = overlaps.filter(o => o.coveredByThis)
  if (overlap === 'SKIP_OTHER' && !covered.length) {
    return {
      error: 'Please correct the highlighted fields.',
      fieldErrors: {
        overlap: ['This schedule doesn’t run everything the other does.'],
      },
    }
  }

  const saved = await saveSchedule(
    contractId,
    {
      id: scheduleId,
      cadence,
      selection,
      nextRunAt,
      // Skipping the other schedule's run: this one runs, they skip.
      overlap: !overlaps.length
        ? null
        : overlap === 'SKIP_OTHER'
          ? 'RUN_BOTH'
          : overlap,
    },
    user.id,
    // The schedules this one covers skip on shared days only when that was
    // picked; otherwise one that skipped for it runs both again.
    covered
      .filter(o =>
        overlap === 'SKIP_OTHER' ? true : o.schedule.overlap === 'SKIP'
      )
      .map(o => ({
        id: o.schedule.id,
        overlap:
          overlap === 'SKIP_OTHER' ? ('SKIP' as const) : ('RUN_BOTH' as const),
      }))
  )
  if (!saved) return { error: 'This schedule no longer exists.' }
  revalidatePath('/managed-services', 'layout')
  return {}
}

/** Deletes a schedule: none of its upcoming runs happen. */
export async function deleteManagedSchedule(input: {
  contractId: string
  scheduleId: string
}): Promise<{ error?: string }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = scheduleRefSchema.safeParse(input)
  if (!parsed.success) return { error: 'Pick a schedule.' }
  const done = await deleteSchedule(
    parsed.data.contractId,
    parsed.data.scheduleId
  )
  if (!done) return { error: 'This schedule no longer exists.' }
  revalidatePath('/managed-services', 'layout')
  return {}
}

/**
 * Changes one upcoming run of a schedule: cancel it or restore it, or run
 * it although the overlap rule would skip it (or skip it again).
 */
export async function updateScheduledRun(input: {
  contractId: string
  scheduleId: string
  slot: string
  change: 'cancel' | 'restore' | 'runAnyway' | 'skipAgain'
}): Promise<{ error?: string }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = scheduleSlotSchema.safeParse(input)
  if (!parsed.success) return { error: 'Pick a scheduled run.' }
  const { contractId, scheduleId, slot } = parsed.data
  if (new Date(slot).getTime() <= Date.now()) {
    return { error: 'That run’s time has passed.' }
  }
  const [list, on] = (
    {
      cancel: ['skips', true],
      restore: ['skips', false],
      runAnyway: ['forced', true],
      skipAgain: ['forced', false],
    } as const
  )[input.change]
  const done = await markScheduledSlot(contractId, scheduleId, slot, list, on)
  if (!done) return { error: 'That run has already changed.' }
  revalidatePath('/managed-services', 'layout')
  return {}
}

/**
 * Checks this client's running runs: records their progress and imports
 * those that finished. Returns how many finished and how many moved on.
 */
export async function syncManagedRuns(
  contractId: string
): Promise<{ finished: number; progressed: number }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  if (!z.uuid().safeParse(contractId).success) {
    return { finished: 0, progressed: 0 }
  }
  const result = await syncRunningRuns(contractId)
  if (result.finished || result.progressed) {
    revalidatePath('/managed-services', 'layout')
  }
  return result
}

/** Whether a run's Vercel Workflows page still has its data, to link it. */
export async function checkWorkflowRunLink(input: {
  workflowRunId: string
}): Promise<{ viewable: boolean }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = z
    .object({ workflowRunId: z.string().regex(/^wrun_[A-Za-z0-9]{1,64}$/) })
    .safeParse(input)
  if (!parsed.success) return { viewable: false }
  return { viewable: await getRunnerRunViewable(parsed.data.workflowRunId) }
}
