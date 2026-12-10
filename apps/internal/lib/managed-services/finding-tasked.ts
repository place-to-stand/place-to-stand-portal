import type { MsFindingStatus, MsFindingTask } from './types'

/**
 * Still waiting for a person to decide: Open, with no task or with its task
 * Done (then someone marks it Fixed in production and a scan resolves it).
 * A finding whose task is underway is being fixed, so it's out of To
 * review, though it still counts toward the grade. `tasked`: the area
 * items' flag for the same thing, worked out in SQL.
 */
export const msAwaitsReview = (f: {
  status: MsFindingStatus
  liveTask?: MsFindingTask | null
  tasked?: boolean
}) =>
  f.status === 'OPEN' &&
  !f.tasked &&
  (!f.liveTask || f.liveTask.status === 'DONE')

/** Its task is Done but it's still Open: mark it Fixed in production. */
export const msTaskDoneAwaitingFix = (f: {
  status: MsFindingStatus
  liveTask: MsFindingTask | null
}) => f.status === 'OPEN' && f.liveTask?.status === 'DONE'
