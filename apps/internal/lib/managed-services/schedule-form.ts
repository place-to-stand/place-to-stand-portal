import { z } from 'zod'

import { companyCalendarDate, companyWallTime } from '@placetostand/ui/dates'

import { MS_AREA_VALUES } from './areas'
import { MS_CODE_SCAN_VALUES, msSortAreas } from './run-areas'
import { MS_CADENCE_VALUES, MS_DEFAULT_SCHEDULE } from './schedule'
import {
  msOverlapChoice,
  msScheduleOverlaps,
  type MsOverlapChoice,
  type MsSchedule,
} from './schedule-plan'

/** Some areas (all three is a full report) and the code scan's depth. */
export const selectionSchema = z.object({
  areas: z
    .array(z.enum(MS_AREA_VALUES))
    .min(1, 'Pick at least one area.')
    .transform(msSortAreas),
  codeScan: z.enum(MS_CODE_SCAN_VALUES),
})

export const scheduleRefSchema = z.object({
  contractId: z.uuid(),
  scheduleId: z.uuid(),
})

export const scheduleSlotSchema = scheduleRefSchema.extend({
  slot: z.iso.datetime({ offset: true }),
})

export const runRequestSchema = z.object({
  contractId: z.uuid(),
  selection: selectionSchema,
})

/** A client's recurring run. */
export const scheduleFormSchema = z
  .object({
    contractId: z.uuid(),
    // Set when changing a schedule; left out for a new one.
    scheduleId: z.uuid().optional(),
    cadence: z.enum(MS_CADENCE_VALUES),
    // Some areas (all three is a full report) and the code scan's depth.
    selection: selectionSchema,
    // ISO time of the first (next) run.
    nextRunAt: z.string(),
    // What happens on a day another schedule runs the same areas; required
    // when it shares an area with another schedule (checked on save).
    overlap: z.enum(['RUN_BOTH', 'SKIP', 'SKIP_OTHER']).nullable(),
  })
  .superRefine((v, ctx) => {
    const at = Date.parse(v.nextRunAt)
    if (Number.isNaN(at)) {
      ctx.addIssue({
        code: 'custom',
        path: ['nextRunAt'],
        message: 'Pick when the first run happens.',
      })
    } else if (at <= Date.now()) {
      ctx.addIssue({
        code: 'custom',
        path: ['nextRunAt'],
        message: 'Pick a time in the future.',
      })
    }
  })

export type ScheduleFormValues = z.infer<typeof scheduleFormSchema>

/** Next Monday, 9:00 in the company time zone: the default first run. */
function defaultFirstRun() {
  const today = companyCalendarDate()
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7))
  return { date: d.toISOString().slice(0, 10), time: '09:00' }
}

/** The schedule dialog's starting values: the schedule's, or a weekly full report next Monday. */
export function scheduleFormInitial(
  schedule: MsSchedule | null,
  schedules: readonly MsSchedule[]
) {
  return {
    cadence: schedule?.cadence ?? MS_DEFAULT_SCHEDULE.cadence,
    selection: schedule?.selection ?? MS_DEFAULT_SCHEDULE.selection,
    overlap: schedule
      ? msOverlapChoice(
          schedule.overlap,
          msScheduleOverlaps(schedule, schedules)
        )
      : (null as MsOverlapChoice | null),
    ...(schedule
      ? companyWallTime(new Date(schedule.nextRunAt))
      : defaultFirstRun()),
  }
}
