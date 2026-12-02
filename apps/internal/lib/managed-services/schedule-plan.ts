import { companyWallTime } from '@placetostand/ui/dates'

import { MS_JOB_VALUES, MS_RUN_KIND_LABELS } from './constants'
import { MS_CADENCE_LABELS, msNextRunAfter, type MsCadence } from './schedule'
import type { MsJob, MsRunKind } from './types'

/**
 * How a client's schedules play out together: which runs happen, which an
 * overlap rule skips, which repeat a run at the same time (they run once),
 * and where two schedules share a job without anyone deciding what happens.
 * Pure, so the Schedule tab, the schedule dialog and the scheduler agree.
 */

/** What a schedule does on a day another schedule already runs its jobs. */
export type MsOverlap = 'RUN_BOTH' | 'SKIP'

/**
 * The choice in the schedule dialog: run both, skip this schedule's run, or
 * skip the other schedule's (stored as Skip on the other schedule).
 */
export type MsOverlapChoice = MsOverlap | 'SKIP_OTHER'

export type MsSchedule = {
  id: string
  kinds: MsRunKind[]
  cadence: MsCadence
  nextRunAt: string
  /** Cancelled slots. */
  skips: string[]
  /** Slots set to run although the overlap rule would skip them. */
  forced: string[]
  overlap: MsOverlap | null
}

export type MsPlannedState =
  /** Runs. */
  | 'scheduled'
  /** Someone cancelled it. */
  | 'cancelled'
  /** Its schedule skips overlaps, and other runs that day cover its jobs. */
  | 'skipped'
  /** Another schedule runs the same reports at the same time: runs once. */
  | 'duplicate'

export type MsPlannedRun = {
  scheduleId: string
  at: string
  /** Company calendar date. */
  day: string
  kinds: MsRunKind[]
  state: MsPlannedState
  /** Set to run although the overlap rule would skip it. */
  forced: boolean
  /** Other schedules running a job this one runs, the same day. */
  overlaps: string[]
  /** An overlap neither schedule has decided on. */
  conflict: boolean
}

const time = (s: string) => new Date(s).getTime()
const dayOf = (at: Date | string) => companyWallTime(new Date(at)).date

/** The jobs some reports run: a full report runs all of them. */
export const msJobsOf = (kinds: readonly MsRunKind[]): MsJob[] =>
  kinds.includes('full_report')
    ? [...MS_JOB_VALUES]
    : MS_JOB_VALUES.filter(job => kinds.includes(job))

export const msKindsLabel = (kinds: readonly MsRunKind[]) =>
  kinds.map(k => MS_RUN_KIND_LABELS[k]).join(', ')

/** e.g. "Status · Every 2 weeks". */
export const msScheduleLabel = (s: Pick<MsSchedule, 'kinds' | 'cadence'>) =>
  `${msKindsLabel(s.kinds)} · ${MS_CADENCE_LABELS[s.cadence]}`

const sharedJobs = (a: readonly MsRunKind[], b: readonly MsRunKind[]) => {
  const other = msJobsOf(b)
  return msJobsOf(a).filter(job => other.includes(job))
}

/**
 * Whether reports already running cover these: a job by itself or by a full
 * report; a full report only by another full report (it adds the combined
 * report).
 */
const covers = (running: ReadonlySet<MsRunKind>, kinds: readonly MsRunKind[]) =>
  kinds.every(k =>
    k === 'full_report'
      ? running.has('full_report')
      : running.has(k) || running.has('full_report')
  )

/** A schedule's slots from its next run until `until`, at least `min`. */
function slotsOf(
  s: Pick<MsSchedule, 'nextRunAt' | 'cadence'>,
  until: Date,
  min: number
) {
  const out: Date[] = []
  let slot = new Date(s.nextRunAt)
  for (let i = 0; i < 500 && (slot < until || out.length < min); i++) {
    out.push(slot)
    slot = msNextRunAfter(slot, s.cadence, slot)
  }
  return out
}

/**
 * Every schedule's runs until `until` (and at least `min` of each), soonest
 * first. `alreadyRan` adds reports that already started on a day (by company
 * date), for the scheduler deciding a slot after others that day ran.
 */
