import { MS_GRADED_STATUSES, MS_RATING_VALUES } from './constants'
import type { MsFindingStatus, MsOccurrenceKind, MsRating } from './types'
import { msAwaitsReview } from './finding-tasked'

/**
 * What a report covers and is rated on: three questions. Runs and schedules
 * pick areas; all three is a full report (see run-areas.ts).
 *
 * The runner tags each finding with its area (and, since areas, names the
 * area as its job). Findings recorded before it did are sorted here from
 * their runner job and key, by the same rules.
 */
export type MsArea = 'code' | 'intrusion' | 'health'

export const MS_AREA_VALUES: readonly MsArea[] = ['code', 'intrusion', 'health']

export const MS_AREA_LABELS: Record<MsArea, string> = {
  code: 'Code',
  intrusion: 'Intrusion',
  health: 'Health',
}

/** Log signals about someone getting in. */
const INTRUSION_KEY =
  /:(attack|failed-sign-ins|probe-paths|auth-denied|service-role-from-browser|pg-permission-denied)$/
/** Log signals about who changed what: kept with the code checks. */
const CHANGE_KEY = /:(new-deployer:|team-change:|unattributed-ddl$)/

export const isMsArea = (v: unknown): v is MsArea =>
  (MS_AREA_VALUES as readonly unknown[]).includes(v)

/** Which area a finding belongs to: the runner's tag, else its rules. */
export function msFindingArea({
  job,
  key,
  area,
}: {
  job: string
  key: string
  area?: string | null
}): MsArea {
  if (isMsArea(area)) return area
  if (isMsArea(job)) return job
  if (job !== 'log_trace') return 'code'
  if (INTRUSION_KEY.test(key)) return 'intrusion'
  if (CHANGE_KEY.test(key)) return 'code'
  return 'health'
}

/**
 * Which of a run's jobs report on an area (whether it ran at all): the area
 * itself, or the runner jobs that covered it before areas.
 */
const AREA_JOBS: Record<MsArea, readonly string[]> = {
  code: ['code', 'security_scan', 'status', 'log_trace'],
  intrusion: ['intrusion', 'log_trace'],
  health: ['health', 'log_trace'],
}

/** A runner rating ("red") as the portal's ("RED"); null if unrated. */
export function msRating(raw: string | null | undefined): MsRating | null {
  const upper = raw?.toUpperCase()
  return upper && (MS_RATING_VALUES as readonly string[]).includes(upper)
    ? (upper as MsRating)
    : null
}

/**
 * A confirmed finding's severity as a rating: the one mapping, for the live
 * grade and the grade a report saves. As the runner rates: red, critical and
 * high are Red, low is Green, anything else (medium, yellow, needs review)
 * Yellow.
 */
export const msSeverityRating = (severity: string): MsRating =>
  /^(red|critical|high)$/i.test(severity)
    ? 'RED'
    : /^low$/i.test(severity)
      ? 'GREEN'
      : 'YELLOW'

const worst = (ratings: MsRating[]) =>
  MS_RATING_VALUES.find(r => ratings.includes(r)) ?? null

export type MsAreaSummary = {
  area: MsArea
  /** Whether any job reporting on the area ran. */
  ran: boolean
  /** Whether any of them completed (a rating is only from those that did). */
  ok: boolean
  /**
   * Live: graded now. Otherwise the grade the report saved when it landed;
   * null when it saved none or the area didn't complete.
   */
  rating: MsRating | null
  findings: number
  flagged: number
  /** Services the area couldn't reach, which makes it Yellow. */
  unreachable: string[]
  /**
   * Live only: the area's undecided findings (Open, confirmed or flagged),
   * from any report: what the review lists show. `findings` and `flagged`
   * also count Fixed in production, since those still grade.
   */
  toReview?: number
  /**
   * The latest report's own counts: what this report found, decided or not.
   * Its `findings` and `flagged` are what grades now, from any report.
   */
  inRun?: { findings: number; flagged: number }
}

export type MsAreaItem = {
  job: string
  key: string
  area: string | null
  kind: MsOccurrenceKind
  severity: string
  /** The finding (to record which findings a saved grade counted). */
  id?: string
  /** The finding's current status (for the live grade). */
  status?: MsFindingStatus
  /** It has a live task: being fixed, so not to review. */
  tasked?: boolean
}

/** A run's per-area results, as stored in its `jobs`. */
export type MsAreaJob = {
  job: string
  ok: boolean
  rating?: string | null
  unreachable?: string[]
}

