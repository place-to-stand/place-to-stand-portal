import { companyWallTime, companyWallTimeToDate } from '@placetostand/ui/dates'

import type { MsSelection } from './run-areas'

/** How often a client's recurring run happens. */
export type MsCadence = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'

export const MS_CADENCE_VALUES: readonly MsCadence[] = [
  'DAILY',
  'WEEKLY',
  'BIWEEKLY',
  'MONTHLY',
]

export const MS_CADENCE_LABELS: Record<MsCadence, string> = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  BIWEEKLY: 'Every 2 weeks',
  MONTHLY: 'Monthly',
}

/** A new schedule: a weekly full report, scanning the whole codebase. */
export const MS_DEFAULT_SCHEDULE: {
  cadence: MsCadence
  selection: MsSelection
} = {
  cadence: 'WEEKLY',
  selection: { areas: ['code', 'intrusion', 'health'], codeScan: 'full' },
}

/** One cadence later, on the same wall-clock time in the company zone. */
function step(date: Date, cadence: MsCadence) {
  const wall = companyWallTime(date)
  const [y, m, d] = wall.date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d))
  if (cadence === 'MONTHLY') next.setUTCMonth(next.getUTCMonth() + 1)
  else
    next.setUTCDate(
      next.getUTCDate() +
        (cadence === 'DAILY' ? 1 : cadence === 'WEEKLY' ? 7 : 14)
    )
  return companyWallTimeToDate(next.toISOString().slice(0, 10), wall.time)
}

/**
 * The slot after `due`, on the same time of day, skipping any the scheduler
 * missed (it never starts a backlog of runs).
 */
export function msNextRunAfter(due: Date, cadence: MsCadence, now: Date) {
  let next = step(due, cadence)
  while (next <= now) next = step(next, cadence)
  return next
}