export function msPlanRuns(
  schedules: readonly MsSchedule[],
  {
    until,
    min = 0,
    alreadyRan,
  }: {
    until: Date
    min?: number
    alreadyRan?: ReadonlyMap<string, readonly MsRunKind[]>
  }
): MsPlannedRun[] {
  const byId = new Map(schedules.map(s => [s.id, s]))
  const runs: MsPlannedRun[] = schedules.flatMap(s => {
    const skipped = new Set(s.skips.map(time))
    const forced = new Set(s.forced.map(time))
    return slotsOf(s, until, min).map(slot => ({
      scheduleId: s.id,
      at: slot.toISOString(),
      day: dayOf(slot),
      kinds: s.kinds,
      state: skipped.has(slot.getTime()) ? 'cancelled' : 'scheduled',
      // Only matters while the schedule skips overlap days.
      forced: s.overlap === 'SKIP' && forced.has(slot.getTime()),
      overlaps: [],
      conflict: false,
    }))
  })
  runs.sort((a, b) => time(a.at) - time(b.at))

  const sameDay = (r: MsPlannedRun) =>
    runs.filter(
      o =>
        o.day === r.day &&
        o.scheduleId !== r.scheduleId &&
        o.state !== 'cancelled'
    )

  // Overlap rule: skip when what else runs that day covers this run. Runs
  // that skip themselves never cover another, so two never skip each other.
  for (const r of runs) {
    if (r.state === 'cancelled' || r.forced) continue
    if (byId.get(r.scheduleId)?.overlap !== 'SKIP') continue
    const running = new Set<MsRunKind>(alreadyRan?.get(r.day) ?? [])
    for (const o of sameDay(r)) {
      if (byId.get(o.scheduleId)?.overlap !== 'SKIP' || o.forced) {
        o.kinds.forEach(k => running.add(k))
      }
    }
    if (running.size && covers(running, r.kinds)) r.state = 'skipped'
  }

  // The same reports at the same time from another schedule run once.
  runs.forEach((r, i) => {
    if (r.state !== 'scheduled') return
    const first = runs.find(
      (o, j) =>
        j < i &&
        o.state === 'scheduled' &&
        o.at === r.at &&
        r.kinds.every(k => o.kinds.includes(k))
    )
    if (first) r.state = 'duplicate'
  })

  for (const r of runs) {
    if (r.state === 'cancelled') continue
    const mine = byId.get(r.scheduleId)
    const others = sameDay(r).filter(o => sharedJobs(r.kinds, o.kinds).length)
    r.overlaps = [...new Set(others.map(o => o.scheduleId))]
    r.conflict =
      r.state !== 'skipped' &&
      !mine?.overlap &&
      r.overlaps.some(id => !byId.get(id)?.overlap)
  }
  return runs
}

/** The next run that actually happens, across a client's schedules. */
export function msNextRun(schedules: readonly MsSchedule[], now = new Date()) {
  const until = new Date(now.getTime() + 62 * 24 * 60 * 60 * 1000)
  return (
    msPlanRuns(schedules, { until, min: 3 }).find(
      r => r.state === 'scheduled' || r.state === 'duplicate'
    )?.at ?? null
  )
}

/** How far ahead the dialog looks for days two schedules share. */
const OVERLAP_HORIZON_MS = 8 * 7 * 24 * 60 * 60 * 1000

export type MsScheduleOverlap = {
  schedule: MsSchedule
  /** The jobs both run. */
  jobs: MsJob[]
  /** Days in the next 8 weeks both run. */
  sameDays: number
  /** The other schedule runs everything this one does. */
  covers: boolean
  /** This schedule runs everything the other does. */
  coveredByThis: boolean
}

/**
 * The other schedules a schedule overlaps: they share a job and either run
 * at a different cadence or land on the same day.
 */
export function msScheduleOverlaps(
  schedule: Pick<MsSchedule, 'kinds' | 'cadence' | 'nextRunAt'> & {
    id?: string
  },
  others: readonly MsSchedule[]
): MsScheduleOverlap[] {
  const from = new Date(schedule.nextRunAt)
  const until = new Date(from.getTime() + OVERLAP_HORIZON_MS)
  const days = (s: Pick<MsSchedule, 'nextRunAt' | 'cadence'>) =>
    new Set(
      slotsOf(s, until, 0)
        .filter(d => d >= from)
        .map(dayOf)
    )
  const mine = days(schedule)
  return others
    .filter(o => o.id !== schedule.id)
    .map(o => {
      const theirs = days(o)
      return {
        schedule: o,
        jobs: sharedJobs(schedule.kinds, o.kinds),
        sameDays: [...mine].filter(d => theirs.has(d)).length,
        covers: covers(new Set(o.kinds), schedule.kinds),
        coveredByThis: covers(new Set(schedule.kinds), o.kinds),
      }
    })
    .filter(
      o =>
        o.jobs.length && (o.sameDays || o.schedule.cadence !== schedule.cadence)
    )
}

/**
 * The dialog's choice for a saved schedule: Skip the other when it runs
 * both and every schedule it covers skips for it.
 */
export function msOverlapChoice(
  overlap: MsOverlap | null,
  overlaps: readonly MsScheduleOverlap[]
): MsOverlapChoice | null {
  const covered = overlaps.filter(o => o.coveredByThis)
  if (
    overlap === 'RUN_BOTH' &&
    covered.length &&
    covered.every(o => o.schedule.overlap === 'SKIP')
  ) {
    return 'SKIP_OTHER'
  }
  return overlap
}

/** Schedules sharing a job with another where neither has decided. */
export function msUndecidedSchedules(schedules: readonly MsSchedule[]) {
  return new Set(
    schedules
      .filter(
        s =>
          !s.overlap &&
          msScheduleOverlaps(s, schedules).some(o => !o.schedule.overlap)
      )
      .map(s => s.id)
  )
}

export const msDayOf = dayOf