/** Whether a finding still counts toward a grade: Open or Fixed in production. */
export const msInGrade = (i: Pick<MsAreaItem, 'status'>) =>
  !i.status || MS_GRADED_STATUSES.includes(i.status)

/**
 * One area's grade, the one rule for the live grade and the grade a report
 * saves when it lands: the worst of its confirmed findings (`items`, already
 * the area's and still in the grade), each by msSeverityRating, and Yellow
 * when the area couldn't reach a service. Green with neither; null when no
 * job reporting on it completed. The runner's own rating for the area is
 * kept beside it (`runnerRating`), not graded: it only knows what this run
 * reported, and a changed-files scan doesn't report unchanged files again.
 */
export function msGradeArea(
  area: MsArea,
  jobs: readonly MsAreaJob[],
  items: readonly MsAreaItem[]
) {
  const done = jobs.filter(j => AREA_JOBS[area].includes(j.job) && j.ok)
  // The area's own job (before areas, code's scan and status jobs).
  const rated = done.filter(j =>
    isMsArea(j.job) ? j.job === area : area === 'code' && j.job !== 'log_trace'
  )
  const unreachable = [...new Set(rated.flatMap(j => j.unreachable ?? []))]
  const counted = items.filter(i => i.kind === 'FINDING')
  const ratings: MsRating[] = [
    ...(unreachable.length ? (['YELLOW'] as const) : []),
    ...counted.map(i => msSeverityRating(i.severity)),
  ]
  return {
    rating: done.length ? (worst(ratings) ?? 'GREEN') : null,
    counted,
    unreachable,
    runnerRating: worst(rated.flatMap(j => msRating(j.rating) ?? [])),
  }
}

/**
 * A report's three areas, from its jobs' results and its findings.
 *
 * Live (the latest report): graded now (msGradeArea) from findings' current
 * statuses, so a decision changes it at once. Otherwise `items` are what the
 * run found and the rating is left null: an older report shows the grade it
 * saved when it landed (msWithSavedGrades), never one worked out again.
 */
export function msAreaSummaries(
  jobs: readonly MsAreaJob[],
  items: readonly MsAreaItem[],
  { live = false }: { live?: boolean } = {}
): MsAreaSummary[] {
  return MS_AREA_VALUES.map(area => {
    const mine = jobs.filter(j => AREA_JOBS[area].includes(j.job))
    const inArea = items.filter(
      i => msFindingArea(i) === area && (!live || msInGrade(i))
    )
    const grade = msGradeArea(area, jobs, inArea)
    return {
      area,
      ran: mine.length > 0,
      ok: mine.some(j => j.ok),
      rating: live ? grade.rating : null,
      findings: inArea.filter(i => i.kind === 'FINDING').length,
      flagged: inArea.filter(i => i.kind === 'FLAGGED').length,
      unreachable: grade.unreachable,
      ...(live
        ? {
            toReview: inArea.filter(
              i =>
                i.status !== undefined &&
                msAwaitsReview({ ...i, status: i.status })
            ).length,
          }
        : {}),
    }
  })
}

/**
 * A report's areas: live (graded and counted from what's open now) for the
 * latest report, with its own counts kept in `inRun`; otherwise what it found,
 * unrated (add its saved grade with msWithSavedGrades).
 */
export function msReportAreas(
  jobs: readonly MsAreaJob[],
  own: readonly MsAreaItem[],
  liveItems: readonly MsAreaItem[] | null
): MsAreaSummary[] {
  const mine = msAreaSummaries(jobs, own)
  if (!liveItems) return mine
  return msAreaSummaries(jobs, liveItems, { live: true }).map((a, i) => ({
    ...a,
    inRun: { findings: mine[i].findings, flagged: mine[i].flagged },
  }))
}

/** One area's review counts, as the latest report's two lists split them. */
export type MsAreaReview = {
  /** Findings still in the grade that this report found. */
  thisReport: number
  /** Findings still in the grade only earlier reports found. */
  earlier: number
}

/**
 * The latest report's review queue (every finding still in the grade)
 * counted by area, split as its lists are (this report / earlier reports),
 * so the area counts and the lists below them always add up.
 */
export function msReviewByArea(
  review: readonly {
    job: string
    key: string
    area: string | null
    inRun: boolean
  }[]
): Record<MsArea, MsAreaReview> {
  const out = Object.fromEntries(
    MS_AREA_VALUES.map(a => [a, { thisReport: 0, earlier: 0 }])
  ) as Record<MsArea, MsAreaReview>
  for (const f of review) {
    out[msFindingArea(f)][f.inRun ? 'thisReport' : 'earlier'] += 1
  }
  return out
}
