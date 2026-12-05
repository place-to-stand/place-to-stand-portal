import 'server-only'

import { and, asc, eq, inArray, isNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceConfigs, managedServiceSchedules } from '@/lib/db/schema'
import { msNextRunAfter, type MsCadence } from '@/lib/managed-services/schedule'
import type {
  MsOverlap,
  MsSchedule,
} from '@/lib/managed-services/schedule-plan'
import {
  msScheduleSelection,
  type MsSelection,
} from '@/lib/managed-services/run-areas'

export const SCHEDULE_FIELDS = {
  id: managedServiceSchedules.id,
  contractId: managedServiceSchedules.configId,
  kinds: managedServiceSchedules.kinds,
  codeScan: managedServiceSchedules.codeScan,
  cadence: managedServiceSchedules.cadence,
  nextRunAt: managedServiceSchedules.nextRunAt,
  skips: managedServiceSchedules.skips,
  forced: managedServiceSchedules.forced,
  overlap: managedServiceSchedules.overlap,
}

export const toSchedule = ({
  kinds,
  codeScan,
  ...r
}: {
  id: string
  contractId: string
  kinds: string[]
  codeScan: string
  cadence: MsCadence
  nextRunAt: string
  skips: string[]
  forced: string[]
  overlap: MsOverlap | null
}): MsSchedule & { contractId: string } => ({
  ...r,
  selection: msScheduleSelection(kinds, codeScan),
})

/** These clients' schedules, oldest first. */
export async function listSchedules(contractIds: string[]) {
  if (!contractIds.length) return []
  const rows = await db
    .select(SCHEDULE_FIELDS)
    .from(managedServiceSchedules)
    .where(
      and(
        inArray(managedServiceSchedules.configId, contractIds),
        isNull(managedServiceSchedules.deletedAt)
      )
    )
    .orderBy(asc(managedServiceSchedules.createdAt))
  return rows.map(toSchedule)
}

const mine = (contractId: string, scheduleId: string) =>
  and(
    eq(managedServiceSchedules.id, scheduleId),
    eq(managedServiceSchedules.configId, contractId),
    isNull(managedServiceSchedules.deletedAt)
  )

/**
 * Adds a schedule, or changes one (`id`). Changing one starts its slots
 * afresh, so its earlier cancellations and run-anyways are dropped.
 * Returns the schedule's id, or null when the client or schedule is gone.
 */
export async function saveSchedule(
  contractId: string,
  input: {
    id?: string
    cadence: MsCadence
    selection: MsSelection
    nextRunAt: string
    overlap: MsOverlap | null
  },
  userId: string,
  /** Overlap decisions this one sets on other schedules of the client. */
  others: { id: string; overlap: MsOverlap }[] = []
) {
  const [config] = await db
    .select({ id: managedServiceConfigs.id })
    .from(managedServiceConfigs)
    .where(
      and(
        eq(managedServiceConfigs.id, contractId),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  if (!config) return null
  const values = {
    cadence: input.cadence,
    kinds: input.selection.areas,
    codeScan: input.selection.codeScan,
    nextRunAt: input.nextRunAt,
    overlap: input.overlap,
    skips: [],
    forced: [],
    updatedAt: new Date().toISOString(),
  }
  return db.transaction(async tx => {
    const [row] = input.id
      ? await tx
          .update(managedServiceSchedules)
          .set(values)
          .where(mine(contractId, input.id))
          .returning({ id: managedServiceSchedules.id })
      : await tx
          .insert(managedServiceSchedules)
          .values({ ...values, configId: contractId, createdBy: userId })
          .returning({ id: managedServiceSchedules.id })
    if (!row) return null
    for (const other of others) {
      await tx
        .update(managedServiceSchedules)
        .set({ overlap: other.overlap, updatedAt: values.updatedAt })
        .where(mine(contractId, other.id))
    }
    return row.id
  })
}

/** Stops a schedule: none of its upcoming runs happen. */
export async function deleteSchedule(contractId: string, scheduleId: string) {
  const now = new Date().toISOString()
  const [row] = await db
    .update(managedServiceSchedules)
    .set({ deletedAt: now, updatedAt: now })
    .where(mine(contractId, scheduleId))
    .returning({ id: managedServiceSchedules.id })
  return Boolean(row)
}

/** Whether `slot` is one of the schedule's upcoming slots. */
function isUpcomingSlot(
  s: { nextRunAt: string; cadence: MsCadence },
  slot: number
) {
  let at = new Date(s.nextRunAt)
  for (let i = 0; i < 500 && at.getTime() <= slot; i++) {
    if (at.getTime() === slot) return true
    at = msNextRunAfter(at, s.cadence, at)
  }
  return false
}

/**
 * Marks one upcoming slot, or unmarks it: `skips` cancels it (the schedule
 * carries on), `forced` runs it although the overlap rule would skip it.
 */
export async function markScheduledSlot(
  contractId: string,
  scheduleId: string,
  slot: string,
  list: 'skips' | 'forced',
  on: boolean
) {
  return db.transaction(async tx => {
    const [s] = await tx
      .select(SCHEDULE_FIELDS)
      .from(managedServiceSchedules)
      .where(mine(contractId, scheduleId))
      .for('update')
    const at = new Date(slot).getTime()
    if (!s || Number.isNaN(at) || !isUpcomingSlot(s, at)) return false
    const current = s[list]
    const has = current.some(x => new Date(x).getTime() === at)
    if (has === on) return false
    await tx
      .update(managedServiceSchedules)
      .set({
        [list]: on
          ? [...current, new Date(at).toISOString()]
          : current.filter(x => new Date(x).getTime() !== at),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(managedServiceSchedules.id, s.id))
    return true
  })
}
